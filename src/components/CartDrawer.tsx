"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { MessageCircle, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useCart } from "./CartContext";
import type { Branch } from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";

export function CartDrawer({ branches }: { branches: Branch[] }) {
  const {
    entries,
    totalCount,
    knownSubtotal,
    hasUnlistedRates,
    isOpen,
    closeCart,
    updateQty,
    removeItem,
    clearCart,
    selectedBranchId,
    setSelectedBranchId,
    buildWhatsAppUrl,
  } = useCart();

  const [customerNote, setCustomerNote] = useState("");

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
            className="fixed inset-0 bg-espresso/55"
          />

          {/* Slide-over Panel */}
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-turmeric/30 bg-ivory text-espresso shadow-2xl overscroll-contain"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-espresso/10 bg-parchment px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-maroon" />
                <div>
                  <h2
                    id="cart-drawer-title"
                    className="font-serif text-xl font-semibold text-espresso"
                  >
                    Takeaway &amp; Inquiry List
                  </h2>
                  <p className="text-xs text-cocoa">
                    {totalCount} {totalCount === 1 ? "item" : "items"} · Sent directly via WhatsApp
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close takeaway drawer"
                className="rounded-full p-2 text-cocoa transition-colors hover:bg-ivory hover:text-espresso"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 overscroll-contain">
              {entries.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-turmeric/40 bg-parchment text-maroon">
                    <ShoppingBag className="h-6 w-6" />
                  </div>
                  <p className="font-serif text-xl font-semibold text-espresso">
                    Your takeaway list is empty
                  </p>
                  <p className="mt-1 max-w-xs text-sm text-cocoa">
                    Add sweets, savories, bakery items, or family dining dishes from the menu ledger to send a quick WhatsApp order.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Branch Routing Selector */}
                  <div className="rounded-xl border border-espresso/10 bg-parchment/70 p-3.5">
                    <label
                      htmlFor="cart-branch-select"
                      className="block text-xs font-semibold uppercase tracking-wider text-cocoa"
                    >
                      Pickup / Inquiry Branch
                    </label>
                    <select
                      id="cart-branch-select"
                      value={selectedBranchId}
                      onChange={(e) => setSelectedBranchId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-espresso/20 bg-ivory px-3 py-2 text-sm font-medium text-espresso focus:border-maroon focus:outline-none"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.shortName} ({b.primaryPhone})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Items */}
                  <ul className="divide-y divide-espresso/10">
                    {entries.map(({ item, quantity }) => (
                      <li key={item.id} className="flex items-start justify-between gap-3 py-3.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              aria-label={item.dietary === "veg" ? "Vegetarian" : "Non-vegetarian"}
                              className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border ${
                                item.dietary === "veg"
                                  ? "border-leaf"
                                  : "border-maroon"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  item.dietary === "veg" ? "bg-leaf" : "bg-maroon"
                                }`}
                              />
                            </span>
                            <p className="truncate text-sm font-semibold text-espresso">
                              {item.name}
                            </p>
                          </div>
                          <p className="mt-0.5 text-xs text-cocoa tabular-nums">
                            {formatMenuItemRate(item)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="inline-flex items-center rounded-full border border-espresso/15 bg-parchment">
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, quantity - 1)}
                              aria-label={`Decrease ${item.name} quantity`}
                              className="p-1.5 text-espresso hover:text-maroon"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-6 text-center text-xs font-semibold tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, quantity + 1)}
                              aria-label={`Increase ${item.name} quantity`}
                              className="p-1.5 text-espresso hover:text-maroon"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="p-1.5 text-cocoa/70 hover:text-maroon"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {/* Optional Note */}
                  <div>
                    <label
                      htmlFor="cart-note"
                      className="block text-xs font-semibold uppercase tracking-wider text-cocoa"
                    >
                      Pickup Time or Packing Note (Optional)
                    </label>
                    <input
                      id="cart-note"
                      type="text"
                      value={customerNote}
                      onChange={(e) => setCustomerNote(e.target.value)}
                      placeholder="e.g., Pickup at 6:30 PM, gift box packing"
                      className="mt-1.5 w-full rounded-lg border border-espresso/20 bg-parchment/40 px-3 py-2 text-sm text-espresso placeholder:text-cocoa/50 focus:border-maroon focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            {entries.length > 0 && (
              <div className="border-t border-espresso/10 bg-parchment px-5 py-4">
                <div className="mb-3 flex items-baseline justify-between text-sm">
                  <span className="text-cocoa">Reference Subtotal</span>
                  <span className="font-semibold text-espresso tabular-nums">
                    {knownSubtotal > 0 ? `₹${knownSubtotal}` : "In-store rates"}
                    {knownSubtotal > 0 && hasUnlistedRates ? " + in-store items" : ""}
                  </span>
                </div>
                <p className="mb-3 text-[11px] leading-relaxed text-cocoa">
                  Final bill and availability are confirmed directly by{" "}
                  <strong className="font-semibold text-espresso">
                    {activeBranch?.shortName}
                  </strong>{" "}
                  counter staff on WhatsApp.
                </p>
                <div className="flex flex-col gap-2">
                  <Link
                    href="/checkout"
                    onClick={closeCart}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-[10px] bg-maroon px-5 py-2.5 text-sm font-semibold text-cream transition-colors hover:bg-maroon-deep"
                  >
                    Continue to Checkout
                  </Link>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={clearCart}
                      className="rounded-[10px] border border-espresso/20 px-4 py-2 text-xs font-semibold text-cocoa transition-colors hover:border-maroon hover:text-maroon"
                    >
                      Clear
                    </button>
                    <a
                      href={buildWhatsAppUrl(branches, customerNote)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-1 items-center justify-center gap-2 rounded-[10px] border border-maroon/30 bg-surface px-4 py-2 text-xs font-semibold text-maroon transition-colors hover:border-maroon"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Send on WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
