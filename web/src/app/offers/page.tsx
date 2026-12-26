import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, TicketPercent } from "lucide-react";
import { readStore } from "@/lib/store";
import {
  filterActiveEligibleOffers,
  formatOfferDiscountBadge,
  resolveOfferConditions,
  resolveOfferHref,
} from "@/lib/offersShowcaseCore";
import type { PublicOffer } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Offers & Promotions",
  description: "Explore current active offers and promotions at Manikanta Food Court.",
};

export default async function OffersPage() {
  const store = await readStore();
  const activeOffers = filterActiveEligibleOffers(store.offers, {
    bannerOnly: false,
  }) as PublicOffer[];

  return (
    <div className="min-h-[70vh] bg-[#FFF9F3] py-12 sm:py-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <Link
          href="/#offers"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-saffron hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Home
        </Link>

        <div className="mt-4 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-charcoal">
          <TicketPercent className="h-4 w-4 text-saffron" aria-hidden="true" />
          <span>Offers &amp; Promotions</span>
        </div>
        <span
          aria-hidden="true"
          className="mt-2 block h-[3px] w-10 rounded-full bg-saffron"
        />
        <h1 className="mt-3 font-serif text-4xl font-bold tracking-tight text-charcoal sm:text-5xl">
          Exclusive Deals at <span className="text-saffron">MFC</span>
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-grey sm:text-base">
          See our latest deals below. Eligible discounts are applied when you check out.
        </p>

        {activeOffers.length === 0 ? (
          <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DFCBB8] bg-white/75 px-6 py-20 text-center">
            <TicketPercent className="h-8 w-8 text-saffron/70" aria-hidden="true" />
            <h2 className="mt-3 font-serif text-2xl font-bold text-charcoal">
              No active promotions right now
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-grey">
              Check back soon for new MFC offers, or browse our full restaurant menu.
            </p>
            <Link
              href="/menu"
              className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-saffron px-6 text-sm font-bold text-white transition hover:bg-saffron-deep"
            >
              Browse Menu
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {activeOffers.map((offer) => {
              const conditions = resolveOfferConditions(offer);
              return (
                <article
                  key={offer.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#F0DCC9] bg-white p-6 shadow-[0_8px_22px_rgba(24,24,27,0.06)]"
                >
                  <div>
                    <span className="inline-flex items-center rounded-full bg-[#FDE8CC] px-3 py-1 text-xs font-extrabold text-[#7A2A0A]">
                      {formatOfferDiscountBadge(offer)}
                    </span>
                    <h2 className="mt-3 font-serif text-2xl font-bold leading-snug text-charcoal">
                      {offer.title}
                    </h2>
                    {offer.description && (
                      <p className="mt-1.5 text-sm leading-relaxed text-grey">
                        {offer.description}
                      </p>
                    )}
                    {conditions.length > 0 && (
                      <p className="mt-3 text-xs font-medium text-[#5C4940]">
                        {conditions.join(" · ")}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE3D7] pt-4">
                    {offer.couponCode ? (
                      <span className="rounded-lg border border-dashed border-saffron/60 bg-[#FFF5EC] px-2.5 py-1 font-mono text-xs font-bold text-saffron-deep">
                        {offer.couponCode}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-grey">
                        Auto-applied if eligible
                      </span>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      {offer.couponCode && (
                        <Link
                          href={`/cart?coupon=${encodeURIComponent(offer.couponCode)}#coupons`}
                          className="inline-flex min-h-[38px] items-center rounded-xl border border-saffron/70 bg-white px-3.5 text-xs font-bold text-saffron-deep transition hover:bg-[#FFF5EC]"
                        >
                          Apply in Cart
                        </Link>
                      )}
                      <Link
                        href={resolveOfferHref(offer)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-saffron px-4 text-xs font-bold text-white hover:bg-saffron-deep"
                      >
                        Order Now
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
