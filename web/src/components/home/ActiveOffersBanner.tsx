"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, Tag } from "lucide-react";
import type { PublicOffer } from "@/lib/types";

export function ActiveOffersBanner({ offers = [] }: { offers?: PublicOffer[] }) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bannerOffers = offers.filter((o) => o.showBanner);
  if (bannerOffers.length === 0) return null;

  const copyCode = async (offer: PublicOffer) => {
    if (!offer.couponCode) return;
    try {
      await navigator.clipboard.writeText(offer.couponCode);
      setCopiedId(offer.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard unavailable — code stays visible for manual copy
    }
  };

  return (
    <section
      aria-label="Current MFC offers and promotions"
      className="border-y border-[#F3DFC9] bg-[#FFF2E4] py-5"
    >
      <div className="mx-auto w-full px-5 sm:px-8 lg:px-12 xl:px-16">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.18em] text-[#D9480F]">
            <Tag className="h-4 w-4" aria-hidden="true" />
            <span>Live Offers</span>
          </div>
          <Link
            href="/menu"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#D9480F] hover:underline"
          >
            Order &amp; Redeem
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="no-scrollbar mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1 md:grid md:grid-cols-2 md:overflow-visible md:pb-0 lg:grid-cols-3">
          {bannerOffers.slice(0, 3).map((offer) => (
            <div
              key={offer.id}
              className="flex w-[84%] max-w-[330px] shrink-0 snap-start items-center justify-between gap-3 rounded-2xl border border-[#F0D5BC] bg-white px-4 py-3 shadow-[0_6px_18px_rgba(45,22,11,0.05)] md:w-auto md:max-w-none"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#FDE047] px-2.5 py-0.5 text-[11px] font-bold text-[#3D2206]">
                    {offer.badgeLabel}
                  </span>
                  <h3 className="truncate text-sm font-extrabold text-[#2D160B]">
                    {offer.title}
                  </h3>
                </div>
                <p className="mt-1 line-clamp-1 text-xs text-[#6B5A50]">
                  {offer.description ||
                    (offer.minOrderInr > 0
                      ? `Min order ₹${offer.minOrderInr}`
                      : "Applied automatically at checkout")}
                </p>
              </div>

              {offer.couponCode && (
                <button
                  type="button"
                  onClick={() => void copyCode(offer)}
                  aria-label={`Copy coupon code ${offer.couponCode}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-[#D9480F]/60 bg-[#FFF5EC] px-2.5 py-1.5 font-mono text-xs font-bold text-[#D9480F] hover:bg-[#D9480F] hover:text-white"
                >
                  <span>{offer.couponCode}</span>
                  {copiedId === offer.id ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
