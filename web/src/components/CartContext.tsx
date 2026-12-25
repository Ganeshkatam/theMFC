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
import Link from "next/link";
import { AlertTriangle, CheckCircle2, LogIn, X } from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { groupCartEntries, type CartFulfillmentGroup } from "@/lib/cartGroups";
import { computeCartCounts } from "@/lib/cartLineCore";
import { buildAuthHref } from "@/lib/safeRedirect";
import type { Branch, MenuItem } from "@/lib/types";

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
  const { customer, loading: authLoading, authedFetch } = useCustomerAuth();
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
  const [toast, setToast] = useState<
    | { kind: "added"; label: string }
    | { kind: "auth"; message: string }
    | { kind: "error"; message: string }
    | null
  >(null);
  const toastTimerRef = useRef<number | null>(null);
  const cartVersionRef = useRef(0);
  const entriesRef = useRef<CartEntry[]>([]);

  useEffect(() => {
    cartVersionRef.current = cartVersion;
  }, [cartVersion]);

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const showToast = useCallback(
    (
      next:
        | { kind: "added"; label: string }
        | { kind: "auth"; message: string }
        | { kind: "error"; message: string },
      durationMs = 3600
    ) => {
      setToast(next);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), durationMs);
    },
    []
  );

  const applyServerCart = useCallback((payload: ServerCartPayload) => {
    const mapped = mapServerCartEntries(payload);
    setEntries(mapped);
    setCartVersion(payload.version ?? 0);
    setServerTotals({
      uniqueProductCount: payload.uniqueProductCount,
      totalQuantity: payload.totalQuantity,
      knownSubtotal: payload.knownSubtotal,
      hasUnlistedRates: payload.hasUnlistedRates,
    });
    setCartError("");
  }, []);

  const resetCartState = useCallback(() => {
    setEntries([]);
    setCartVersion(0);
    setServerTotals(null);
    setCartError("");
  }, []);

  const refreshCart = useCallback(async () => {
    if (!customer) {
      resetCartState();
      return;
    }
    setCartLoading(true);
    try {
      const res = await authedFetch("/customer/cart");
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
    } catch {
      setCartError("Unable to reach server to load your cart.");
    } finally {
      setCartLoading(false);
    }
  }, [applyServerCart, authedFetch, customer, resetCartState]);

  // Synchronize PostgreSQL cart strictly with authenticated customer session
  useEffect(() => {
    if (authLoading) return;
    if (!customer) {
      resetCartState();
      return;
    }
    void refreshCart();
  }, [authLoading, customer, refreshCart, resetCartState]);

  const handleMutationFailure = useCallback(
    async (res: Response, fallbackMessage: string) => {
      const data = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
      };
      if (res.status === 401 || data.code === "CUSTOMER_AUTH_REQUIRED") {
        resetCartState();
        showToast({
          kind: "auth",
          message: "Please sign in to save items to your cart.",
        });
        return;
      }
      if (res.status === 409 && data.code === "CART_VERSION_CONFLICT") {
        showToast({
          kind: "error",
          message: "Cart was updated in another tab. Refreshing…",
        });
        await refreshCart();
        return;
      }
      const msg = data.error || fallbackMessage;
      setCartError(msg);
      showToast({ kind: "error", message: msg });
      await refreshCart();
    },
    [refreshCart, resetCartState, showToast]
  );

  const addItem = useCallback(
    (
      item: MenuItem,
      quantity = 1,
      packMultiplier?: number,
      variantId: number | null = null
    ): boolean => {
      if (!customer) {
        showToast({
          kind: "auth",
          message: "Sign in to add items to your cart.",
        });
        return false;
      }

      const safeQty = Math.max(1, Math.min(50, Math.round(quantity)));
      const mult = packMultiplier ?? 1;

      void (async () => {
        try {
          const res = await authedFetch("/customer/cart/items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              productId: item.id,
              quantity: safeQty,
              packMultiplier: mult,
              ...(variantId !== null ? { variantId } : {}),
              expectedVersion: cartVersionRef.current,
            }),
          });
          if (!res.ok) {
            await handleMutationFailure(res, "Could not add item to cart.");
            return;
          }
          const data = (await res.json()) as { cart: ServerCartPayload };
          if (data.cart) applyServerCart(data.cart);
          showToast({
            kind: "added",
            label: safeQty > 1 ? `${safeQty} × ${item.name}` : item.name,
          });
        } catch {
          showToast({
            kind: "error",
            message: "Network error. Could not add item to cart.",
          });
        }
      })();
      return true;
    },
    [applyServerCart, authedFetch, customer, handleMutationFailure, showToast]
  );

  const removeItem = useCallback(
    (id: string, packMultiplier?: number) => {
      if (!customer) return;
      const target = findCartLine(entriesRef.current, id, packMultiplier);
      if (!target?.cartItemId) {
        void refreshCart();
        return;
      }
      const prevEntries = entriesRef.current;
      setEntries((prev) => prev.filter((e) => e.cartItemId !== target.cartItemId));

      void (async () => {
        try {
          const res = await authedFetch(
            `/customer/cart/items/${encodeURIComponent(target.cartItemId!)}?expectedVersion=${cartVersionRef.current}`,
            { method: "DELETE" }
          );
          if (!res.ok) {
            setEntries(prevEntries);
            await handleMutationFailure(res, "Could not remove item from cart.");
            return;
          }
          const data = (await res.json()) as { cart: ServerCartPayload };
          if (data.cart) applyServerCart(data.cart);
        } catch {
          setEntries(prevEntries);
          showToast({
            kind: "error",
            message: "Network error. Could not remove item.",
          });
        }
      })();
    },
    [applyServerCart, authedFetch, customer, handleMutationFailure, refreshCart, showToast]
  );

  const updateQty = useCallback(
    (id: string, qty: number, packMultiplier?: number) => {
      if (!customer) return;
      if (qty <= 0) {
        removeItem(id, packMultiplier);
        return;
      }
      const target = findCartLine(entriesRef.current, id, packMultiplier);
      if (!target?.cartItemId) {
        void refreshCart();
        return;
      }
      const safeQty = Math.max(1, Math.min(50, Math.round(qty)));
      const prevEntries = entriesRef.current;
      setEntries((prev) =>
        prev.map((e) =>
          e.cartItemId === target.cartItemId ? { ...e, quantity: safeQty } : e
        )
      );

      void (async () => {
        try {
          const res = await authedFetch(
            `/customer/cart/items/${encodeURIComponent(target.cartItemId!)}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                quantity: safeQty,
                expectedVersion: cartVersionRef.current,
              }),
            }
          );
          if (!res.ok) {
            setEntries(prevEntries);
            await handleMutationFailure(res, "Could not update item quantity.");
            return;
          }
          const data = (await res.json()) as { cart: ServerCartPayload };
          if (data.cart) applyServerCart(data.cart);
        } catch {
          setEntries(prevEntries);
          showToast({
            kind: "error",
            message: "Network error. Could not update quantity.",
          });
        }
      })();
    },
    [
      applyServerCart,
      authedFetch,
      customer,
      handleMutationFailure,
      refreshCart,
      removeItem,
      showToast,
    ]
  );

  const clearCart = useCallback(() => {
    if (!customer) {
      resetCartState();
      return;
    }
    const prevEntries = entriesRef.current;
    setEntries([]);

    void (async () => {
      try {
        const res = await authedFetch(
          `/customer/cart?expectedVersion=${cartVersionRef.current}`,
          { method: "DELETE" }
        );
        if (!res.ok) {
          setEntries(prevEntries);
          await handleMutationFailure(res, "Could not clear cart.");
          return;
        }
        const data = (await res.json()) as { cart: ServerCartPayload };
        if (data.cart) applyServerCart(data.cart);
      } catch {
        setEntries(prevEntries);
        showToast({
          kind: "error",
          message: "Network error. Could not clear cart.",
        });
      }
    })();
  }, [applyServerCart, authedFetch, customer, handleMutationFailure, resetCartState, showToast]);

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
        openCart: () => setIsOpen(true),
        closeCart: () => setIsOpen(false),
        refreshCart,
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
      {toast && !isOpen && (
        <div
          role={toast.kind === "error" ? "alert" : "status"}
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-[80] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[#F5A66B]/40 bg-[#2A1810] px-4 py-3.5 text-sm text-[#FFFBF7] shadow-[0_18px_42px_rgba(42,24,16,0.38)] sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            {toast.kind === "added" ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#F5A66B]" />
            ) : toast.kind === "auth" ? (
              <LogIn className="h-5 w-5 shrink-0 text-[#F5A66B]" />
            ) : (
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#FCA5A5]" />
            )}
            <span className="min-w-0">
              {toast.kind === "added" ? (
                <>
                  <span className="block truncate font-bold">Added {toast.label}</span>
                  <span className="block text-[11px] text-[#E6D5C7]">
                    {stats.uniqueProductCount}{" "}
                    {stats.uniqueProductCount === 1 ? "product" : "products"} ·{" "}
                    {stats.totalQuantity} qty
                  </span>
                </>
              ) : (
                <span className="block text-xs font-semibold leading-snug">
                  {toast.message}
                </span>
              )}
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {toast.kind === "added" && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setToast(null);
                    setIsOpen(true);
                  }}
                  className="rounded-lg bg-[#C84E10] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#A93F0A]"
                >
                  View Bag
                </button>
                <Link
                  href="/cart"
                  onClick={() => setToast(null)}
                  className="text-[11px] font-bold uppercase tracking-wide text-[#F5A66B] hover:underline"
                >
                  Cart
                </Link>
              </>
            )}
            {toast.kind === "auth" && (
              <Link
                href={
                  typeof window !== "undefined"
                    ? buildAuthHref(
                        "/login",
                        `${window.location.pathname}${window.location.search}`
                      )
                    : "/login"
                }
                onClick={() => setToast(null)}
                className="rounded-lg bg-[#C84E10] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#A93F0A]"
              >
                Sign In
              </Link>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded-full p-0.5 text-[#E6D5C7] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
