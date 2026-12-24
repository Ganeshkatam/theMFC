"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Leaf } from "lucide-react";
import type {
  MenuCategory,
  MenuItem,
  SignaturePromoPricing,
  SignatureSpecialtiesConfig,
} from "@/lib/types";
import {
  filterV1RestaurantCategories,
  filterV1RestaurantMenu,
} from "@/lib/v1Scope";
import { getMenuItemImage } from "@/lib/images";
import { formatMenuItemRate } from "@/lib/format";

interface DisplayPrice {
  sellingPrice: number | null;
  isStartingPrice: boolean;
  originalPrice: number | null;
  discountAmount: number | null;
  offerLabel: string | null;
  label: string;
}

function resolveDisplayPrice(
  item: MenuItem,
  promo?: SignaturePromoPricing | null
): DisplayPrice {
  if (promo && promo.active && typeof promo.promoRate === "number") {
    const compareAt =
      typeof promo.originalRate === "number" && promo.originalRate > promo.promoRate
        ? promo.originalRate
        : typeof item.rate === "number" && item.rate > promo.promoRate
          ? item.rate
          : null;
    const discountAmount = compareAt !== null ? compareAt - promo.promoRate : null;
    const offerLabel =
      promo.label?.trim() ||
      (discountAmount !== null ? `Save ₹${discountAmount}` : null);
    return {
      sellingPrice: promo.promoRate,
      isStartingPrice: false,
      originalPrice: compareAt,
      discountAmount,
      offerLabel,
      label: `₹${promo.promoRate}`,
    };
  }

  const variants = Array.isArray(item.variants)
    ? item.variants.filter((v) => v.available !== false)
    : [];

  if (variants.length > 0) {
    const prices = variants
      .map((v) => {
        if (typeof v.effectiveRate === "number") return v.effectiveRate;
        if (typeof v.overrideRate === "number") return v.overrideRate;
        if (typeof item.rate === "number") return Math.round(item.rate * v.multiplier);
        return null;
      })
      .filter((p): p is number => typeof p === "number" && Number.isFinite(p));

    if (prices.length > 0) {
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      const isStartingPrice = max > min;
      const originalPrice =
        !isStartingPrice &&
        typeof item.globalRate === "number" &&
        item.globalRate > min
          ? item.globalRate
          : null;
      const discountAmount = originalPrice !== null ? originalPrice - min : null;

      return {
        sellingPrice: min,
        isStartingPrice,
        originalPrice,
        discountAmount,
        offerLabel: discountAmount !== null ? `Save ₹${discountAmount}` : null,
        label: formatMenuItemRate(item),
      };
    }
  }

  if (typeof item.rate === "number") {
    const originalPrice =
      typeof item.globalRate === "number" && item.globalRate > item.rate
        ? item.globalRate
        : null;
    const discountAmount =
      originalPrice !== null ? originalPrice - item.rate : null;

    return {
      sellingPrice: item.rate,
      isStartingPrice: false,
      originalPrice,
      discountAmount,
      offerLabel: discountAmount !== null ? `Save ₹${discountAmount}` : null,
      label: formatMenuItemRate(item),
    };
  }

  return {
    sellingPrice: null,
    isStartingPrice: false,
    originalPrice: null,
    discountAmount: null,
    offerLabel: null,
    label: formatMenuItemRate(item),
  };
}

function DietaryMark({ dietary }: { dietary: MenuItem["dietary"] }) {
  const isVeg = dietary === "veg";
  return (
    <span
      title={isVeg ? "Vegetarian" : "Non-Vegetarian"}
      aria-label={isVeg ? "Vegetarian" : "Non-Vegetarian"}
      className={`inline-flex h-5 w-5 items-center justify-center rounded-[4px] border-[1.5px] bg-white shadow-xs ${
        isVeg ? "border-[#15803D]" : "border-[#B91C1C]"
      }`}
    >
      <span
        className={`h-2.5 w-2.5 rounded-full ${
          isVeg ? "bg-[#15803D]" : "bg-[#B91C1C]"
        }`}
      />
    </span>
  );
}

