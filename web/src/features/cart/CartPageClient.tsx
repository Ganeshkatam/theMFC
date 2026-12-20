"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Cake,
  Info,
  MapPin,
  MessageCircle,
  Minus,
  PencilLine,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  Truck,
} from "lucide-react";
import { useCart } from "@/components/CartContext";
import { useLocation } from "@/components/LocationContext";
import { EmptyState } from "@/components/feedback/EmptyState";
import { getMenuItemImage } from "@/lib/images";
import { formatMenuItemRate } from "@/lib/format";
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
    totalCount,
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
  const { activeLocation, serviceability, openPicker } = useLocation();
  const [note, setNote] = useState("");

  if (entries.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        description="Explore our sweets, biryani, namkeen, bakery items, and cakes to start your order."
        actionLabel="Explore Menu"
        actionHref="/menu"
      />
    );
  }

  const activeBranch =
    branches.find((b) => b.id === selectedBranchId) ?? branches[0];
  const cakeEnquiryPhone = activeBranch?.whatsappPhone || "918083444888";
  const cakeEnquiryUrl = `https://wa.me/${cakeEnquiryPhone}?text=${encodeURIComponent(
    `Namaskaram MFC ${activeBranch?.shortName ?? ""}! I would like to request a custom cake design.`
  )}`;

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
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A685E]">
                  Your Location
                </p>
                <p className="truncate text-base font-bold text-[#2A1810]">
                  {activeLocation
                    ? `${activeLocation.label}${activeLocation.pin ? ` · ${activeLocation.pin}` : ""}`
                    : "Not set yet"}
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
                {group.entries.map(({ item, quantity }) => {
                  const lineTotal =
                    item.rate !== null ? `₹${item.rate * quantity}` : "On call";

                  return (
                    <li
                      key={item.id}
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
                                  : "border-maroon"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  item.dietary === "veg"
                                    ? "bg-leaf"
                                    : "bg-maroon"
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
                              : formatMenuItemRate(item)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <div className="inline-flex items-center rounded-xl border border-[#E5D5C5] bg-white">
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, quantity - 1)}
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
                            onClick={() => updateQty(item.id, quantity + 1)}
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
                          onClick={() => removeItem(item.id)}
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

        {/* Custom Cake Request Separate Enquiry Card */}
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#F0D5C2] bg-[#FDEEE2] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#C84E10]">
              <Cake className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#2A1810]">
                Custom Cake Request?
              </p>
              <p className="text-xs text-[#6B5A50]">
                Need a special design, message, or custom cake? Send a separate enquiry.
              </p>
            </div>
          </div>
          <a
            href={cakeEnquiryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#C84E10]/55 bg-white px-4 text-sm font-semibold text-[#C84E10] transition-colors hover:border-[#C84E10]"
          >
            <PencilLine className="h-4 w-4" aria-hidden="true" />
            Create Cake Enquiry
          </a>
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
              placeholder="Gift box packing, spice preference, or pickup timing"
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
            <span className="text-[#4B3A32]">
              Items ({totalCount})
            </span>
            <span className="font-bold text-[#2A1810] tabular-nums">
              {knownSubtotal > 0 ? `₹${knownSubtotal}` : "On call"}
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
              <Info className="h-3.5 w-3.5 text-[#9B8A80]" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold text-[#6B5A50]">
              {fulfillmentMode === "delivery"
                ? "Confirmed by branch"
                : "Free"}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-baseline justify-between rounded-xl bg-[#FDEEE2] px-4 py-3">
          <span className="text-base font-bold text-[#2A1810]">
            {hasUnlistedRates ? "Listed Total" : "Estimated Total"}
          </span>
          <span className="text-2xl font-extrabold text-[#C84E10] tabular-nums">
            {knownSubtotal > 0 ? `₹${knownSubtotal}` : "On call"}
            {knownSubtotal > 0 && hasUnlistedRates ? "+" : ""}
          </span>
        </div>

        {hasUnlistedRates && (
          <p className="mt-2 text-xs text-[#6B5A50]">
            Some items have in-store rates confirmed directly by{" "}
            <strong className="text-[#2A1810]">{activeBranch?.shortName}</strong>.
          </p>
        )}

        <Link
          href="/checkout"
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
          <MessageCircle className="h-4 w-4" />
          Enquire on WhatsApp
        </a>

        <p className="mt-3.5 flex items-center justify-center gap-1.5 text-center text-xs text-[#6B5A50]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#C84E10]" aria-hidden="true" />
          Totals verified by server at checkout
        </p>

        {/* Serviceability Summary */}
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#F0D5C2] bg-[#FDF7F0] p-3.5">
          {fulfillmentMode === "delivery" ? (
            <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#C84E10]" aria-hidden="true" />
          ) : (
            <Store className="mt-0.5 h-5 w-5 shrink-0 text-[#C84E10]" aria-hidden="true" />
          )}
          <div className="min-w-0 text-xs">
            <p className="font-bold text-[#2A1810]">
              {fulfillmentMode === "delivery"
                ? "Automatic Kitchen Assignment"
                : "Pickup Order"}
            </p>
            <p className="mt-0.5 text-[#6B5A50]">
              {activeLocation && serviceability
                ? fulfillmentMode === "delivery"
                  ? serviceability.delivery
                    ? "Delivery is available for your location."
                    : "Delivery isn't available here — switch to Pickup or update location."
                  : "We'll assign the best available MFC kitchen at checkout."
                : "Set your location to confirm delivery eligibility. Availability is verified at checkout."}
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
