"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ChevronDown,
  Gift,
  MapPin,
  Minus,
  Plus,
  ShoppingCart,
  Store,
  Tag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "./CartContext";
import { useLocation } from "./LocationContext";
import { AvailableCouponsPicker } from "@/components/offers/AvailableCouponsPicker";
import { getPublicApiBase } from "@/lib/env";
import { getMenuItemImage } from "@/lib/images";
import type { Branch } from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { getCartLineKey } from "@/lib/cartLineCore";

interface AppliedDrawerCoupon {
  code: string;
  title: string;
  discountAmountInr: number;
  payableTotalInr: number;
  appliedSubtotal: number;
}

export function CartDrawer({ branches }: { branches: Branch[] }) {
  const {
    entries,
    groups,
    uniqueProductCount,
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

  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedDrawerCoupon | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, closeCart]);

  const handleApplyCoupon = useCallback(
    async (e?: React.FormEvent, codeOverride?: string) => {
      if (e) e.preventDefault();
      const code = (codeOverride ?? couponInput).trim().toUpperCase();
      if (!code || entries.length === 0 || couponChecking) return;
      if (codeOverride !== undefined) setCouponInput(code);
      setCouponChecking(true);
      setCouponError("");
      try {
        const res = await fetch(`${getPublicApiBase()}/offers/validate`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            couponCode: code,
            items: entries.map((en) => ({
              productId: en.item.id,
              quantity: en.quantity,
              ...(en.packMultiplier !== undefined ? { packMultiplier: en.packMultiplier } : {}),
            })),
            location: activeLocation
              ? {
                  pin: activeLocation.pin || undefined,
                  lat: activeLocation.lat ?? undefined,
                  lng: activeLocation.lng ?? undefined,
                  source: activeLocation.source || "user-address",
                }
              : undefined,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          valid?: boolean;
          applied?: boolean;
          discountAmountInr?: number;
          payableTotalInr?: number;
          offer?: { title?: string; couponCode?: string | null };
          error?: string;
        };
        if (!res.ok || !data.valid || !data.applied || !data.offer) {
          setAppliedCoupon(null);
          setCouponError(data.error || "This coupon cannot be applied to your cart.");
          return;
        }
        setAppliedCoupon({
          code: data.offer.couponCode || code,
          title: data.offer.title || code,
          discountAmountInr: Number(data.discountAmountInr ?? 0),
          payableTotalInr: Number(data.payableTotalInr ?? knownSubtotal),
          appliedSubtotal: knownSubtotal,
        });
        setCouponInput(data.offer.couponCode || code);
      } catch {
        setCouponError("Unable to validate coupon right now. Please try again.");
      } finally {
        setCouponChecking(false);
      }
    },
    [couponInput, entries, couponChecking, activeLocation, knownSubtotal]
  );

  const activeBranch =
    branches.find((b) => b.id === selectedBranchId) ?? branches[0];
  const locationLabel = activeLocation
    ? `${activeLocation.label}${activeLocation.pin ? ` · ${activeLocation.pin}` : ""}`
    : activeBranch
      ? `${activeBranch.shortName || activeBranch.name} Branch`
      : "Set delivery location";

  const effectiveCoupon =
    appliedCoupon && entries.length > 0 && appliedCoupon.appliedSubtotal === knownSubtotal
      ? appliedCoupon
      : null;
  const discountInr = effectiveCoupon
    ? Math.max(0, Math.min(effectiveCoupon.discountAmountInr, knownSubtotal))
    : 0;
  const payableTotal = Math.max(0, knownSubtotal - discountInr);
  const checkoutHref = effectiveCoupon
    ? `/checkout?coupon=${encodeURIComponent(effectiveCoupon.code)}`
    : "/checkout";

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-drawer-title"
        >
          {/* Dimmed backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeCart}
            className="fixed inset-0 bg-[#241309]/45 backdrop-blur-[2px]"
          />

          {/* Slide-over white side panel */}
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 330, damping: 34 }}
            className="relative z-10 flex h-full w-full max-w-[420px] flex-col bg-white text-[#241309] shadow-[0_0_50px_rgba(36,19,9,0.22)] overscroll-contain sm:rounded-l-[24px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 pb-3 pt-5">
              <h2
                id="cart-drawer-title"
                className="font-serif text-[23px] font-bold tracking-tight text-[#241309]"
              >
                Your Cart ({uniqueProductCount})
              </h2>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close cart panel"
                className="rounded-full p-2 text-[#4B3A32] transition-colors hover:bg-[#FFF5EC] hover:text-[#241309] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>

            {/* Branch / Location Strip + Compact Fulfilment Toggle */}
            <div className="space-y-2.5 border-b border-[#F2E7DC] px-5 pb-4">
              <button
                type="button"
                onClick={openPicker}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#F0E2D3] bg-[#FFF8F1] px-3.5 py-2.5 text-left transition hover:border-[#D98249]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#EA580C]" aria-hidden="true" />
                  <span className="truncate text-[13.5px] font-semibold text-[#241309]">
                    {locationLabel}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-bold text-[#C2410C] underline underline-offset-2">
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

              {entries.length > 0 && (
                <div
                  role="group"
                  aria-label="Fulfilment method"
                  className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#FAF4ED] p-1"
                >
                  <button
                    type="button"
                    onClick={() => setFulfillmentMode("delivery")}
                    aria-pressed={fulfillmentMode === "delivery"}
                    className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                      fulfillmentMode === "delivery"
                        ? "bg-white text-[#C2410C] shadow-xs"
                        : "text-[#6E5C50] hover:text-[#241309]"
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                    Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillmentMode("pickup")}
                    aria-pressed={fulfillmentMode === "pickup"}
                    className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                      fulfillmentMode === "pickup"
                        ? "bg-white text-[#C2410C] shadow-xs"
                        : "text-[#6E5C50] hover:text-[#241309]"
                    }`}
                  >
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    Pickup
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 overscroll-contain">
              {entries.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[#EFE2D5] bg-[#FFF8F1] text-[#EA580C]">
                    <ShoppingCart className="h-6 w-6" />
                  </div>
                  <p className="font-serif text-xl font-bold text-[#241309]">
                    Your cart is empty
                  </p>
                  <p className="mt-1.5 max-w-xs text-sm text-[#6E5C50]">
                    Add biryanis, curries, starters, or breads from our menu to get started.
                  </p>
                  <Link
                    href="/menu"
                    onClick={closeCart}
                    className="mt-5 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-6 text-sm font-bold text-white transition hover:opacity-95"
                  >
                    Explore Menu
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Cart Item Rows */}
                  <div className="space-y-3">
                    {groups.map((group, idx) => (
                      <div
                        key={group.groupId}
                        className={
                          groups.length > 1
                            ? "rounded-2xl border border-[#EFE2D5] bg-[#FFFCFA] p-3"
                            : ""
                        }
                      >
                        {groups.length > 1 && (
                          <div className="mb-2 flex items-center justify-between border-b border-[#F2E7DC] pb-1.5 text-[11px]">
                            <span className="font-bold text-[#241309]">
                              {fulfillmentMode === "delivery"
                                ? `Delivery ${idx + 1} of ${groups.length}`
                                : `Pickup ${idx + 1} of ${groups.length}`}{" "}
                              · {group.label}
                            </span>
                            <span className="font-semibold text-[#C2410C] tabular-nums">
                              {group.knownSubtotal > 0
                                ? `₹${group.knownSubtotal}`
                                : "On call"}
                            </span>
                          </div>
                        )}
                        <ul className="divide-y divide-[#F3EAE0]">
                          {group.entries.map(({ item, quantity, packMultiplier }) => (
                            <li
                              key={getCartLineKey(item.id, packMultiplier)}
                              className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0"
                            >
                              <div className="h-[62px] w-[62px] shrink-0 overflow-hidden rounded-xl border border-[#EFE2D5] bg-[#FAF4ED]">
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
                                  <p className="truncate text-[14.5px] font-bold text-[#241309]">
                                    {item.name}
                                  </p>
                                </div>
                                <p className="mt-0.5 truncate text-xs text-[#6E5C50]">
                                  {item.unit}
                                </p>
                                <p className="mt-1 text-[14.5px] font-extrabold text-[#241309] tabular-nums">
                                  {item.rate !== null
                                    ? `₹${item.rate}`
                                    : formatMenuItemRate(item)}
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                <div className="inline-flex h-8 items-center rounded-lg border border-[#E7D8C9] bg-white">
                                  <button
                                    type="button"
                                    onClick={() => updateQty(item.id, quantity - 1, packMultiplier)}
                                    aria-label={`Decrease ${item.name} quantity`}
                                    className="px-2 text-[#C2410C] transition hover:bg-[#FFF5EC]"
                                  >
                                    <Minus className="h-3.5 w-3.5" strokeWidth={2.5} />
                                  </button>
                                  <span className="min-w-6 text-center text-xs font-bold text-[#241309] tabular-nums">
                                    {quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateQty(item.id, quantity + 1, packMultiplier)}
                                    aria-label={`Increase ${item.name} quantity`}
                                    className="px-2 text-[#C2410C] transition hover:bg-[#FFF5EC]"
                                  >
                                    <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeItem(item.id, packMultiplier)}
                                  aria-label={`Remove ${item.name}`}
                                  className="rounded-lg p-1.5 text-[#DC2626]/80 transition-colors hover:bg-[#FCECED] hover:text-[#B91C1C]"
                                >
                                  <Trash2 className="h-4 w-4" strokeWidth={1.9} />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  {/* Collapsible Coupon Code Card */}
                  <div className="overflow-hidden rounded-2xl border border-[#F0DFD0] bg-[#FFF8F1]">
                    <button
                      type="button"
                      onClick={() => setCouponOpen((v) => !v)}
                      aria-expanded={couponOpen}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-[#FFF2E4]"
                    >
                      <span className="flex items-center gap-2.5 text-[13.5px] font-bold text-[#7A2A0A]">
                        <Tag className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
                        {effectiveCoupon
                          ? `Coupon applied: ${effectiveCoupon.code}`
                          : "Have a coupon code?"}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#C2410C] transition-transform duration-200 ${
                          couponOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {couponOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="border-t border-[#F0DFD0] bg-white px-3.5 py-3">
                            {effectiveCoupon ? (
                              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#EAF6EE] px-3 py-2 text-xs">
                                <span className="font-bold text-[#15803D]">
                                  {effectiveCoupon.code} (−₹{effectiveCoupon.discountAmountInr})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAppliedCoupon(null);
                                    setCouponInput("");
                                    setCouponError("");
                                  }}
                                  className="font-bold text-[#991B1B] hover:underline"
                                >
                                  Remove
                                </button>
                              </div>
                            ) : (
                              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                                <input
                                  type="text"
                                  value={couponInput}
                                  onChange={(e) => {
                                    setCouponInput(e.target.value.toUpperCase());
                                    if (couponError) setCouponError("");
                                  }}
                                  placeholder="Enter code"
                                  className="min-w-0 flex-1 rounded-xl border border-[#E5D5C5] bg-[#FFFBF7] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[#241309] outline-none placeholder:normal-case placeholder:font-normal placeholder:tracking-normal focus:border-[#EA580C]"
                                />
                                <button
                                  type="submit"
                                  disabled={couponChecking || !couponInput.trim()}
                                  className="shrink-0 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#C2410C] disabled:opacity-50"
                                >
                                  {couponChecking ? "…" : "Apply"}
                                </button>
                              </form>
                            )}
                            {couponError && (
                              <p className="mt-2 text-[11.5px] font-medium text-[#B91C1C]">
                                {couponError}
                              </p>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Available Offers Button opening a modal */}
                  <AvailableCouponsPicker
                    variant="modal"
                    items={entries.map((en) => ({
                      productId: en.item.id,
                      quantity: en.quantity,
                      ...(en.packMultiplier !== undefined ? { packMultiplier: en.packMultiplier } : {}),
                    }))}
                    location={
                      activeLocation
                        ? {
                            pin: activeLocation.pin || undefined,
                            lat: activeLocation.lat ?? undefined,
                            lng: activeLocation.lng ?? undefined,
                            source: activeLocation.source || "user-address",
                          }
                        : null
                    }
                    appliedCode={effectiveCoupon?.code}
                    busy={couponChecking}
                    onApply={(code) => void handleApplyCoupon(undefined, code)}
                    onRemove={() => {
                      setAppliedCoupon(null);
                      setCouponInput("");
                      setCouponError("");
                    }}
                    onAppliedInvalidated={() => {
                      setAppliedCoupon(null);
                      setCouponError("Applied coupon is no longer eligible for your updated cart.");
                    }}
                  />

                  {/* Summary Card */}
                  <div className="rounded-2xl border border-[#EFE2D5] bg-white p-4 shadow-[0_2px_12px_rgba(36,19,9,0.03)]">
                    <div className="space-y-2 text-[13.5px]">
                      <div className="flex items-center justify-between text-[#4E433A]">
                        <span>Subtotal</span>
                        <span className="font-semibold text-[#241309] tabular-nums">
                          {knownSubtotal > 0 ? `₹${knownSubtotal}` : "On call"}
                        </span>
                      </div>
                      {discountInr > 0 && (
                        <div className="flex items-center justify-between text-[#4E433A]">
                          <span>Discount</span>
                          <span className="font-bold text-[#15803D] tabular-nums">
                            −₹{discountInr}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="my-3 h-px bg-[#F2E7DC]" />
                    <div className="flex items-baseline justify-between">
                      <span className="text-[15.5px] font-extrabold text-[#241309]">
                        {hasUnlistedRates ? "Listed Total" : "Payable Total"}
                      </span>
                      <span className="text-[22px] font-extrabold text-[#EA580C] tabular-nums">
                        {payableTotal > 0 ? `₹${payableTotal}` : knownSubtotal > 0 ? `₹${knownSubtotal}` : "On call"}
                        {knownSubtotal > 0 && hasUnlistedRates ? "+" : ""}
                      </span>
                    </div>
                  </div>

                  {/* Savings Pill */}
                  {discountInr > 0 && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-[#F3DEC7] bg-[#FFF8F1] px-3.5 py-2.5">
                      <Gift className="h-4.5 w-4.5 shrink-0 text-[#EA580C]" aria-hidden="true" />
                      <span className="text-[13px] font-bold text-[#15803D]">
                        You&apos;re saving ₹{discountInr} on this order!
                      </span>
                    </div>
                  )}

                  {hasUnlistedRates && (
                    <p className="text-[11px] text-[#6E5C50]">
                      Unlisted items are confirmed by MFC before billing.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Footer CTA */}
            {entries.length > 0 && (
              <div className="border-t border-[#F2E7DC] bg-white px-5 pb-5 pt-3.5">
                <Link
                  href={checkoutHref}
                  onClick={closeCart}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-6 text-[15.5px] font-bold text-white shadow-[0_8px_20px_rgba(194,65,12,0.28)] transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  Proceed to Checkout
                  <ArrowRight className="h-4.5 w-4.5" strokeWidth={2.4} />
                </Link>
                <div className="mt-2.5 flex items-center justify-center gap-4 text-[11.5px] font-medium text-[#7A685E]">
                  <Link href="/cart" onClick={closeCart} className="hover:text-[#C2410C]">
                    View full cart
                  </Link>
                  <span aria-hidden="true" className="text-[#E2D3C4]">·</span>
                  <button
                    type="button"
                    onClick={clearCart}
                    className="hover:text-[#B91C1C]"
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
