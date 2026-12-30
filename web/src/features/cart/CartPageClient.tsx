"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  Info,
  MapPin,
  Minus,
  Plus,
  Store,
  Tag,
  Trash2,
  Truck,
} from "lucide-react";
import { useCart } from "@/components/CartContext";
import { DeliveryFeeInfoPopover } from "@/components/DeliveryFeeInfoPopover";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { useLocation } from "@/components/LocationContext";
import { AvailableCouponsPicker } from "@/components/offers/AvailableCouponsPicker";
import { EmptyState } from "@/components/feedback/EmptyState";
import { getMenuItemImage } from "@/lib/images";
import { formatMenuItemRate } from "@/lib/format";
import { getCartLineKey } from "@/lib/cartLineCore";
import { getPublicApiBase } from "@/lib/env";
import { resolveOfferHref, type OfferLike } from "@/lib/offersShowcaseCore";
import type { Branch } from "@/lib/types";

function formatCategoryName(categoryId: string): string {
  return categoryId
    .split("-")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ");
}

export function CartPageClient({ branches }: { branches: Branch[] }) {
  const {
    entries,
    groups,
    uniqueProductCount,
    totalQuantity,
    knownSubtotal,
    hasUnlistedRates,
    updateQty,
    removeItem,
    clearCart,
    selectedBranchId,
    fulfillmentMode,
    setFulfillmentMode,
    buildWhatsAppUrl,
  } = useCart();
  const { activeLocation, openPicker } = useLocation();
  const [note, setNote] = useState("");
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState("");
  const [appliedOffer, setAppliedOffer] = useState<{
    code: string | null;
    title: string;
    badgeLabel: string;
    discountAmountInr: number;
    payableTotalInr: number;
  } | null>(null);

  const autoAppliedUrlCouponRef = useRef(false);
  const [pendingUrlCoupon, setPendingUrlCoupon] = useState("");
  const [pendingCouponHref, setPendingCouponHref] = useState("/menu");

  const handleValidateCoupon = useCallback(
    async (e?: React.FormEvent, codeOverride?: string) => {
      if (e) e.preventDefault();
      const code = (codeOverride ?? couponInput).trim().toUpperCase();
      if (!code) return;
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
          offer?: { title?: string; badgeLabel?: string; couponCode?: string | null };
          error?: string;
        };
        if (!res.ok || !data.valid || !data.applied || !data.offer) {
          setAppliedOffer(null);
          setCouponOpen(true);
          setCouponError(data.error || "This coupon cannot be applied to your current cart.");
          return;
        }
        setAppliedOffer({
          code: data.offer.couponCode || code,
          title: data.offer.title || code,
          badgeLabel: data.offer.badgeLabel || "",
          discountAmountInr: Number(data.discountAmountInr ?? 0),
          payableTotalInr: Number(data.payableTotalInr ?? knownSubtotal),
        });
        setCouponOpen(true);
      } catch {
        setCouponError("Unable to validate coupon right now. Please try again.");
      } finally {
        setCouponChecking(false);
      }
    },
    [couponInput, entries, activeLocation, knownSubtotal]
  );

  // Pre-fill & auto-validate coupon from /offers -> /cart?coupon=CODE
  useEffect(() => {
    if (autoAppliedUrlCouponRef.current || entries.length === 0) return;
    let cancelled = false;
    try {
      const code = new URLSearchParams(window.location.search).get("coupon");
      const clean = (code || "").trim().toUpperCase();
      if (clean) {
        autoAppliedUrlCouponRef.current = true;
        queueMicrotask(() => {
          if (cancelled) return;
          setCouponInput(clean);
          void handleValidateCoupon(undefined, clean);
        });
      }
    } catch {
      // Ignore query parse failures
    }
    return () => {
      cancelled = true;
    };
  }, [entries.length, handleValidateCoupon]);

  // Preserve ?coupon=CODE on empty cart and link directly to eligible menu items
  useEffect(() => {
    if (entries.length > 0) return;
    let cancelled = false;
    try {
      const raw = new URLSearchParams(window.location.search).get("coupon") || "";
      const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32);
      if (!clean) return;
      queueMicrotask(() => {
        if (!cancelled) setPendingUrlCoupon(clean);
      });
      void fetch(`${getPublicApiBase()}/offers`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { offers?: OfferLike[] } | null) => {
          if (cancelled) return;
          const match = (data?.offers || []).find(
            (o) => (o.couponCode || "").trim().toUpperCase() === clean
          );
          if (match) setPendingCouponHref(resolveOfferHref(match));
        })
        .catch(() => {
          // Keep fallback /menu link
        });
    } catch {
      // Ignore query parse failures
    }
    return () => {
      cancelled = true;
    };
  }, [entries.length]);

  if (entries.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        description={
          pendingUrlCoupon
            ? `Coupon ${pendingUrlCoupon} is ready — add eligible items to validate and apply it. Final eligibility is confirmed at checkout.`
            : "Explore our biryanis, curries, starters, noodles, and burgers to start your order."
        }
        actionLabel={pendingUrlCoupon ? "Browse Eligible Items" : "Explore Menu"}
        actionHref={pendingUrlCoupon ? pendingCouponHref : "/menu"}
      />
    );
  }

  const activeBranch =
    branches.find((b) => b.id === selectedBranchId) ?? branches[0];
  void activeBranch;

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left: Items & Branch/Fulfilment Card */}
      <div className="rounded-2xl border border-[#EFE3D7] bg-[#FFFBF7] p-4 shadow-[0_8px_28px_rgba(42,24,16,0.05)] sm:p-6 lg:col-span-8">
        {/* Location & Fulfilment Top Bar */}
        <div className="flex flex-col gap-4 border-b border-[#EFE3D7] pb-5 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDEEE2] text-[#C84E10]">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A685E]">
                    Delivery Address
                  </p>
                  {activeLocation?.isDefault && (
                    <span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-bold text-[#14532D]">
                      Default
                    </span>
                  )}
                </div>
                <p className="truncate text-base font-bold text-[#2A1810]">
                  {activeLocation
                    ? `${activeLocation.label}${activeLocation.pin ? ` · ${activeLocation.pin}` : ""}`
                    : "Select delivery address"}
                </p>
                {activeLocation?.address && (
                  <p className="truncate text-xs text-[#6B5A50]">
                    {activeLocation.address}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={openPicker}
              className="shrink-0 rounded-lg border border-[#E5D5C5] bg-white px-3 py-1.5 text-xs font-bold text-[#C84E10] hover:border-[#C84E10]"
            >
              {activeLocation ? "Change" : "Set Location"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 md:border-l md:border-[#EFE3D7] md:pl-5">
            <span className="text-xs font-semibold text-[#6B5A50]">
              Fulfilment
            </span>
            <div
              role="group"
              aria-label="Fulfilment method"
              className="inline-flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setFulfillmentMode("delivery")}
                aria-pressed={fulfillmentMode === "delivery"}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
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
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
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
        </div>

        {/* Grouped Item Rows */}
        <div className="space-y-4">
          {groups.map((group, idx) => (
            <div
              key={group.groupId}
              className={
                groups.length > 1
                  ? "rounded-xl border border-[#EFE3D7] bg-white p-4"
                  : ""
              }
            >
              {groups.length > 1 && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE3D7] pb-2.5 text-xs">
                  <div>
                    <span className="font-bold text-[#2A1810]">
                      {fulfillmentMode === "delivery"
                        ? `Delivery ${idx + 1} of ${groups.length}`
                        : `Pickup ${idx + 1} of ${groups.length}`}{" "}
                      · {group.label}
                    </span>
                    <span className="ml-2 text-[#7A685E]">
                      ({group.estimateLabel})
                    </span>
                  </div>
                  <span className="font-bold text-[#C84E10] tabular-nums">
                    Group subtotal:{" "}
                    {group.knownSubtotal > 0
                      ? `₹${group.knownSubtotal}`
                      : "On call"}
                  </span>
                </div>
              )}

              <ul className="divide-y divide-[#EFE3D7]">
                {group.entries.map(({ item, quantity, packMultiplier }) => {
                  const lineTotal =
                    item.rate !== null ? `₹${item.rate * quantity}` : "On call";

                  return (
                    <li
                      key={getCartLineKey(item.id, packMultiplier)}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        <div className="h-18 w-24 shrink-0 overflow-hidden rounded-xl border border-[#EFE3D7] bg-[#FDF7F0]">
                          <img
                            src={getMenuItemImage(item)}
                            alt={item.name}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              aria-label={
                                item.dietary === "veg"
                                  ? "Vegetarian"
                                  : "Non-vegetarian"
                              }
                              className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[2px] border ${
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
                            <p className="truncate text-base font-bold text-[#2A1810]">
                              {item.name}
                            </p>
                          </div>
                          <p className="mt-0.5 text-xs text-[#7A685E]">
                            {formatCategoryName(item.category)} • {item.unit}
                          </p>
                          <p className="mt-1 text-sm font-bold text-[#2A1810] tabular-nums">
                            {item.rate !== null
                              ? `₹${item.rate}`
                              : formatMenuItemRate(item)}{" "}
                            <span className="text-xs font-semibold text-[#7A685E]">
                              · {quantity} qty
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <div className="inline-flex items-center rounded-xl border border-[#E5D5C5] bg-white">
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, quantity - 1, packMultiplier)}
                            aria-label={`Decrease ${item.name} quantity`}
                            className="p-2.5 text-[#2A1810] hover:text-[#C84E10]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-7 text-center text-sm font-bold tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, quantity + 1, packMultiplier)}
                            aria-label={`Increase ${item.name} quantity`}
                            className="p-2.5 text-[#2A1810] hover:text-[#C84E10]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <span className="min-w-16 text-right text-base font-extrabold text-[#2A1810] tabular-nums">
                          {lineTotal}
                        </span>

                        <button
                          type="button"
                          onClick={() => removeItem(item.id, packMultiplier)}
                          aria-label={`Remove ${item.name}`}
                          className="rounded-xl border border-[#EFE3D7] bg-white p-2.5 text-[#7A685E] transition-colors hover:border-[#C84E10]/40 hover:text-[#C84E10]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {/* Optional Order Note + Clear */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1">
            <label
              htmlFor="cart-page-note"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#7A685E]"
            >
              Order Instructions (Optional)
            </label>
            <input
              id="cart-page-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Spice preference, cutlery request, or pickup timing"
              className="mt-1.5 h-[42px] w-full rounded-xl border border-[#E5D5C5] bg-white px-3.5 text-sm text-[#2A1810] placeholder:text-[#9B8A80] focus:border-[#C84E10] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={clearCart}
            className="shrink-0 self-start rounded-xl px-3 py-2 text-xs font-semibold text-[#7A685E] hover:text-[#C84E10] sm:self-auto"
          >
            Clear Cart
          </button>
        </div>
      </div>

      {/* Right: Sticky Order Summary Card */}
      <aside className="rounded-2xl border border-[#EFE3D7] bg-[#FFFBF7] p-5 shadow-[0_8px_28px_rgba(42,24,16,0.05)] sm:p-6 lg:sticky lg:top-24 lg:col-span-4">
        <h2 className="font-serif text-2xl font-bold text-[#2A1810]">
          Order Summary
        </h2>

        <div className="mt-5 space-y-3 text-sm">
          {groups.length > 1 && (
            <div className="space-y-1.5 rounded-xl bg-[#FDF7F0] p-3 text-xs">
              {groups.map((g, idx) => (
                <div key={g.groupId} className="flex items-center justify-between">
                  <span className="text-[#4B3A32]">
                    {fulfillmentMode === "delivery"
                      ? `Delivery ${idx + 1}`
                      : `Pickup ${idx + 1}`}{" "}
                    ({g.label})
                  </span>
                  <span className="font-bold text-[#2A1810] tabular-nums">
                    {g.knownSubtotal > 0 ? `₹${g.knownSubtotal}` : "On call"}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-[#4B3A32]">Items</span>
            <span className="font-bold text-[#2A1810] tabular-nums">
              {uniqueProductCount}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#4B3A32]">Total quantity</span>
            <span className="font-bold text-[#2A1810] tabular-nums">
              {totalQuantity}
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-[#EFE3D7] pt-3">
            <span className="text-[#4B3A32]">
              {hasUnlistedRates ? "Listed Subtotal" : "Subtotal"}
            </span>
            <span className="font-bold text-[#2A1810] tabular-nums">
              {knownSubtotal > 0 ? `₹${knownSubtotal}` : "On call"}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[#4B3A32]">
              {fulfillmentMode === "delivery" ? "Delivery Fee" : "Pickup"}
              <DeliveryFeeInfoPopover
                mode={fulfillmentMode}
                branchName={
                  activeBranch?.shortName || activeBranch?.name || null
                }
                deliveryRadiusKm={activeBranch?.deliveryRadiusKm ?? null}
              />
            </span>
            <span className="text-xs font-semibold text-[#6B5A50]">
              {fulfillmentMode === "delivery"
                ? "Confirmed at checkout"
                : "Free"}
            </span>
          </div>
        </div>

        {/* Collapsible Coupon Validation Box (Authoritative Server Check) */}
        <div
          id="coupons"
          className="mt-4 scroll-mt-24 overflow-hidden rounded-2xl border border-[#F0DFD0] bg-[#FFF8F1]"
        >
          <button
            type="button"
            onClick={() => setCouponOpen((v) => !v)}
            aria-expanded={couponOpen}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-[#FFF2E4]"
          >
            <span className="flex items-center gap-2 text-xs font-bold text-[#7A2A0A]">
              <Tag className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
              {appliedOffer
                ? `Coupon applied: ${appliedOffer.code || appliedOffer.title}`
                : "Have a coupon code?"}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#C2410C] transition-transform duration-200 ${
                couponOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {couponOpen && (
            <form
              onSubmit={(e) => void handleValidateCoupon(e)}
              className="space-y-2 border-t border-[#F0DFD0] bg-white px-3.5 py-3"
            >
              <label htmlFor="cart-coupon-input" className="sr-only">
                Coupon Code
              </label>
              <div className="flex gap-2">
                <input
                  id="cart-coupon-input"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className="min-w-0 flex-1 rounded-xl border border-[#E5D5C5] bg-white px-3 py-2 font-mono text-xs uppercase text-[#2A1810] outline-none focus:border-[#C84E10]"
                />
                {appliedOffer ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedOffer(null);
                      setCouponInput("");
                      setCouponError("");
                    }}
                    className="shrink-0 rounded-xl border border-[#E5D5C5] bg-white px-3 py-2 text-xs font-bold text-[#2A1810] hover:border-[#C84E10]"
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={couponChecking || !couponInput.trim()}
                    className="shrink-0 rounded-xl bg-[#2A1810] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#C84E10] disabled:opacity-50"
                  >
                    {couponChecking ? "Checking…" : "Apply"}
                  </button>
                )}
              </div>
              {couponError && (
                <p role="alert" className="text-xs font-medium text-[#991B1B]">
                  {couponError}
                </p>
              )}
              {appliedOffer && (
                <p className="text-xs font-semibold text-[#14663b]">
                  {appliedOffer.title} applied ({appliedOffer.badgeLabel}) · −₹{appliedOffer.discountAmountInr}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Always-accessible Available Offers button opening a modal */}
        <div className="mt-2.5">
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
            appliedCode={appliedOffer?.code}
            busy={couponChecking}
            onApply={(code) => void handleValidateCoupon(undefined, code)}
            onRemove={() => {
              setAppliedOffer(null);
              setCouponInput("");
              setCouponError("");
            }}
            onAppliedInvalidated={() => {
              setAppliedOffer(null);
              setCouponError("Applied coupon is no longer eligible for your updated cart.");
            }}
            onAppliedUpdated={(offer) => {
              if (
                typeof offer.discountAmountInr === "number" &&
                typeof offer.payableTotalInr === "number"
              ) {
                setAppliedOffer((prev) =>
                  prev &&
                  (prev.discountAmountInr !== offer.discountAmountInr ||
                    prev.payableTotalInr !== offer.payableTotalInr)
                    ? {
                        ...prev,
                        discountAmountInr: offer.discountAmountInr!,
                        payableTotalInr: offer.payableTotalInr!,
                      }
                    : prev
                );
              }
            }}
          />
        </div>

        <div className="mt-4 space-y-2 rounded-xl bg-[#FDEEE2] px-4 py-3">
          {appliedOffer && appliedOffer.discountAmountInr > 0 && (
            <div className="flex items-center justify-between text-xs font-semibold text-[#14663b]">
              <span>Coupon Discount</span>
              <span className="tabular-nums">−₹{appliedOffer.discountAmountInr}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between">
            <span className="text-base font-bold text-[#2A1810]">
              {hasUnlistedRates ? "Listed Total" : "Estimated Total"}
            </span>
            <span className="text-2xl font-extrabold text-[#C84E10] tabular-nums">
              {knownSubtotal > 0
                ? `₹${appliedOffer ? appliedOffer.payableTotalInr : knownSubtotal}`
                : "On call"}
              {knownSubtotal > 0 && hasUnlistedRates ? "+" : ""}
            </span>
          </div>
        </div>

        {hasUnlistedRates && (
          <p className="mt-2 text-xs text-[#6B5A50]">
            Some items have in-store rates confirmed directly by{" "}
            <strong className="text-[#2A1810]">MFC</strong>.
          </p>
        )}

        <Link
          href={appliedOffer?.code ? `/checkout?coupon=${encodeURIComponent(appliedOffer.code)}` : "/checkout"}
          className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C84E10] px-5 text-base font-bold text-white transition-colors hover:bg-[#A93F0A]"
        >
          Proceed to Checkout
          <ArrowRight className="h-4 w-4" />
        </Link>

        <a
          href={buildWhatsAppUrl(branches, note)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#E5D5C5] bg-white px-4 text-sm font-semibold text-[#4B3A32] transition-colors hover:border-[#C84E10]/50 hover:text-[#C84E10]"
        >
          <WhatsAppIcon className="h-4 w-4" />
          Enquire on WhatsApp
        </a>
      </aside>
    </div>
  );
}
