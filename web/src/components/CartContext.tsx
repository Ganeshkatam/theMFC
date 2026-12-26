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

  useEffect(() => {
    cartVersionRef.current = cartVersion;
  }, [cartVersion]);

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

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
      setCartError("Couldn't load your bag right now. Please try again.");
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
        redirectToLogin();
        return;
      }
      if (res.status === 409 && data.code === "CART_VERSION_CONFLICT") {
        showToast({
          kind: "error",
          message: "Your bag changed in another window. Updating it now…",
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
            message: "Couldn't add this dish right now. Please try again.",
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
            message: "Couldn't remove this dish right now. Please try again.",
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
            message: "Couldn't update the quantity right now. Please try again.",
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
          message: "Couldn't clear your bag right now. Please try again.",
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
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
