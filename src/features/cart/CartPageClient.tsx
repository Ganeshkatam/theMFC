"use client";

import React, { useState } from "react";
import Link from "next/link";
import { MessageCircle, Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "@/components/CartContext";
import { EmptyState } from "@/components/feedback/EmptyState";
import { formatMenuItemRate } from "@/lib/format";
import type { Branch } from "@/lib/types";

export function CartPageClient({ branches }: { branches: Branch[] }) {
  const {
    entries,
    knownSubtotal,
    hasUnlistedRates,
    updateQty,
    removeItem,
    clearCart,
    selectedBranchId,
    setSelectedBranchId,
    buildWhatsAppUrl,
  } = useCart();
  const [note, setNote] = useState("");

  if (entries.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        description="Explore our menu and find something you love."
        actionLabel="Explore Menu"
        actionHref="/menu"
      />
    );
  }

  const activeBranch =
    branches.find((b) => b.id === selectedBranchId) ?? branches[0];

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-6 lg:col-span-8">
        <div className="mb-4 flex items-center justify-between border-b border-border-warm pb-3">
          <h2 className="font-serif text-2xl font-semibold text-charcoal">
            Selected Items
          </h2>
          <button
            type="button"
            onClick={clearCart}
            className="text-xs font-semibold text-grey hover:text-error"
          >
            Clear Cart
          </button>
        </div>

        <ul className="divide-y divide-border-warm">
          {entries.map(({ item, quantity }) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-4 py-4"
            >
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-charcoal">
                  {item.name}
                </p>
                <p className="mt-0.5 text-xs text-grey tabular-nums">
                  {formatMenuItemRate(item)}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="inline-flex items-center rounded-[8px] border border-border-warm bg-cream">
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, quantity - 1)}
                    aria-label={`Decrease ${item.name} quantity`}
                    className="p-2 text-charcoal hover:text-maroon"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-7 text-center text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, quantity + 1)}
                    aria-label={`Increase ${item.name} quantity`}
                    className="p-2 text-charcoal hover:text-maroon"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label={`Remove ${item.name}`}
                  className="p-2 text-grey hover:text-error"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <aside className="mfc-card-shadow h-fit rounded-[16px] border border-border-warm bg-surface p-6 lg:col-span-4">
        <h2 className="font-serif text-xl font-semibold text-charcoal">
          Pickup Summary
        </h2>

        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="cart-page-branch"
              className="block text-xs font-semibold uppercase tracking-wider text-grey"
            >
              Pickup Branch
            </label>
            <select
              id="cart-page-branch"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="mt-1.5 h-[44px] w-full rounded-[10px] border border-border-warm bg-cream px-3 text-sm text-charcoal focus:outline-2 focus:outline-maroon"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.shortName} ({b.primaryPhone})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="cart-page-note"
              className="block text-xs font-semibold uppercase tracking-wider text-grey"
            >
              Order Instructions
            </label>
            <input
              id="cart-page-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add any special instructions"
              className="mt-1.5 h-[44px] w-full rounded-[10px] border border-border-warm bg-cream px-3 text-sm text-charcoal focus:outline-2 focus:outline-maroon"
            />
          </div>

          <div className="border-t border-border-warm pt-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-grey">Reference Subtotal</span>
              <span className="font-semibold text-charcoal tabular-nums">
                {knownSubtotal > 0 ? `₹${knownSubtotal}` : "In-store rates"}
                {knownSubtotal > 0 && hasUnlistedRates ? " + in-store items" : ""}
              </span>
            </div>
            <p className="mt-2 text-xs text-grey">
              Final bill and availability are confirmed by{" "}
              <strong className="text-charcoal">{activeBranch?.shortName}</strong>{" "}
              staff.
            </p>
          </div>

          <Link
            href="/checkout"
            className="flex min-h-[44px] w-full items-center justify-center rounded-[10px] bg-maroon px-5 py-3 text-sm font-semibold text-cream hover:bg-maroon-deep"
          >
            Continue to Checkout
          </Link>

          <a
            href={buildWhatsAppUrl(branches, note)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] border border-maroon/30 bg-cream px-5 py-2.5 text-sm font-semibold text-maroon hover:border-maroon"
          >
            <MessageCircle className="h-4 w-4" />
            Send on WhatsApp
          </a>
        </div>
      </aside>
    </div>
  );
}
