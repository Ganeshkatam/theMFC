"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  ShoppingBag,
  TicketPercent,
} from "lucide-react";
import type { MenuCategory, MenuItem, PublicOffer } from "@/lib/types";
import {
  filterActiveEligibleOffers,
  formatOfferDiscountBadge,
  resolveOfferConditions,
  resolveOfferHref,
  resolveOfferImage,
  selectOfferShowcasePage,
} from "@/lib/offersShowcaseCore";

interface ActiveOffersBannerProps {
  offers?: PublicOffer[];
  menuItems?: MenuItem[];
  categories?: MenuCategory[];
}

function CopyCouponButton({
  code,
  copied,
  onCopy,
  variant = "light",
}: {
  code: string;
  copied: boolean;
  onCopy: () => void;
  variant?: "light" | "dark" | "hero";
}) {
  const styles =
    variant === "hero"
      ? "border-dashed border-white/55 bg-white/15 text-white hover:bg-white hover:text-[#9E2F06]"
      : variant === "dark"
        ? "border-dashed border-turmeric/60 bg-white/10 text-turmeric hover:bg-turmeric hover:text-[#2D160B]"
        : "border-dashed border-saffron/60 bg-white text-saffron hover:bg-saffron hover:text-white";

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onCopy();
      }}
      aria-label={`Copy coupon code ${code}`}
      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${styles}`}
    >
      <span>{code}</span>
      {copied ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );
}

export function ActiveOffersBanner({
  offers = [],
  menuItems = [],
  categories = [],
}: ActiveOffersBannerProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const eligibleOffers = useMemo(
    () => filterActiveEligibleOffers(offers, { bannerOnly: true }),
    [offers]
  );

  const showcase = useMemo(
    () => selectOfferShowcasePage(eligibleOffers, pageIndex, 2),
    [eligibleOffers, pageIndex]
  );

  if (!showcase.featured) return null;

  const featured = showcase.featured as PublicOffer;
  const supporting = showcase.supporting as PublicOffer[];
  const featuredImage = resolveOfferImage(featured, menuItems, categories);
  const featuredConditions = resolveOfferConditions(featured);
  const featuredHref = resolveOfferHref(featured);
  const featuredBadge = formatOfferDiscountBadge(featured);

  const copyCode = async (offer: PublicOffer) => {
    if (!offer.couponCode) return;
    try {
      await navigator.clipboard.writeText(offer.couponCode);
      setCopiedId(offer.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard unavailable — coupon code stays visible for manual entry
    }
  };

  return (
    <section
      id="offers"
      aria-label="Offers and Promotions"
      className="relative overflow-x-clip bg-[#FFF9F3] py-11 sm:py-16 lg:py-20"
    >
      {/* Restrained corner burnt-orange curves */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 -top-16 h-28 w-28 rounded-full bg-saffron/90 sm:h-32 sm:w-32 lg:-left-12 lg:-top-12 lg:h-36 lg:w-36"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -right-16 h-44 w-56 rounded-tl-[120px] bg-saffron/90 sm:h-52 sm:w-64"
      />

      <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Editorial Introduction */}
          <div className="lg:col-span-4 xl:col-span-3">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-charcoal">
              <TicketPercent className="h-4 w-4 text-saffron" aria-hidden="true" />
              <span>Offers &amp; Promotions</span>
            </div>
            <span
              aria-hidden="true"
              className="mt-2.5 block h-[3px] w-10 rounded-full bg-saffron"
            />

            <h2 className="mt-4 font-serif text-[38px] font-bold leading-[1.06] tracking-tight text-charcoal sm:text-[46px] lg:text-[48px]">
              Exclusive
              <br />
              Deals at <span className="text-saffron">MFC</span>
            </h2>

            <p className="mt-3.5 max-w-xs text-[14.5px] leading-relaxed text-grey sm:text-[15.5px]">
              Great food, better offers. Explore our latest promotions and save more on your favourites.
            </p>

            <div className="mt-6">
              <Link
                href="/offers"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-saffron px-6 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(234,88,12,0.24)] transition hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <span>View All Offers</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right Editorial Offer Composition */}
          <div className="min-w-0 lg:col-span-8 xl:col-span-9">
            {/* Upper Dominant Featured Offer Card */}
            <article className="group relative overflow-hidden rounded-[26px] bg-[linear-gradient(125deg,#A5330A_0%,#C2410C_52%,#8F2906_100%)] text-white shadow-[0_18px_40px_rgba(154,52,18,0.24)]">
              <div
                className={`grid grid-cols-1 ${
                  featuredImage ? "sm:grid-cols-12" : ""
                }`}
              >
                <div
                  className={`relative z-10 flex flex-col justify-between p-5 sm:p-8 ${
                    featuredImage ? "sm:col-span-7" : "max-w-2xl"
                  }`}
                >
                  <div>
                    <span className="inline-flex items-center rounded-md bg-[#FDE8CC] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#7A2A0A] shadow-xs">
                      {featuredBadge}
                    </span>

                    <h3 className="mt-4 font-serif text-[28px] font-bold leading-[1.1] text-white sm:text-[36px] lg:text-[40px]">
                      {featured.title}
                    </h3>

                    {featured.description && (
                      <p className="mt-2 line-clamp-2 max-w-md text-sm leading-relaxed text-white/88 sm:text-[15px]">
                        {featured.description}
                      </p>
                    )}

                    {featuredConditions.length > 0 && (
                      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/20 pt-3 text-xs font-medium text-white/90">
                        <span className="inline-flex items-center gap-1.5">
                          <ShoppingBag className="h-3.5 w-3.5 text-[#FDE8CC]" aria-hidden="true" />
                          {featuredConditions.join(" · ")}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <Link
                      href={featuredHref}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#FFF6EC] px-5 py-2 text-sm font-bold text-[#7A2A0A] shadow-xs transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <span>Order Now</span>
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </Link>

                    {featured.couponCode && (
                      <CopyCouponButton
                        code={featured.couponCode}
                        copied={copiedId === featured.id}
                        onCopy={() => void copyCode(featured)}
                        variant="hero"
                      />
                    )}
                  </div>
                </div>

                {featuredImage && (
                  <div className="relative aspect-[16/10] w-full overflow-hidden sm:col-span-5 sm:aspect-auto sm:min-h-[260px]">
                    <img
                      src={featuredImage.src}
                      alt={featuredImage.alt}
                      loading="lazy"
                      className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105 [mask-image:linear-gradient(to_bottom,transparent_0%,black_18%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,black_18%)] sm:[mask-image:linear-gradient(to_right,transparent_0%,black_26%)] sm:[-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_26%)]"
                    />
                  </div>
                )}
              </div>
            </article>

            {/* Supporting Offer Cards Row (alternating cream & deep espresso) */}
            {supporting.length > 0 && (
              <div
                className={`no-scrollbar mt-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto overscroll-x-contain pb-1 md:grid md:overflow-visible md:pb-0 ${
                  supporting.length === 1 ? "md:grid-cols-1" : "md:grid-cols-2"
                }`}
              >
                {supporting.map((offer, idx) => {
                  const isDark = idx % 2 === 1;
                  const img = resolveOfferImage(offer, menuItems, categories);
                  const cond = resolveOfferConditions(offer);
                  const href = resolveOfferHref(offer);
                  const badge = formatOfferDiscountBadge(offer);

                  return (
                    <article
                      key={offer.id}
                      className={`group flex w-[84%] max-w-[360px] shrink-0 snap-start items-center justify-between gap-4 overflow-hidden rounded-[22px] p-5 shadow-[0_10px_24px_rgba(24,24,27,0.08)] transition duration-200 hover:-translate-y-0.5 md:w-auto md:max-w-none ${
                        isDark
                          ? "bg-[#2C160C] text-white"
                          : "border border-[#F0DCC9] bg-[#FDEEE0] text-charcoal"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                            isDark
                              ? "bg-turmeric text-[#2C160C]"
                              : "bg-saffron/15 text-saffron-deep"
                          }`}
                        >
                          {badge}
                        </span>

                        <Link
                          href={href}
                          className="mt-2 block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                        >
                          <h3
                            className={`line-clamp-2 font-serif text-[22px] font-bold leading-tight transition-colors ${
                              isDark
                                ? "text-white group-hover:text-turmeric"
                                : "text-charcoal group-hover:text-saffron"
                            }`}
                          >
                            {offer.title}
                          </h3>
                        </Link>

                        <p
                          className={`mt-1.5 line-clamp-2 text-xs leading-relaxed ${
                            isDark ? "text-white/80" : "text-[#5C4940]"
                          }`}
                        >
                          {offer.description || cond.join(" · ") || "Applied at checkout when eligible."}
                        </p>

                        <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                          <Link
                            href={href}
                            className={`inline-flex min-h-[34px] items-center gap-1 text-xs font-bold hover:underline ${
                              isDark ? "text-turmeric" : "text-saffron-deep"
                            }`}
                          >
                            <span>Explore Deal</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>

                          {offer.couponCode && (
                            <CopyCouponButton
                              code={offer.couponCode}
                              copied={copiedId === offer.id}
                              onCopy={() => void copyCode(offer)}
                              variant={isDark ? "dark" : "light"}
                            />
                          )}
                        </div>
                      </div>

                      {img ? (
                        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-black/10 sm:h-28 sm:w-28">
                          <img
                            src={img.src}
                            alt={img.alt}
                            loading="lazy"
                            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                      ) : (
                        <div
                          aria-hidden="true"
                          className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl sm:h-24 sm:w-24 ${
                            isDark
                              ? "bg-white/10 text-turmeric"
                              : "bg-saffron/12 text-saffron"
                          }`}
                        >
                          <Gift className="h-8 w-8 sm:h-9 sm:w-9" strokeWidth={1.6} />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {/* Pagination controls when more than 3 active offers exist */}
            {showcase.totalPages > 1 && (
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setPageIndex((p) => (p - 1 + showcase.totalPages) % showcase.totalPages)
                  }
                  aria-label="Previous offers"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6CEB4] bg-[#FDEEE0] text-charcoal transition hover:bg-saffron hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>

                <div className="flex items-center gap-1.5" role="group" aria-label="Offer pages">
                  {Array.from({ length: showcase.totalPages }).map((_, idx) => {
                    const active = idx === showcase.pageIndex;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPageIndex(idx)}
                        aria-label={`Show offers page ${idx + 1}`}
                        aria-current={active ? "true" : undefined}
                        className={`h-2.5 rounded-full transition-all ${
                          active ? "w-6 bg-saffron" : "w-2.5 bg-[#E6CEB4] hover:bg-saffron/55"
                        }`}
                      />
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setPageIndex((p) => (p + 1) % showcase.totalPages)}
                  aria-label="Next offers"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-saffron text-white transition hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
