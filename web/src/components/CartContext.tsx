"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { useToast } from "@/components/feedback/ToastProvider";
import { groupCartEntries, type CartFulfillmentGroup } from "@/lib/cartGroups";
import { computeCartCounts } from "@/lib/cartLineCore";
import { buildAuthHref } from "@/lib/safeRedirect";
import type { Branch, MenuItem } from "@/lib/types";

const SYNC_DEBOUNCE_MS = 450;

export interface CartEntry {
  cartItemId?: string;
  item: MenuItem;
  quantity: number;
  variantId?: number | null;
  packMultiplier?: number;
}

export type FulfillmentMode = "delivery" | "pickup";

interface ServerCartItem {
  id: string;
  productId: string;
  variantId: number | null;
  packMultiplier: number;
  quantity: number;
  available: boolean;
  unitRate: number | null;
  lineSubtotal: number | null;
  item: MenuItem | null;
}

interface ServerCartPayload {
  id: string | null;
  version: number;
  status: string;
  items: ServerCartItem[];
  uniqueProductCount: number;
  totalQuantity: number;
  knownSubtotal: number;
  hasUnlistedRates: boolean;
  updatedAt: string | null;
}

interface PendingAdd {
  item: MenuItem;
  quantity: number;
  packMultiplier: number;
  variantId: number | null;
}

interface CartContextValue {
  entries: CartEntry[];
  groups: CartFulfillmentGroup[];
  cartVersion: number;
  cartLoading: boolean;
  cartError: string;
  uniqueProductCount: number;
  totalQuantity: number;
  knownSubtotal: number;
  hasUnlistedRates: boolean;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  refreshCart: () => Promise<void>;
  flushPendingSync: () => Promise<void>;
  addItem: (
    item: MenuItem,
    quantity?: number,
    packMultiplier?: number,
    variantId?: number | null
  ) => boolean;
  removeItem: (id: string, packMultiplier?: number) => void;
  updateQty: (id: string, qty: number, packMultiplier?: number) => void;
  clearCart: () => void;
  selectedBranchId: string;
  setSelectedBranchId: (id: string) => void;
  fulfillmentMode: FulfillmentMode;
  setFulfillmentMode: (mode: FulfillmentMode) => void;
  buildWhatsAppUrl: (branches: Branch[], customerNote?: string) => string;
}

const CartContext = createContext<CartContextValue | null>(null);

function mapServerCartEntries(payload: ServerCartPayload): CartEntry[] {
  const result: CartEntry[] = [];
  for (const row of payload.items || []) {
    if (!row.item) continue;
    result.push({
      cartItemId: row.id,
      item: {
        ...row.item,
        rate: row.unitRate,
        available: row.available,
      },
      quantity: row.quantity,
      variantId: row.variantId,
      packMultiplier: row.packMultiplier !== 1 ? row.packMultiplier : undefined,
    });
  }
  return result;
}

function lineKey(productId: string, packMultiplier?: number): string {
  return `${productId}::${packMultiplier ?? 1}`;
}

