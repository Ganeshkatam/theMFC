"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  TicketPercent,
} from "lucide-react";
import type { PublicOffer } from "@/lib/types";
import {
  filterActiveEligibleOffers,
  formatOfferDiscountBadge,
  resolveOfferConditions,
  resolveOfferHref,
} from "@/lib/offersShowcaseCore";

export function MenuOffersStrip({
  offers = [],
  onFilterByOfferHref,
}: {
  offers?: PublicOffer[];
  onFilterByOfferHref?: (href: string) => void;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [liveMsg, setLiveMsg] = useState("");
  const trackRef = useRef<HTMLDivElement>(null);

  const activeOffers = useMemo(
    () => filterActiveEligibleOffers(offers, { bannerOnly: false }) as PublicOffer[],
    [offers]
  );

  if (activeOffers.length === 0) return null;

  const copyCode = async (offer: PublicOffer) => {
    if (!offer.couponCode) return;
    try {
      await navigator.clipboard.writeText(offer.couponCode);
      setCopiedId(offer.id);
      setLiveMsg(`Copied coupon code ${offer.couponCode}`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === offer.id ? null : prev));
      }, 2000);
    } catch {
      setLiveMsg(`Coupon code is ${offer.couponCode}`);
    }
  };

  const scrollTrack = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: direction * Math.max(260, Math.round(el.clientWidth * 0.75)),
      behavior: prefersReduced ? "auto" : "smooth",
    });
  };

  return (
    <section
      aria-label="Active offers and coupons"
      className="space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF1E6] text-[#C2410C]">
            <TicketPercent className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="text-[15px] font-bold tracking-[-0.01em] text-[#18181B] sm:text-[16px]">
            Available Offers
          </h2>
          <span className="rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-bold text-[#52525B] tabular-nums">
            {activeOffers.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {activeOffers.length > 2 && (
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                onClick={() => scrollTrack(-1)}
                aria-label="Scroll offers left"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#18181B] transition hover:border-[#EA580C] hover:text-[#C2410C]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollTrack(1)}
                aria-label="Scroll offers right"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#18181B] transition hover:border-[#EA580C] hover:text-[#C2410C]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          <Link
            href="/offers"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#C2410C] hover:underline"
          >
            <span>All Offers</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {liveMsg}
      </p>

      <div
        ref={trackRef}
        className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1 scroll-smooth motion-reduce:scroll-auto"
      >
        {activeOffers.map((offer, idx) => {
          const badge = formatOfferDiscountBadge(offer);
          const conditions = resolveOfferConditions(offer).slice(0, 2);
          const href = resolveOfferHref(offer);
          const isCopied = copiedId === offer.id;
          const isAccent = idx === 0;
          const hasTargetedScope = offer.scope !== "cart" && href !== "/menu";

          return (
            <article
              key={offer.id}
              className={`relative flex w-[84%] min-w-[264px] max-w-[360px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border p-3.5 transition sm:w-[320px] lg:flex-1 lg:max-w-none ${
                isAccent
                  ? "border-[#EA580C]/30 bg-[linear-gradient(135deg,#FFF6ED_0%,#FFFFFF_72%)] shadow-[0_6px_18px_rgba(234,88,12,0.08)]"
                  : "border-[#E4E4E7] bg-white shadow-[0_4px_14px_rgba(24,24,27,0.04)] hover:border-[#EA580C]/35"
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EA580C] px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide text-white">
                      <Gift className="h-3 w-3" aria-hidden="true" />
                      {badge}
                    </span>
                    {offer.customerEligibility === "new_customer" && (
                      <span className="rounded-full bg-[#18181B] px-2 py-0.5 text-[10px] font-bold text-white">
                        1st Order
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 truncate text-[14px] font-bold text-[#18181B]">
                    {offer.title}
                  </h3>
                  {conditions.length > 0 && (
                    <p className="mt-0.5 truncate text-[11.5px] font-medium text-[#52525B]">
                      {conditions.join(" · ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-[#E4E4E7] pt-2.5">
                {offer.couponCode ? (
                  <button
                    type="button"
                    onClick={() => void copyCode(offer)}
                    aria-label={`Copy coupon code ${offer.couponCode}`}
                    className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-dashed border-[#EA580C]/60 bg-[#FFF7F0] px-2.5 font-mono text-[11px] font-bold text-[#C2410C] transition hover:bg-[#EA580C] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C]"
                  >
                    <span>{offer.couponCode}</span>
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-[#52525B]">
                    Auto-applied at checkout
                  </span>
                )}

                {hasTargetedScope ? (
                  <button
                    type="button"
                    onClick={() => onFilterByOfferHref?.(href)}
                    className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-bold text-[#C2410C] hover:underline"
                  >
                    <span>View items</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="text-[11px] font-medium text-[#52525B]">
                    All menu items
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
