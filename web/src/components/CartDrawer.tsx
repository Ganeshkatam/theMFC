"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ChevronRight,
  Info,
  MapPin,
  Minus,
  Plus,
  ShoppingCart,
  Store,
  TicketPercent,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "./CartContext";
import { useLocation } from "./LocationContext";
import { getMenuItemImage } from "@/lib/images";
import type { Branch } from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { getCartLineKey } from "@/lib/cartLineCore";

function formatCategoryName(categoryId: string): string {
  return categoryId
    .split("-")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ");
}

export function CartDrawer({ branches }: { branches: Branch[] }) {
  const {
    entries,
    groups,
    uniqueProductCount,
    totalQuantity,
    knownSubtotal,
    hasUnlistedRates,
    isOpen,
    closeCart,
    updateQty,
    removeItem,
    clearCart,
    selectedBranchId,
    fulfillmentMode,
    setFulfillmentMode,
  } = useCart();
  const { activeLocation, serviceability, openPicker } = useLocation();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, closeCart]);

  const activeBranch =
    branches.find((b) => b.id === selectedBranchId) ?? branches[0];
  void activeBranch;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-drawer-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeCart}
            className="fixed inset-0 bg-[#2A1810]/55"
          />

          {/* Slide-over Panel */}
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="relative z-10 flex h-full w-full max-w-[430px] flex-col border-l border-[#EFE3D7] bg-[#FFFBF7] text-[#2A1810] shadow-2xl overscroll-contain"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="h-6 w-6 text-[#D95B16]" aria-hidden="true" />
                <h2
                  id="cart-drawer-title"
                  className="font-serif text-2xl font-bold tracking-tight text-[#2A1810]"
                >
                  Your Cart ({uniqueProductCount})
                </h2>
              </div>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close cart panel"
                className="rounded-full p-2 text-[#4B3A32] transition-colors hover:bg-[#F7ECE0] hover:text-[#2A1810]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Customer Location + Fulfilment Controls */}
            <div className="space-y-3 border-b border-[#EFE3D7] px-5 pb-4">
              <button
                type="button"
                onClick={openPicker}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#E5D5C5] bg-white px-3.5 py-2.5 text-left transition hover:border-[#D95B16]/60"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#D95B16]" aria-hidden="true" />
                  <span className="truncate text-sm font-semibold text-[#2A1810]">
                    {activeLocation
                      ? `${activeLocation.label}${activeLocation.pin ? ` · ${activeLocation.pin}` : ""}`
                      : "Set delivery location"}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-bold text-[#C84E10]">
                  {activeLocation ? "Change" : "Select"}
                </span>
              </button>
              {activeLocation &&
                fulfillmentMode === "delivery" &&
                serviceability &&
                !serviceability.delivery && (
                  <p className="text-[11px] font-medium text-amber-800">
                    Delivery isn&apos;t available here. Switch to Pickup or change location.
                  </p>
                )}

              <div
                role="group"
                aria-label="Fulfilment method"
                className="grid grid-cols-2 gap-2"
              >
                <button
                  type="button"
                  onClick={() => setFulfillmentMode("delivery")}
                  aria-pressed={fulfillmentMode === "delivery"}
                  className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors ${
                    fulfillmentMode === "delivery"
                      ? "border-[#C84E10] bg-[#C84E10] text-white"
                      : "border-[#E5D5C5] bg-[#FDF7F0] text-[#4B3A32] hover:border-[#D95B16]/50"
                  }`}
                >
                  <Truck className="h-4 w-4" aria-hidden="true" />
                  Delivery
                </button>
                <button
                  type="button"
                  onClick={() => setFulfillmentMode("pickup")}
                  aria-pressed={fulfillmentMode === "pickup"}
                  className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors ${
                    fulfillmentMode === "pickup"
                      ? "border-[#C84E10] bg-[#C84E10] text-white"
                      : "border-[#E5D5C5] bg-[#FDF7F0] text-[#4B3A32] hover:border-[#D95B16]/50"
                  }`}
                >
                  <Store className="h-4 w-4" aria-hidden="true" />
                  Pickup
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 overscroll-contain">
              {entries.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                  <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[#E5D5C5] bg-[#FDF7F0] text-[#D95B16]">
                    <ShoppingCart className="h-6 w-6" />
                  </div>
                  <p className="font-serif text-xl font-bold text-[#2A1810]">
                    Your cart is empty
                  </p>
                  <p className="mt-1.5 max-w-xs text-sm text-[#6B5A50]">
                    Add biryanis, curries, starters, noodles, or burgers from our menu to get started.
                  </p>
                  <Link
                    href="/menu"
                    onClick={closeCart}
                    className="mt-5 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#C84E10] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#A93F0A]"
                  >
                    Explore Menu
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Grouped Items */}
                  <div className="space-y-4">
                    {groups.map((group, idx) => (
                      <div
                        key={group.groupId}
                        className={
                          groups.length > 1
                            ? "rounded-xl border border-[#EFE3D7] bg-white p-3"
                            : ""
                        }
                      >
                        {groups.length > 1 && (
                          <div className="mb-2 flex items-center justify-between border-b border-[#EFE3D7] pb-2 text-[11px]">
                            <span className="font-bold text-[#2A1810]">
                              {fulfillmentMode === "delivery"
                                ? `Delivery ${idx + 1} of ${groups.length}`
                                : `Pickup ${idx + 1} of ${groups.length}`}{" "}
                              · {group.label}
                            </span>
                            <span className="font-semibold text-[#C84E10] tabular-nums">
                              {group.knownSubtotal > 0
                                ? `₹${group.knownSubtotal}`
                                : "On call"}
                            </span>
                          </div>
                        )}
                        <ul className="divide-y divide-[#EFE3D7]">
                          {group.entries.map(({ item, quantity, packMultiplier }) => (
                            <li
                              key={getCartLineKey(item.id, packMultiplier)}
                              className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                            >
                              <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-[#EFE3D7] bg-[#FDF7F0]">
                                <img
                                  src={getMenuItemImage(item)}
                                  alt={item.name}
                                  className="h-full w-full object-cover"
                                  loading="lazy"
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    aria-label={
                                      item.dietary === "veg"
                                        ? "Vegetarian"
                                        : "Non-vegetarian"
                                    }
                                    className={`inline-flex h-3 w-3 shrink-0 items-center justify-center rounded-[2px] border ${
                                      item.dietary === "veg"
                                        ? "border-leaf"
                                        : "border-error"
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        item.dietary === "veg"
                                          ? "bg-leaf"
                                          : "bg-error"
                                      }`}
                                    />
                                  </span>
                                  <p className="truncate text-sm font-bold text-[#2A1810]">
                                    {item.name}
                                  </p>
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-[#7A685E]">
                                  {formatCategoryName(item.category)} • {item.unit}
                                </p>
                                <p className="mt-0.5 text-sm font-bold text-[#C84E10] tabular-nums">
                                  {item.rate !== null
                                    ? `₹${item.rate}`
                                    : formatMenuItemRate(item)}{" "}
                                  <span className="text-[11px] font-semibold text-[#7A685E]">
                                    · {quantity} qty
                                  </span>
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <div className="inline-flex items-center rounded-lg border border-[#E5D5C5] bg-white">
                                  <button
                                    type="button"
                                    onClick={() => updateQty(item.id, quantity - 1, packMultiplier)}
                                    aria-label={`Decrease ${item.name} quantity`}
                                    className="p-1.5 text-[#2A1810] hover:text-[#C84E10]"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="min-w-5 text-center text-xs font-bold tabular-nums">
                                    {quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateQty(item.id, quantity + 1, packMultiplier)}
                                    aria-label={`Increase ${item.name} quantity`}
                                    className="p-1.5 text-[#2A1810] hover:text-[#C84E10]"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeItem(item.id, packMultiplier)}
                                  aria-label={`Remove ${item.name}`}
                                  className="rounded-lg border border-[#EFE3D7] bg-white p-1.5 text-[#7A685E] transition-colors hover:border-[#C84E10]/40 hover:text-[#C84E10]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                </div>
              )}
            </div>

            {/* Footer */}
            {entries.length > 0 && (
              <div className="border-t border-[#EFE3D7] bg-white px-5 py-4">
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[#4B3A32]">
                      Unique products
                    </span>
                    <span className="font-bold text-[#2A1810] tabular-nums">
                      {uniqueProductCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#4B3A32]">
                      Total quantity
                    </span>
                    <span className="font-bold text-[#2A1810] tabular-nums">
                      {totalQuantity}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#EFE3D7] pt-2">
                    <span className="text-[#4B3A32]">Subtotal</span>
                    <span className="font-bold text-[#2A1810] tabular-nums">
                      {knownSubtotal > 0 ? `₹${knownSubtotal}` : "On call"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[#4B3A32]">
                      {fulfillmentMode === "delivery" ? "Delivery Fee" : "Pickup"}
                      <Info className="h-3.5 w-3.5 text-[#9B8A80]" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-medium text-[#6B5A50]">
                      {fulfillmentMode === "delivery"
                        ? "Confirmed at checkout"
                        : "Free"}
                    </span>
                  </div>
                </div>

                <Link
                  href="/cart#coupons"
                  onClick={closeCart}
                  className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#F0DCC9] bg-[#FFF5EC] px-3.5 py-2 text-xs font-semibold text-[#7A2A0A] transition hover:border-[#C84E10]/50"
                >
                  <span className="inline-flex items-center gap-2">
                    <TicketPercent className="h-4 w-4 text-[#D95B16]" aria-hidden="true" />
                    Have a coupon? View offers &amp; apply
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#C84E10]" aria-hidden="true" />
                </Link>

                <div className="mt-3 flex items-baseline justify-between rounded-xl bg-[#FDEEE2] px-3.5 py-2.5">
                  <span className="text-sm font-bold text-[#2A1810]">
                    {hasUnlistedRates ? "Listed Subtotal" : "Estimated Total"}
                  </span>
                  <span className="text-xl font-extrabold text-[#C84E10] tabular-nums">
                    {knownSubtotal > 0 ? `₹${knownSubtotal}` : "Confirmed on call"}
                    {knownSubtotal > 0 && hasUnlistedRates ? "+" : ""}
                  </span>
                </div>

                {hasUnlistedRates && (
                  <p className="mt-2 text-[11px] text-[#6B5A50]">
                    Unlisted items are confirmed by MFC before billing.
                  </p>
                )}

                <div className="mt-3.5 grid grid-cols-[1fr_1.45fr] gap-2.5">
                  <Link
                    href="/cart"
                    onClick={closeCart}
                    className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#C84E10]/60 bg-white px-4 text-sm font-bold text-[#C84E10] transition-colors hover:bg-[#FDF7F0]"
                  >
                    View Cart
                  </Link>
                  <Link
                    href="/checkout"
                    onClick={closeCart}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#C84E10] px-4 text-sm font-bold text-white transition-colors hover:bg-[#A93F0A]"
                  >
                    Proceed to Checkout
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>

                <div className="mt-2.5 text-center">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-xs font-medium text-[#7A685E] hover:text-[#C84E10]"
                  >
                    Clear cart
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