function findCartLine(
  entries: CartEntry[],
  productId: string,
  packMultiplier?: number
): CartEntry | undefined {
  const targetMult = packMultiplier ?? 1;
  return entries.find(
    (e) => e.item.id === productId && (e.packMultiplier ?? 1) === targetMult
  );
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { customer, loading: authLoading, authedFetch } = useCustomerAuth();
  const toast = useToast();
  const [entries, setEntries] = useState<CartEntry[]>([]);
  const [cartVersion, setCartVersion] = useState(0);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState("");
  const [serverTotals, setServerTotals] = useState<{
    uniqueProductCount: number;
    totalQuantity: number;
    knownSubtotal: number;
    hasUnlistedRates: boolean;
  } | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState("thagarapuvalasa");
  const [fulfillmentMode, setFulfillmentMode] = useState<FulfillmentMode>("delivery");

  const cartVersionRef = useRef(0);
  const entriesRef = useRef<CartEntry[]>([]);
  const lineIdsRef = useRef<Map<string, string>>(new Map());
  const serverQtyRef = useRef<Map<string, number>>(new Map());
  const clearingRef = useRef(false);
  const hasLoadedRef = useRef(false);
  const initialLoadRef = useRef<Promise<void> | null>(null);
  const mutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingQtyRef = useRef<Map<string, number>>(new Map());
  const pendingAddsRef = useRef<Map<string, PendingAdd>>(new Map());
  const inFlightAddKeysRef = useRef<Set<string>>(new Set());
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const customerIdRef = useRef<string | null>(null);

  useEffect(() => {
    customerIdRef.current = customer?.id ?? null;
  }, [customer?.id]);

  const cancelSyncTimer = useCallback(() => {
    if (syncTimerRef.current !== null) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
  }, []);

  const redirectToLogin = useCallback(() => {
    const returnPath =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}${window.location.hash}`
        : "/";
    router.push(buildAuthHref("/login", returnPath));
  }, [router]);

  const showToast = useCallback(
    (
      next:
        | { kind: "added"; label: string }
        | { kind: "error"; message: string },
      durationMs = 3600
    ) => {
      if (next.kind === "added") {
        toast.show({
          tone: "success",
          title: `Added ${next.label}`,
          message: "Saved to your bag.",
          durationMs,
          actions: [
            {
              label: "View Bag",
              variant: "primary",
              onClick: () => setIsOpen(true),
            },
            {
              label: "Cart",
              href: "/cart",
              variant: "link",
            },
          ],
        });
      } else {
        toast.error(next.message);
      }
    },
    [toast]
  );

  const applyServerCart = useCallback((payload: ServerCartPayload) => {
    const nextVersion = payload.version ?? 0;
    const mapped = mapServerCartEntries(payload);
    // Keep refs synchronously in sync so queued mutations never read a stale version
    cartVersionRef.current = nextVersion;

    const nextIds = new Map<string, string>();
    const nextServerQty = new Map<string, number>();
    for (const entry of mapped) {
      const key = lineKey(entry.item.id, entry.packMultiplier);
      if (entry.cartItemId) {
        nextIds.set(key, entry.cartItemId);
      }
      nextServerQty.set(key, entry.quantity);
    }
    lineIdsRef.current = nextIds;
    serverQtyRef.current = nextServerQty;

    // If a clearCart() is queued behind an in-flight write, update versionRef only
    if (clearingRef.current) {
      return;
    }

    // Reconcile server snapshot with any unsent local debounced changes
    const pendingQty = pendingQtyRef.current;
    const pendingAdds = pendingAddsRef.current;

    const seenKeys = new Set<string>();
    const merged: CartEntry[] = [];
    for (const entry of mapped) {
      const key = lineKey(entry.item.id, entry.packMultiplier);
      seenKeys.add(key);
      if (pendingQty.has(key)) {
        const queuedQty = pendingQty.get(key)!;
        if (queuedQty <= 0) continue;
        if (queuedQty === entry.quantity) {
          pendingQty.delete(key);
        }
        merged.push({ ...entry, quantity: queuedQty });
      } else {
        merged.push(entry);
      }
    }

    // Keep optimistic brand-new items whose POST hasn't completed yet
    for (const [key, add] of pendingAdds.entries()) {
      if (seenKeys.has(key)) {
        pendingAdds.delete(key);
        continue;
      }
      merged.push({
        item: add.item,
        quantity: pendingQty.has(key) ? pendingQty.get(key)! : add.quantity,
        variantId: add.variantId,
        packMultiplier: add.packMultiplier !== 1 ? add.packMultiplier : undefined,
      });
    }

    const hasPending = pendingQty.size > 0 || pendingAdds.size > 0;
    entriesRef.current = merged;
    setEntries(merged);
    setCartVersion(nextVersion);
    setServerTotals(
      hasPending
        ? null
        : {
            uniqueProductCount: payload.uniqueProductCount,
            totalQuantity: payload.totalQuantity,
            knownSubtotal: payload.knownSubtotal,
            hasUnlistedRates: payload.hasUnlistedRates,
          }
    );
    setCartError("");
  }, []);

  const resetCartState = useCallback(() => {
    cancelSyncTimer();
    cartVersionRef.current = 0;
    entriesRef.current = [];
    lineIdsRef.current.clear();
    serverQtyRef.current.clear();
    clearingRef.current = false;
    hasLoadedRef.current = false;
    initialLoadRef.current = null;
    pendingQtyRef.current.clear();
    pendingAddsRef.current.clear();
    inFlightAddKeysRef.current.clear();
    setEntries([]);
    setCartVersion(0);
    setServerTotals(null);
    setCartError("");
  }, [cancelSyncTimer]);

  const refreshCart = useCallback(async () => {
    if (!customer) {
      resetCartState();
      return;
    }
    const activeCustomerId = customer.id;
    setCartLoading(true);
    const loadTask = (async () => {
      try {
        const res = await authedFetch("/customer/cart");
        if (customerIdRef.current !== activeCustomerId) return;
        if (res.status === 401) {
          resetCartState();
          return;
        }
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setCartError(data.error || "Could not load your cart.");
          return;
        }
        const data = (await res.json()) as { cart: ServerCartPayload };
        if (data.cart) applyServerCart(data.cart);
        hasLoadedRef.current = true;
      } catch {
        if (customerIdRef.current === activeCustomerId) {
          setCartError("Couldn't load your bag right now. Please try again.");
        }
      } finally {
        if (customerIdRef.current === activeCustomerId) {
          setCartLoading(false);
        }
      }
    })();

    initialLoadRef.current = loadTask;
    await loadTask;
  }, [applyServerCart, authedFetch, customer, resetCartState]);

  // Synchronize cart strictly with authenticated customer session
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    if (!customer) {
      queueMicrotask(() => {
        if (!cancelled) resetCartState();
      });
      return () => {
        cancelled = true;
      };
    }
    queueMicrotask(() => {
      if (!cancelled) void refreshCart();
    });
    return () => {
      cancelled = true;
    };
  }, [authLoading, customer, refreshCart, resetCartState]);

  const enqueueMutation = useCallback((task: () => Promise<void>) => {
    const next = mutationQueueRef.current
      .catch(() => {})
      .then(async () => {
        if (!hasLoadedRef.current && initialLoadRef.current) {
          await initialLoadRef.current.catch(() => {});
        }
        await task();
      });
    mutationQueueRef.current = next;
    return next;
  }, []);

  const handleMutationFailure = useCallback(
    async (res: Response, fallbackMessage: string) => {
      const data = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
      };
      if (res.status === 401 || data.code === "CUSTOMER_AUTH_REQUIRED") {
        resetCartState();
        redirectToLogin();
        return;
      }
      if (res.status === 409 && data.code === "CART_VERSION_CONFLICT") {
        showToast({
          kind: "error",
          message: "Your bag was updated. Refreshing it now…",
        });
        await refreshCart();
        return;
      }
      const msg = data.error || fallbackMessage;
      setCartError(msg);
      showToast({ kind: "error", message: msg });
      await refreshCart();
    },
    [redirectToLogin, refreshCart, resetCartState, showToast]
  );

  const flushPendingSync = useCallback((): Promise<void> => {
    cancelSyncTimer();
    if (!customer) return Promise.resolve();
    if (pendingAddsRef.current.size === 0 && pendingQtyRef.current.size === 0) {
      return mutationQueueRef.current.catch(() => {});
    }

    return enqueueMutation(async () => {
      if (!customerIdRef.current || clearingRef.current) return;

      // 1. Flush coalesced new-item additions (1 POST per unique line)
      const addKeys = Array.from(pendingAddsRef.current.keys());
      for (const key of addKeys) {
        const pending = pendingAddsRef.current.get(key);
        if (!pending) continue;
        pendingAddsRef.current.delete(key);

        // If user already adjusted qty of this unsynced line to <= 0, skip API call
        const desiredOverride = pendingQtyRef.current.get(key);
        if (desiredOverride !== undefined) {
          pendingQtyRef.current.delete(key);
          if (desiredOverride <= 0) continue;
          pending.quantity = desiredOverride;
        }

        // If the line already exists on the server, send PATCH instead of duplicate POST
        const existingId = lineIdsRef.current.get(key);
        if (existingId) {
          const serverQty = serverQtyRef.current.get(key) ?? 0;
          const nextQty = Math.min(50, Math.max(1, pending.quantity));
          if (nextQty === serverQty) continue;
          try {
            const res = await authedFetch(
              `/customer/cart/items/${encodeURIComponent(existingId)}`,
              {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  quantity: nextQty,
                  expectedVersion: cartVersionRef.current,
                }),
              }
            );
            if (!res.ok) {
              await handleMutationFailure(res, "Could not update item quantity.");
              return;
            }
            const data = (await res.json()) as { cart: ServerCartPayload };
            if (data.cart) applyServerCart(data.cart);
          } catch {
            showToast({
              kind: "error",
              message: "Couldn't update the quantity right now. Please try again.",
            });
            await refreshCart();
            return;
          }
          continue;
        }

        inFlightAddKeysRef.current.add(key);
        try {
          const res = await authedFetch("/customer/cart/items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              productId: pending.item.id,
              quantity: Math.max(1, Math.min(50, Math.round(pending.quantity))),
              packMultiplier: pending.packMultiplier,
              ...(pending.variantId !== null ? { variantId: pending.variantId } : {}),
              expectedVersion: cartVersionRef.current,
            }),
          });
          if (!res.ok) {
            await handleMutationFailure(res, "Could not add item to cart.");
            return;
          }
          const data = (await res.json()) as { cart: ServerCartPayload };
          if (data.cart) applyServerCart(data.cart);
        } catch {
          showToast({
            kind: "error",
            message: "Couldn't add this dish right now. Please try again.",
          });
          await refreshCart();
          return;
        } finally {
          inFlightAddKeysRef.current.delete(key);
        }
      }

      // 2. Flush coalesced quantity updates / removals (1 PATCH or DELETE per line)
      const qtyKeys = Array.from(pendingQtyRef.current.keys());
      for (const key of qtyKeys) {
        const targetQty = pendingQtyRef.current.get(key);
        if (targetQty === undefined) continue;

        // If this line has no server ID yet, leave it for the next pass
        const cartItemId = lineIdsRef.current.get(key);
        if (!cartItemId) {
          pendingQtyRef.current.delete(key);
          continue;
        }

        pendingQtyRef.current.delete(key);
        const serverQty = serverQtyRef.current.get(key);
        if (serverQty !== undefined && targetQty === serverQty) {
          // Net change is zero — skip network request completely
          continue;
        }

        try {
          const res =
            targetQty <= 0
              ? await authedFetch(
                  `/customer/cart/items/${encodeURIComponent(cartItemId)}?expectedVersion=${cartVersionRef.current}`,
                  { method: "DELETE" }
                )
              : await authedFetch(
                  `/customer/cart/items/${encodeURIComponent(cartItemId)}`,
                  {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      quantity: targetQty,
                      expectedVersion: cartVersionRef.current,
                    }),
                  }
                );
          if (!res.ok) {
            await handleMutationFailure(
              res,
              targetQty <= 0
                ? "Could not remove item from cart."
                : "Could not update item quantity."
            );
            return;
          }
          const data = (await res.json()) as { cart: ServerCartPayload };
          if (data.cart) applyServerCart(data.cart);
        } catch {
          showToast({
            kind: "error",
            message:
              targetQty <= 0
                ? "Couldn't remove this dish right now. Please try again."
                : "Couldn't update the quantity right now. Please try again.",
          });
          await refreshCart();
          return;
        }
      }
    });
  }, [
    applyServerCart,
    authedFetch,
    cancelSyncTimer,
    customer,
    enqueueMutation,
    handleMutationFailure,
    refreshCart,
    showToast,
  ]);

  const scheduleSyncFlush = useCallback(() => {
    cancelSyncTimer();
    syncTimerRef.current = setTimeout(() => {
      syncTimerRef.current = null;
      void flushPendingSync();
    }, SYNC_DEBOUNCE_MS);
  }, [cancelSyncTimer, flushPendingSync]);

  // Flush unsent debounced changes when tab is hidden, closed, or provider unmounts
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        void flushPendingSync();
      }
    };
    const onPageHide = () => {
      void flushPendingSync();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      cancelSyncTimer();
      void flushPendingSync();
    };
  }, [cancelSyncTimer, flushPendingSync]);

  const removeItem = useCallback(
    (id: string, packMultiplier?: number) => {
      if (!customer) return;
      const key = lineKey(id, packMultiplier);
      const hasServerId =
        lineIdsRef.current.has(key) ||
        Boolean(findCartLine(entriesRef.current, id, packMultiplier)?.cartItemId);

      // Cancel unsynced local add with 0 API calls
      if (!hasServerId && pendingAddsRef.current.has(key)) {
        pendingAddsRef.current.delete(key);
        pendingQtyRef.current.delete(key);
        setEntries((prev) => {
          const next = prev.filter(
            (e) => lineKey(e.item.id, e.packMultiplier) !== key
          );
          entriesRef.current = next;
          return next;
        });
        setServerTotals(null);
        return;
      }

      if (!hasServerId && !inFlightAddKeysRef.current.has(key)) {
        void refreshCart();
        return;
      }

      pendingQtyRef.current.set(key, 0);
      setServerTotals(null);
      setEntries((prev) => {
        const next = prev.filter(
          (e) => lineKey(e.item.id, e.packMultiplier) !== key
        );
        entriesRef.current = next;
        return next;
      });
      scheduleSyncFlush();
    },
    [customer, refreshCart, scheduleSyncFlush]
  );

  const updateQty = useCallback(
    (id: string, qty: number, packMultiplier?: number) => {
      if (!customer) return;
      if (qty <= 0) {
        removeItem(id, packMultiplier);
        return;
      }
      const safeQty = Math.max(1, Math.min(50, Math.round(qty)));
      const key = lineKey(id, packMultiplier);
      const serverQty = serverQtyRef.current.get(key);
      const hasServerId =
        lineIdsRef.current.has(key) ||
        Boolean(findCartLine(entriesRef.current, id, packMultiplier)?.cartItemId);

      // Adjust unsynced pending add directly — still only 1 POST
      if (!hasServerId && pendingAddsRef.current.has(key)) {
        const pending = pendingAddsRef.current.get(key)!;
        pendingAddsRef.current.set(key, { ...pending, quantity: safeQty });
        setServerTotals(null);
        setEntries((prev) => {
          const next = prev.map((e) =>
            lineKey(e.item.id, e.packMultiplier) === key
              ? { ...e, quantity: safeQty }
              : e
          );
          entriesRef.current = next;
          return next;
        });
        scheduleSyncFlush();
        return;
      }

      if (!hasServerId && !inFlightAddKeysRef.current.has(key)) {
        void refreshCart();
        return;
      }

      // If user stepped back to the exact quantity already saved on server, cancel sync
      if (serverQty !== undefined && safeQty === serverQty && !inFlightAddKeysRef.current.has(key)) {
        pendingQtyRef.current.delete(key);
      } else {
        pendingQtyRef.current.set(key, safeQty);
      }

      setServerTotals(null);
      setEntries((prev) => {
        const next = prev.map((e) =>
          lineKey(e.item.id, e.packMultiplier) === key
            ? { ...e, quantity: safeQty }
            : e
        );
        entriesRef.current = next;
        return next;
      });
      if (pendingQtyRef.current.size > 0 || pendingAddsRef.current.size > 0) {
        scheduleSyncFlush();
      }
    },
    [customer, refreshCart, removeItem, scheduleSyncFlush]
  );

  const addItem = useCallback(
    (
      item: MenuItem,
      quantity = 1,
      packMultiplier?: number,
      variantId: number | null = null
    ): boolean => {
      if (!customer) {
        redirectToLogin();
        return false;
      }

      const safeQty = Math.max(1, Math.min(50, Math.round(quantity)));
      const mult = packMultiplier ?? 1;
      const key = lineKey(item.id, mult);
      const existing = findCartLine(entriesRef.current, item.id, mult);

      // If line is already in bag (synced or queued), just increment via debounced updateQty
      if (existing) {
        const nextQty = Math.min(50, existing.quantity + safeQty);
        updateQty(item.id, nextQty, mult);
        showToast({
          kind: "added",
          label: safeQty > 1 ? `${safeQty} × ${item.name}` : item.name,
        });
        return true;
      }

      // If the POST for this brand-new line is currently in flight, queue absolute qty
      if (inFlightAddKeysRef.current.has(key)) {
        const base = pendingQtyRef.current.get(key) ?? serverQtyRef.current.get(key) ?? 0;
        const nextQty = Math.min(50, Math.max(1, base + safeQty));
        pendingQtyRef.current.set(key, nextQty);
        setServerTotals(null);
        setEntries((prev) => {
          const next = [
            ...prev,
            {
              item,
              quantity: nextQty,
              variantId,
              packMultiplier: mult !== 1 ? mult : undefined,
            },
          ];
          entriesRef.current = next;
          return next;
        });
        scheduleSyncFlush();
        showToast({
          kind: "added",
          label: safeQty > 1 ? `${safeQty} × ${item.name}` : item.name,
        });
        return true;
      }

      // New line: store optimistically and batch rapid clicks into 1 POST
      const prevAdd = pendingAddsRef.current.get(key);
      const nextQty = Math.min(50, (prevAdd?.quantity ?? 0) + safeQty);
      pendingAddsRef.current.set(key, {
        item,
        quantity: nextQty,
        packMultiplier: mult,
        variantId,
      });
      pendingQtyRef.current.delete(key);
      setServerTotals(null);
      setEntries((prev) => {
        const idx = prev.findIndex(
          (e) => lineKey(e.item.id, e.packMultiplier) === key
        );
        const entry: CartEntry = {
          item,
          quantity: nextQty,
          variantId,
          packMultiplier: mult !== 1 ? mult : undefined,
        };
        const next =
          idx >= 0 ? prev.map((e, i) => (i === idx ? entry : e)) : [...prev, entry];
        entriesRef.current = next;
        return next;
      });
      scheduleSyncFlush();
      showToast({
        kind: "added",
        label: safeQty > 1 ? `${safeQty} × ${item.name}` : item.name,
      });
      return true;
    },
    [customer, redirectToLogin, scheduleSyncFlush, showToast, updateQty]
  );

  const clearCart = useCallback(() => {
    if (!customer) {
      resetCartState();
      return;
    }
    cancelSyncTimer();
    clearingRef.current = true;
    pendingQtyRef.current.clear();
    pendingAddsRef.current.clear();
    setServerTotals(null);
    entriesRef.current = [];
    setEntries([]);

    void enqueueMutation(async () => {
      try {
        const res = await authedFetch(
          `/customer/cart?expectedVersion=${cartVersionRef.current}`,
          { method: "DELETE" }
        );
        clearingRef.current = false;
        if (!res.ok) {
          await handleMutationFailure(res, "Could not clear cart.");
          return;
        }
        const data = (await res.json()) as { cart: ServerCartPayload };
        if (data.cart) applyServerCart(data.cart);
      } catch {
        clearingRef.current = false;
        showToast({
          kind: "error",
          message: "Couldn't clear your bag right now. Please try again.",
        });
        await refreshCart();
      }
    });
  }, [
    applyServerCart,
    authedFetch,
    cancelSyncTimer,
    customer,
    enqueueMutation,
    handleMutationFailure,
    refreshCart,
    resetCartState,
    showToast,
  ]);

  const openCart = useCallback(() => {
    void flushPendingSync();
    setIsOpen(true);
  }, [flushPendingSync]);

  const closeCart = useCallback(() => setIsOpen(false), []);

  const groups = useMemo(
    () => groupCartEntries(entries, fulfillmentMode),
    [entries, fulfillmentMode]
  );

  const stats = useMemo(() => {
    if (serverTotals) return serverTotals;
    return computeCartCounts(entries);
  }, [entries, serverTotals]);

  const buildWhatsAppUrl = (branches: Branch[], customerNote?: string) => {
    const branch =
      branches.find((b) => b.id === selectedBranchId) ?? branches[0];
    const phone = branch?.whatsappPhone || "918083444888";

    const lines = [
      `Namaskaram MFC!`,
      `I would like to place a *${fulfillmentMode === "delivery" ? "Delivery" : "Pickup"}* order inquiry:`,
      "",
      ...entries.map((e) => {
        const rateLabel =
          e.item.rate !== null
            ? `₹${e.item.rate} ${e.item.unit}`
            : "In-store rate";
        return `• ${e.quantity} × ${e.item.name} (${rateLabel})`;
      }),
    ];

    if (stats.knownSubtotal > 0) {
      lines.push(
        "",
        `Reference subtotal (listed items): ₹${stats.knownSubtotal}${stats.hasUnlistedRates ? " + in-store rate items" : ""}`
      );
    }

    if (customerNote?.trim()) {
      lines.push("", `Note: ${customerNote.trim()}`);
    }

    lines.push("", "Please confirm availability and final in-store total.");

    return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  return (
    <CartContext.Provider
      value={{
        entries,
        groups,
        cartVersion,
        cartLoading,
        cartError,
        uniqueProductCount: stats.uniqueProductCount,
        totalQuantity: stats.totalQuantity,
        knownSubtotal: stats.knownSubtotal,
        hasUnlistedRates: stats.hasUnlistedRates,
        isOpen,
        openCart,
        closeCart,
        refreshCart,
        flushPendingSync,
        addItem,
        removeItem,
        updateQty,
        clearCart,
        selectedBranchId,
        setSelectedBranchId,
        fulfillmentMode,
        setFulfillmentMode,
        buildWhatsAppUrl,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