export function SignatureSpecialtiesSection({
  items,
  categories = [],
  config,
}: {
  items: MenuItem[];
  categories?: MenuCategory[];
  config?: SignatureSpecialtiesConfig;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activePage, setActivePage] = useState(0);
  const [hasScrolled, setHasScrolled] = useState(false);

  const categoryById = useMemo(() => {
    const map = new Map<string, MenuCategory>();
    for (const c of filterV1RestaurantCategories(categories)) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const { spotlight, dishes } = useMemo(() => {
    // Strictly hide unavailable dishes
    const available = filterV1RestaurantMenu(items).filter((i) => i.available);
    const byId = new Map(available.map((i) => [i.id, i]));
    const ordered = [...available].sort((a, b) => {
      const aScore = (a.featured ? 2 : 0) + (a.rate !== null ? 1 : 0);
      const bScore = (b.featured ? 2 : 0) + (b.rate !== null ? 1 : 0);
      return bScore - aScore;
    });

    const configuredHero =
      config?.featuredItemId ? byId.get(config.featuredItemId) ?? null : null;
    const heroDish =
      configuredHero ??
      ordered.find((i) => i.category === "biryani" && i.featured) ??
      ordered.find((i) => i.category === "biryani") ??
      ordered[0] ??
      null;

    const configuredList = Array.isArray(config?.specialtyItemIds)
      ? config.specialtyItemIds
          .map((id) => byId.get(id))
          .filter((item): item is MenuItem => Boolean(item) && item?.id !== heroDish?.id)
      : [];

    const carouselDishes =
      configuredList.length > 0
        ? configuredList
        : ordered.filter((i) => i.id !== heroDish?.id).slice(0, 12);

    return { spotlight: heroDish, dishes: carouselDishes };
  }, [items, config]);

  if (config && config.visible === false) return null;
  if (!spotlight && dishes.length === 0) return null;

  const promos = config?.promotionalPricing ?? {};
  const totalPages = Math.max(1, Math.ceil(dishes.length / 4));
  const spotlightPrice = spotlight
    ? resolveDisplayPrice(spotlight, promos[spotlight.id])
    : null;
  const spotlightDescription = spotlight
    ? spotlight.description?.trim() ||
      spotlight.note?.trim() ||
      categoryById.get(spotlight.category)?.subtitle ||
      categoryById.get(spotlight.category)?.label ||
      ""
    : "";

  const scrollToPage = (pageIndex: number) => {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(totalPages - 1, pageIndex));
    setActivePage(clamped);
    setHasScrolled(clamped > 0);
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior: "smooth",
    });
  };

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const scrolledNow = el.scrollLeft > 4;
    if (scrolledNow !== hasScrolled) setHasScrolled(scrolledNow);
    const next = Math.max(
      0,
      Math.min(totalPages - 1, Math.round(el.scrollLeft / el.clientWidth))
    );
    if (next !== activePage) setActivePage(next);
  };

  return (
    <section
      id="signatures"
      aria-label="Our Signature Specialties"
      className="relative overflow-hidden bg-[#0F3128]"
    >
      {/* Top Half: Cream Editorial Left + Burnt-Terracotta Curved Featured Dish Panel Right */}
      <div className="relative bg-[#FBF1E4]">
        <div className="relative grid w-full grid-cols-1 lg:min-h-[410px] lg:grid-cols-12">
          {/* Left Cream Editorial Panel */}
          <div className="relative z-10 flex flex-col justify-center px-5 pb-12 pt-12 sm:px-8 lg:col-span-4 lg:py-14 lg:pl-12 lg:pr-6 xl:pl-16">
            <div className="flex items-center gap-3">
              <span className="h-[1.5px] w-7 bg-[#C44314]/70" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C44314] sm:text-xs">
                MFC Signatures
              </span>
              <span className="h-[1.5px] w-7 bg-[#C44314]/70" aria-hidden="true" />
            </div>

            <h2 className="mt-4 font-serif text-[40px] font-bold italic leading-[1.03] tracking-[-0.02em] text-[#2D160B] sm:text-[48px] xl:text-[54px]">
              Our Signature
              <br />
              <span className="text-[#D9480F]">Specialties</span>
            </h2>

            <span
              aria-hidden="true"
              className="mt-3 block h-[2px] w-36 bg-[#D9480F]/45"
            />

            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#433027]">
              The most loved dishes at MFC — crafted with our signature recipes, rich flavours and the finest ingredients.
            </p>

            <div className="mt-7">
              <Link
                href="/menu"
                className="inline-flex items-center gap-2 rounded-full bg-[#C44314] px-7 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#A6350D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C44314]"
              >
                <span>Explore Specials</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right Burnt-Terracotta Curved Showcase (100% DB-Driven Featured Dish) */}
          <div className="relative bg-[radial-gradient(circle_at_75%_25%,#BA4112_0%,#8E2A0B_75%,#6E1E07_100%)] px-5 pb-14 pt-10 text-white sm:px-8 lg:col-span-8 lg:flex lg:items-center lg:py-12 lg:pl-24 lg:pr-12 xl:pl-32 xl:pr-16">
            {/* Curved cream left edge & saffron arc accent (Desktop) */}
            <svg
              viewBox="0 0 120 460"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-px z-10 hidden h-full w-24 lg:block xl:w-28"
            >
              <path
                d="M0,0 L110,0 C14,120 8,330 96,460 L0,460 Z"
                fill="#FBF1E4"
              />
              <path
                d="M110,0 C14,120 8,330 96,460"
                fill="none"
                stroke="#E57A25"
                strokeWidth="7"
              />
            </svg>

            {spotlight && spotlightPrice && (
              <div className="relative z-10 grid w-full grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-8">
                {/* Featured Dish Image directly from Database */}
                <Link
                  href={`/menu/${spotlight.category}?q=${encodeURIComponent(spotlight.name)}`}
                  className="group relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/35 bg-[#3A1A10] shadow-[0_18px_38px_rgba(0,0,0,0.35)] md:col-span-7"
                >
                  <img
                    src={getMenuItemImage(spotlight)}
                    alt={spotlight.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute left-3 top-3">
                    <DietaryMark dietary={spotlight.dietary} />
                  </span>
                </Link>

                {/* Featured Dish Details & Live Pricing */}
                <div className="flex flex-col items-start md:col-span-5">
                  <div className="mb-4 flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-[#D99B62] bg-[#FFF5E8] p-2 text-center shadow-md ring-4 ring-[#FFF5E8]/20">
                    <span className="font-serif text-[11px] font-bold leading-tight text-[#2D160B]">
                      MFC
                      <br />
                      Signature
                    </span>
                    <Leaf className="mt-0.5 h-3.5 w-3.5 text-[#C44314]" aria-hidden="true" />
                  </div>

                  <Link
                    href={`/menu/${spotlight.category}?q=${encodeURIComponent(spotlight.name)}`}
                    className="hover:underline"
                  >
                    <h3 className="font-serif text-[28px] font-bold leading-tight text-white sm:text-[32px]">
                      {spotlight.name}
                    </h3>
                  </Link>

                  {spotlightDescription && (
                    <p className="mt-1.5 line-clamp-2 text-sm text-white/85">
                      {spotlightDescription}
                    </p>
                  )}

                  <span
                    aria-hidden="true"
                    className="my-4 block h-[1px] w-full bg-white/25"
                  />

                  <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                    {spotlightPrice.sellingPrice !== null ? (
                      <>
                        {spotlightPrice.isStartingPrice && (
                          <span className="text-xs font-bold uppercase tracking-wider text-white/80">
                            From
                          </span>
                        )}
                        <span className="font-serif text-[32px] font-bold leading-none text-white sm:text-[36px]">
                          ₹{spotlightPrice.sellingPrice}
                        </span>
                      </>
                    ) : (
                      <span className="rounded-full bg-[#FFF5E8] px-3 py-1 text-xs font-bold text-[#2D160B]">
                        {spotlightPrice.label}
                      </span>
                    )}

                    {spotlightPrice.originalPrice !== null && (
                      <span className="text-sm font-medium text-white/75 line-through">
                        ₹{spotlightPrice.originalPrice}
                      </span>
                    )}
                    {spotlightPrice.offerLabel && (
                      <span className="rounded-full bg-[#FBE082] px-3 py-0.5 text-xs font-bold text-[#2D160B]">
                        {spotlightPrice.offerLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Organic Wave Transition into Deep Forest-Green Band */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-px z-20 overflow-hidden leading-none"
        >
          <svg
            viewBox="0 0 1440 44"
            preserveAspectRatio="none"
            className="block h-7 w-full sm:h-10"
          >
            <path
              d="M0,22 C240,42 460,2 760,20 C1060,38 1260,6 1440,18 L1440,44 L0,44 Z"
              fill="#0F3128"
            />
          </svg>
        </div>
      </div>

      {/* Bottom Half: Deep Forest-Green Signature Dishes Carousel */}
      <div className="relative z-10 mx-auto w-full px-5 pb-12 pt-8 sm:px-8 sm:pb-14 sm:pt-10 lg:px-12 xl:px-16">
        <div className="relative flex items-center gap-3">
          {/* Left chevron hidden until user slides the dishes */}
          {totalPages > 1 && hasScrolled && (
            <button
              type="button"
              aria-label="Previous signature dishes"
              onClick={() => scrollToPage(activePage - 1)}
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFF5E8] text-[#B83E14] shadow-md transition hover:scale-105 sm:flex"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div
            ref={trackRef}
            onScroll={handleScroll}
            className="no-scrollbar flex w-full snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth py-1 sm:gap-5"
          >
            {dishes.map((item) => {
              const cat = categoryById.get(item.category);
              const detailText =
                item.description?.trim() ||
                item.note?.trim() ||
                cat?.label ||
                item.category;
              const pricing = resolveDisplayPrice(item, promos[item.id]);

              return (
                <Link
                  key={item.id}
                  href={`/menu/${item.category}?q=${encodeURIComponent(item.name)}`}
                  className="group flex w-[250px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-white/25 bg-[#FFF6EB] shadow-[0_14px_30px_rgba(0,0,0,0.28)] transition hover:-translate-y-1 sm:w-[calc((100%-20px)/2)] lg:w-[calc((100%-60px)/4)]"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1D352E]">
                    <img
                      src={getMenuItemImage(item)}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute left-2.5 top-2.5">
                      <DietaryMark dietary={item.dietary} />
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="line-clamp-1 font-serif text-[18px] font-bold text-[#1F1510] transition-colors group-hover:text-[#C44314]">
                        {item.name}
                      </h3>
                      <p className="mt-1 line-clamp-1 text-xs font-medium text-[#5C4940]">
                        {detailText}
                      </p>
                      <span
                        className="mt-2 block h-[2px] w-7 rounded-full bg-[#D9480F]"
                        aria-hidden="true"
                      />
                    </div>

                    {/* Live Pricing Row */}
                    <div className="mt-3 flex flex-wrap items-center gap-2 tabular-nums">
                      {pricing.sellingPrice !== null ? (
                        <>
                          {pricing.isStartingPrice && (
                            <span className="text-[11px] font-bold uppercase tracking-wide text-[#7A685E]">
                              From
                            </span>
                          )}
                          <span className="text-[20px] font-extrabold leading-none text-[#1F1510]">
                            ₹{pricing.sellingPrice}
                          </span>
                          {pricing.originalPrice !== null && (
                            <span className="text-xs font-semibold text-[#7A685E] line-through">
                              ₹{pricing.originalPrice}
                            </span>
                          )}
                          {pricing.offerLabel ? (
                            <span className="ml-auto rounded-full bg-[#FBE082] px-2.5 py-0.5 text-[11px] font-bold text-[#2D160B]">
                              {pricing.offerLabel}
                            </span>
                          ) : (
                            !pricing.isStartingPrice &&
                            item.unit && (
                              <span className="text-xs font-medium text-[#7A685E]">
                                / {item.unit.replace(/^per\s+/i, "")}
                              </span>
                            )
                          )}
                        </>
                      ) : (
                        <span className="text-xs font-bold text-[#B83E14]">
                          {pricing.label}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {totalPages > 1 && activePage < totalPages - 1 && (
            <button
              type="button"
              aria-label="Next signature dishes"
              onClick={() => scrollToPage(activePage + 1)}
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFF5E8] text-[#B83E14] shadow-md transition hover:scale-105 sm:flex"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Bottom Pagination Dots + Outlined View Full Menu Pill */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-sm font-bold text-white">
          <div className="flex items-center gap-2">
            {Array.from({ length: totalPages }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Go to signature slide ${idx + 1}`}
                aria-current={idx === activePage ? "true" : undefined}
                onClick={() => scrollToPage(idx)}
                className={`h-2.5 w-2.5 rounded-full transition-all ${
                  idx === activePage
                    ? "bg-[#D95B16]"
                    : "bg-white/60 hover:bg-white"
                }`}
              />
            ))}
          </div>
          <span className="h-5 w-px bg-white/30" aria-hidden="true" />
          <Link
            href="/menu"
            className="inline-flex items-center gap-2 rounded-full border border-white/55 px-6 py-2 text-sm font-bold text-white transition hover:border-white hover:bg-white/10"
          >
            <span>View Full Menu</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
