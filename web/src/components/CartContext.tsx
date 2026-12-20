"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import type { Branch, MenuItem } from "@/lib/types";

export interface CartEntry {
  item: MenuItem;
  quantity: number;
}

export type FulfillmentMode = "delivery" | "pickup";

interface CartContextValue {
  entries: CartEntry[];
  totalCount: number;
  knownSubtotal: number;
  hasUnlistedRates: boolean;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: MenuItem) => void;
  removeItem: (id: string) => void;
  updateQty: (id: string, qty: number) => void;
  clearCart: () => void;
  selectedBranchId: string;
  setSelectedBranchId: (id: string) => void;
  fulfillmentMode: FulfillmentMode;
  setFulfillmentMode: (mode: FulfillmentMode) => void;
  buildWhatsAppUrl: (branches: Branch[], customerNote?: string) => string;
}

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_KEY = "mfc_takeaway_cart_v1";
const CART_EVENT = "mfc-cart-sync";
const EMPTY_SNAPSHOT =
  '{"entries":[],"selectedBranchId":"thagarapuvalasa","fulfillmentMode":"delivery"}';

function subscribeCart(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CART_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CART_EVENT, callback);
  };
}

function getCartSnapshot(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? EMPTY_SNAPSHOT;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

function getServerCartSnapshot(): string {
  return EMPTY_SNAPSHOT;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const rawSnapshot = useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getServerCartSnapshot
  );
  const [isOpen, setIsOpen] = useState(false);
  const [toastItem, setToastItem] = useState<string | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  const { entries, selectedBranchId, fulfillmentMode } = useMemo(() => {
    try {
      const parsed = JSON.parse(rawSnapshot) as {
        entries?: CartEntry[];
        selectedBranchId?: string;
        fulfillmentMode?: FulfillmentMode;
      };
      return {
        entries: Array.isArray(parsed.entries) ? parsed.entries : [],
        selectedBranchId: parsed.selectedBranchId || "thagarapuvalasa",
        fulfillmentMode: (parsed.fulfillmentMode === "pickup"
          ? "pickup"
          : "delivery") as FulfillmentMode,
      };
    } catch {
      return {
        entries: [] as CartEntry[],
        selectedBranchId: "thagarapuvalasa",
        fulfillmentMode: "delivery" as FulfillmentMode,
      };
    }
  }, [rawSnapshot]);

  const persistCart = useCallback(
    (
      nextEntries: CartEntry[],
      nextBranchId: string,
      nextFulfillment: FulfillmentMode = fulfillmentMode
    ) => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            entries: nextEntries,
            selectedBranchId: nextBranchId,
            fulfillmentMode: nextFulfillment,
          })
        );
        window.dispatchEvent(new Event(CART_EVENT));
      } catch {
        // Ignore storage quota errors
      }
    },
    [fulfillmentMode]
  );

  const setFulfillmentMode = useCallback(
    (mode: FulfillmentMode) => {
      persistCart(entries, selectedBranchId, mode);
    },
    [entries, selectedBranchId, persistCart]
  );

  const setSelectedBranchId = useCallback(
    (id: string) => {
      persistCart(entries, id, fulfillmentMode);
    },
    [entries, fulfillmentMode, persistCart]
  );

  const addItem = useCallback(
    (item: MenuItem) => {
      const existing = entries.find((e) => e.item.id === item.id);
      const next = existing
        ? entries.map((e) =>
            e.item.id === item.id ? { ...e, quantity: e.quantity + 1 } : e
          )
        : [...entries, { item, quantity: 1 }];
      persistCart(next, selectedBranchId, fulfillmentMode);

      setToastItem(item.name);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToastItem(null);
      }, 3200);
    },
    [entries, selectedBranchId, fulfillmentMode, persistCart]
  );

  const removeItem = useCallback(
    (id: string) => {
      persistCart(
        entries.filter((e) => e.item.id !== id),
        selectedBranchId
      );
    },
    [entries, selectedBranchId, persistCart]
  );

  const updateQty = useCallback(
    (id: string, qty: number) => {
      if (qty <= 0) {
        removeItem(id);
        return;
      }
      persistCart(
        entries.map((e) => (e.item.id === id ? { ...e, quantity: qty } : e)),
        selectedBranchId
      );
    },
    [entries, selectedBranchId, persistCart, removeItem]
  );

  const clearCart = useCallback(() => {
    persistCart([], selectedBranchId);
  }, [selectedBranchId, persistCart]);

  const stats = useMemo(() => {
    let totalCount = 0;
    let knownSubtotal = 0;
    let hasUnlistedRates = false;
    for (const entry of entries) {
      totalCount += entry.quantity;
      if (entry.item.rate !== null) {
        knownSubtotal += entry.item.rate * entry.quantity;
      } else {
        hasUnlistedRates = true;
      }
    }
    return { totalCount, knownSubtotal, hasUnlistedRates };
  }, [entries]);

  const buildWhatsAppUrl = (branches: Branch[], customerNote?: string) => {
    const branch =
      branches.find((b) => b.id === selectedBranchId) ?? branches[0];
    const phone = branch?.whatsappPhone || "918083444888";

    const lines = [
      `Namaskaram MFC / Sri Manikanta!`,
      `I would like to place a *${fulfillmentMode === "delivery" ? "Delivery" : "Pickup"}* order inquiry for *${branch?.shortName ?? "Thagarapuvalasa"}*:`,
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
        totalCount: stats.totalCount,
        knownSubtotal: stats.knownSubtotal,
        hasUnlistedRates: stats.hasUnlistedRates,
        isOpen,
        openCart: () => setIsOpen(true),
        closeCart: () => setIsOpen(false),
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
      {toastItem && !isOpen && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-[#D95B16]/25 bg-[#2A1810] px-4 py-3 text-sm text-[#FFFBF7] shadow-[0_14px_34px_rgba(42,24,16,0.28)] sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0"
        >
          <span className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F5A66B]" />
            <span className="truncate font-medium">Added {toastItem}</span>
          </span>
          <Link
            href="/cart"
            className="shrink-0 text-xs font-bold uppercase tracking-wide text-[#F5A66B] hover:underline"
          >
            View Cart
          </Link>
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
