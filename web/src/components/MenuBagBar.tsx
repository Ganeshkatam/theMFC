"use client";

import React from "react";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { useCart } from "./CartContext";

/**
 * Floating live bag summary bar shown on `/menu` once the customer adds items.
 * Positioned above MobileStickyBar on phones/tablets and bottom-right on desktop.
 */
export function MenuBagBar() {
  const {
    uniqueProductCount,
    totalQuantity,
    knownSubtotal,
    hasUnlistedRates,
    openCart,
  } = useCart();

  if (uniqueProductCount <= 0) return null;

  const subtotalText =
    knownSubtotal > 0
      ? `₹${knownSubtotal}${hasUnlistedRates ? "+" : ""}`
      : "In-store rate";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[94px] z-20 flex justify-center px-4 lg:bottom-6 lg:justify-end lg:px-8">
      <button
        type="button"
        onClick={openCart}
        aria-label={`View bag with ${totalQuantity} item${totalQuantity === 1 ? "" : "s"}, subtotal ${subtotalText}`}
        className="pointer-events-auto flex w-full max-w-[420px] items-center justify-between gap-4 rounded-2xl bg-[linear-gradient(90deg,#18181B_0%,#2C160C_100%)] px-4 py-3 text-white shadow-[0_14px_34px_rgba(24,24,27,0.34)] ring-1 ring-white/10 transition hover:brightness-110 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] lg:w-auto lg:min-w-[300px]"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EA580C] text-white">
            <ShoppingBag className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="text-left leading-tight">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/75 tabular-nums">
              {totalQuantity} item{totalQuantity === 1 ? "" : "s"} in bag
            </p>
            <p className="mt-0.5 text-[15px] font-extrabold text-white tabular-nums">
              {subtotalText}
            </p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#C2410C]">
          <span>View Bag</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
}
