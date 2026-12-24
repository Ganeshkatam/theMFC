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
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { getMenuItemImage } from "@/lib/images";
import {
  getGroupDisplayMeta,
  groupCartEntries,
  resolveItemGroupKey,
  wouldCreateNewGroup,
  type CartFulfillmentGroup,
} from "@/lib/cartGroups";
import type { Branch, MenuItem } from "@/lib/types";

export interface CartEntry {
  item: MenuItem;
  quantity: number;
  packMultiplier?: number;
}

export type FulfillmentMode = "delivery" | "pickup";

interface CartContextValue {
  entries: CartEntry[];
  groups: CartFulfillmentGroup[];
  totalCount: number;
  totalQuantity: number;
  knownSubtotal: number;
  hasUnlistedRates: boolean;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (
    item: MenuItem,
    quantity?: number,
    packMultiplier?: number
  ) => boolean;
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
  const [pendingAddition, setPendingAddition] = useState<{
    item: MenuItem;
    quantity: number;
    packMultiplier?: number;
    groupLabel: string;
  } | null>(null);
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

  const commitAddItem = useCallback(
    (item: MenuItem, quantity = 1, packMultiplier?: number) => {
      const safeQty = Math.max(1, Math.round(quantity));
      const existing = entries.find(
        (e) =>
          e.item.id === item.id &&
          (e.packMultiplier ?? 1) === (packMultiplier ?? 1)
      );
      const next = existing
        ? entries.map((e) =>
            e.item.id === item.id &&
            (e.packMultiplier ?? 1) === (packMultiplier ?? 1)
              ? { ...e, quantity: e.quantity + safeQty }
              : e
          )
        : [
            ...entries,
            {
              item,
              quantity: safeQty,
              ...(packMultiplier !== undefined ? { packMultiplier } : {}),
            },
          ];
      persistCart(next, selectedBranchId, fulfillmentMode);

      setToastItem(safeQty > 1 ? `${safeQty} × ${item.name}` : item.name);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToastItem(null);
      }, 3200);
    },
    [entries, selectedBranchId, fulfillmentMode, persistCart]
  );

  const addItem = useCallback(
    (item: MenuItem, quantity = 1, packMultiplier?: number): boolean => {
      if (wouldCreateNewGroup(entries, item)) {
        const meta = getGroupDisplayMeta(resolveItemGroupKey(item));
        // Never mutate the cart before explicit customer confirmation
        setPendingAddition({
          item,
          quantity,
          packMultiplier,
          groupLabel: meta.label,
        });
        return false;
      }
      commitAddItem(item, quantity, packMultiplier);
      return true;
    },
    [entries, commitAddItem]
  );

  const confirmPendingAddition = useCallback(() => {
    if (!pendingAddition) return;
    commitAddItem(
      pendingAddition.item,
      pendingAddition.quantity,
      pendingAddition.packMultiplier
    );
    setPendingAddition(null);
  }, [pendingAddition, commitAddItem]);

  const cancelPendingAddition = useCallback(() => {
    setPendingAddition(null);
  }, []);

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

  const groups = useMemo(
    () => groupCartEntries(entries, fulfillmentMode),
    [entries, fulfillmentMode]
  );

  const stats = useMemo(() => {
    const totalCount = entries.length;
    let totalQuantity = 0;
    let knownSubtotal = 0;
    let hasUnlistedRates = false;
    for (const entry of entries) {
      totalQuantity += entry.quantity;
      if (entry.item.rate !== null) {
        knownSubtotal += entry.item.rate * entry.quantity;
      } else {
        hasUnlistedRates = true;
      }
    }
    return { totalCount, totalQuantity, knownSubtotal, hasUnlistedRates };
  }, [entries]);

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
        totalCount: stats.totalCount,
        totalQuantity: stats.totalQuantity,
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
      {pendingAddition && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="multi-location-title"
        >
          <div
            onClick={cancelPendingAddition}
            className="fixed inset-0 bg-[#2A1810]/60"
          />
          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#EFE3D7] bg-[#FFFBF7] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EFE3D7] bg-white px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDEEE2] text-[#C84E10]">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2
                  id="multi-location-title"
                  className="font-serif text-lg font-bold text-[#2A1810]"
                >
                  Separate Fulfilment Location
                </h2>
              </div>
              <button
                type="button"
                onClick={cancelPendingAddition}
                aria-label="Cancel adding item"
                className="rounded-full p-1 text-[#7A685E] hover:bg-[#FDF7F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-center gap-3 rounded-xl border border-[#EFE3D7] bg-white p-3">
                <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-[#EFE3D7] bg-[#FDF7F0]">
                  <img
                    src={getMenuItemImage(pendingAddition.item)}
                    alt={pendingAddition.item.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#2A1810]">
                    {pendingAddition.item.name}
                  </p>
                  <p className="text-xs text-[#6B5A50]">
                    Fulfilled via {pendingAddition.groupLabel}
                  </p>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs leading-relaxed text-[#4B3A32]">
                <li>
                  • This item is fulfilled from a different location than the items already in your cart.
                </li>
                <li>
                  • Adding it will create a separate delivery group that may arrive separately.
                </li>
                <li>
                  • Additional delivery charges and different delivery estimates may apply.
                </li>
              </ul>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={cancelPendingAddition}
                  className="min-h-[44px] rounded-xl border border-[#E5D5C5] bg-white px-4 text-sm font-bold text-[#4B3A32] hover:border-[#C84E10]/50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmPendingAddition}
                  className="min-h-[44px] rounded-xl bg-[#C84E10] px-4 text-sm font-bold text-white hover:bg-[#A93F0A]"
                >
                  Add Anyway
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {toastItem && !isOpen && !pendingAddition && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-[80] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[#F5A66B]/40 bg-[#2A1810] px-4 py-3.5 text-sm text-[#FFFBF7] shadow-[0_18px_42px_rgba(42,24,16,0.38)] sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#F5A66B]" />
            <span className="min-w-0">
              <span className="block truncate font-bold">Added {toastItem}</span>
              <span className="block text-[11px] text-[#E6D5C7]">
                {stats.totalCount} {stats.totalCount === 1 ? "item" : "items"} in cart
                {stats.totalQuantity !== stats.totalCount
                  ? ` · ${stats.totalQuantity} qty`
                  : ""}
              </span>
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setToastItem(null);
                setIsOpen(true);
              }}
              className="rounded-lg bg-[#C84E10] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#A93F0A]"
            >
              View Bag
            </button>
            <Link
              href="/cart"
              onClick={() => setToastItem(null)}
              className="text-[11px] font-bold uppercase tracking-wide text-[#F5A66B] hover:underline"
            >
              Cart
            </Link>
            <button
              type="button"
              onClick={() => setToastItem(null)}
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
