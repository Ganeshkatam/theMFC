"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Crown,
  Drumstick,
  Flame,
  LayoutGrid,
  Sandwich,
  Soup,
  Utensils,
  UtensilsCrossed,
} from "lucide-react";
import { filterV1RestaurantCategories } from "@/lib/v1Scope";
import type { MenuCategory } from "@/lib/types";

type CategoryIconComponent = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
  "aria-hidden"?: boolean;
}>;

const CATEGORY_ICON_MAP = new Map<string, CategoryIconComponent>([
  ["biryani", Crown],
  ["starters", Flame],
  ["curries", Soup],
  ["kababs", Flame],
  ["roti-naans", UtensilsCrossed],
  ["fried-chicken", Drumstick],
  ["noodles", Utensils],
  ["fried-rice", Utensils],
  ["burgers", Sandwich],
]);

function resolveCategoryImage(category: MenuCategory): string {
  return category.imageUrl || `/images/categories/${category.id}.webp`;
}

function SmallCategoryCard({ category }: { category: MenuCategory }) {
  const Icon = CATEGORY_ICON_MAP.get(category.id) ?? UtensilsCrossed;
  const href = `/menu/${encodeURIComponent(category.id)}`;
  const imageSrc = resolveCategoryImage(category);

  return (
    <Link
      href={href}
      className="group relative flex h-[136px] snap-start flex-col justify-between overflow-hidden rounded-2xl bg-charcoal p-3 shadow-[0_8px_22px_rgba(24,24,27,0.12)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(24,24,27,0.2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:h-[164px] sm:p-4 md:h-[172px]"
    >
      <img
        src={imageSrc}
        alt={`${category.label} — ${category.subtitle}`}
        loading="lazy"
        className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(24,24,27,0.2)_0%,rgba(24,24,27,0.34)_45%,rgba(24,24,27,0.86)_100%)]"
      />

      <div className="relative z-10 flex items-center justify-between">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/18 text-white backdrop-blur-xs sm:h-8 sm:w-8">
          <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.9} aria-hidden={true} />
        </span>
      </div>

      <div className="relative z-10 flex items-end justify-between gap-1.5 sm:gap-2">
        <h3 className="font-serif text-[16px] font-bold leading-[1.12] text-white drop-shadow-xs sm:text-[19px] md:text-[21px]">
          {category.label}
        </h3>
        <span
          aria-hidden="true"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-saffron text-white shadow-xs transition-transform group-hover:translate-x-0.5 group-hover:bg-saffron-deep sm:h-7 sm:w-7"
        >
          <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
        </span>
      </div>
    </Link>
  );
}

export function RestaurantCategoriesSection({
  categories,
}: {
  categories: MenuCategory[];
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const { spotlight, others } = useMemo(() => {
    const allowed = [...filterV1RestaurantCategories(categories)].sort(
      (a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER)
    );
    if (allowed.length === 0) {
      return { spotlight: null, others: [] as MenuCategory[] };
    }
    const spotlightCat = allowed.find((c) => c.isSpotlight) ?? allowed[0];
    return {
      spotlight: spotlightCat,
      others: allowed.filter((c) => c.id !== spotlightCat.id),
    };
  }, [categories]);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    window.addEventListener("resize", updateScrollState);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, others.length]);

  const scrollGrid = (direction: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    const amount = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({
      left: direction === "right" ? amount : -amount,
      behavior: "smooth",
    });
  };

  if (!spotlight) return null;

  return (
    <section
      id="categories"
      aria-label="Quick ordering and restaurant menu categories"
      className="relative overflow-hidden bg-[#FFF9F3] py-10 sm:py-16 lg:py-20"
    >
      <div className="relative z-10 mx-auto w-full px-5 sm:px-8 lg:px-12 xl:px-16">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(300px,30%)_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)] lg:gap-10">
          {/* Left Editorial Column */}
          <div className="flex flex-col justify-between">
            <div className="lg:pt-2">
              <div className="flex items-center gap-3">
                <span className="h-[1.5px] w-8 bg-saffron/65" aria-hidden="true" />
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-saffron sm:text-xs">
                  Pick Your Mood
                </span>
                <span className="h-[1.5px] w-8 bg-saffron/65" aria-hidden="true" />
              </div>

              <h2 className="mt-4 font-serif text-[38px] font-bold leading-[1.06] tracking-[-0.02em] text-charcoal sm:text-[44px] xl:text-[46px]">
                What Are You
                <br />
                <span className="text-saffron">Craving Today?</span>
              </h2>

              <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-grey sm:text-[16px]">
                Explore our restaurant menu — freshly prepared specialties across every active category at MFC.
              </p>

              <div className="mt-7">
                <Link
                  href="/menu"
                  className="inline-flex items-center gap-2.5 rounded-full bg-saffron px-7 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:text-[15px]"
                >
                  <span>Explore Menu</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Subtle Heritage Fort Sketch Accent */}
            <div className="mt-8 hidden max-w-[360px] opacity-85 lg:block" aria-hidden="true">
              <img
                src="/images/categories-fort-sketch.webp"
                alt=""
                loading="lazy"
                className="h-auto w-full object-contain"
              />
            </div>
          </div>

          {/* Right Bento: Pinned Spotlight + Scrollable 2-Row Category Grid */}
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(220px,28%)_minmax(0,1fr)] xl:grid-cols-[235px_minmax(0,1fr)]">
            {/* Pinned Spotlight Category */}
            <Link
              href={`/menu/${encodeURIComponent(spotlight.id)}`}
              className="group relative flex h-[196px] flex-col justify-between overflow-hidden rounded-3xl bg-charcoal p-4 text-white shadow-[0_14px_34px_rgba(24,24,27,0.22)] transition duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:h-[224px] sm:p-6 md:h-[360px]"
            >
              <img
                src={resolveCategoryImage(spotlight)}
                alt={`${spotlight.label} — ${spotlight.subtitle}`}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(24,24,27,0.9)_0%,rgba(24,24,27,0.72)_54%,rgba(24,24,27,0.2)_100%)] md:bg-[linear-gradient(180deg,rgba(24,24,27,0.88)_0%,rgba(24,24,27,0.62)_46%,rgba(24,24,27,0.16)_80%,rgba(24,24,27,0.34)_100%)]"
              />

              <div className="relative z-10 flex h-full flex-col justify-between md:block">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBE09B] px-3 py-1 text-[11px] font-bold text-[#3D2206] shadow-xs">
                    <Crown className="h-3.5 w-3.5 text-saffron-deep" aria-hidden="true" />
                    Most Loved at MFC
                  </span>

                  <h3 className="mt-2.5 font-serif text-[32px] font-bold leading-none text-white sm:mt-3 sm:text-[38px] md:mt-4 md:text-[42px]">
                    {spotlight.label}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 max-w-[230px] text-[13px] leading-snug text-white/88 sm:text-[13.5px] md:mt-2.5 md:line-clamp-none md:leading-relaxed">
                    {spotlight.subtitle}
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/60 bg-white/10 text-white backdrop-blur-xs transition-colors group-hover:border-saffron group-hover:bg-saffron md:mt-4 md:h-10 md:w-10"
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </Link>

            {/* Scrollable 2-row Category Grid (shows 6 cards on desktop, scroll right for more) */}
            <div className="relative min-w-0">
              {canScrollLeft && (
                <button
                  type="button"
                  onClick={() => scrollGrid("left")}
                  aria-label="Scroll categories left"
                  className="absolute -left-3 top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-saffron/30 bg-white text-saffron shadow-md transition hover:bg-saffron hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron md:flex"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              {canScrollRight && (
                <button
                  type="button"
                  onClick={() => scrollGrid("right")}
                  aria-label="Scroll categories right"
                  className="absolute -right-3 top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-saffron/30 bg-white text-saffron shadow-md transition hover:bg-saffron hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron md:flex"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              <div
                ref={scrollRef}
                tabIndex={0}
                role="region"
                aria-label="Scrollable menu categories"
                onScroll={updateScrollState}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") {
                    e.preventDefault();
                    scrollGrid("right");
                  } else if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    scrollGrid("left");
                  }
                }}
                className="grid snap-x snap-mandatory grid-flow-col grid-rows-[136px_136px] gap-2.5 overflow-x-auto overscroll-x-contain scroll-smooth no-scrollbar touch-pan-x focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron auto-cols-[calc((100%-0.625rem)/2.2)] sm:gap-4 sm:grid-rows-[164px_164px] sm:auto-cols-[calc((100%-1rem)/2)] md:grid-rows-[172px_172px] xl:auto-cols-[calc((100%-2rem)/3)]"
              >
                {others.map((category) => (
                  <SmallCategoryCard key={category.id} category={category} />
                ))}

                <Link
                  href="/menu"
                  className="group flex h-[136px] snap-start flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed border-saffron/45 bg-[#FFF8F1] p-3 text-center transition duration-200 hover:-translate-y-0.5 hover:border-saffron hover:bg-[#FDF0E3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:h-[164px] sm:p-5 md:h-[172px]"
                >
                  <LayoutGrid
                    className="h-6 w-6 text-saffron sm:h-7 sm:w-7"
                    strokeWidth={1.7}
                    aria-hidden="true"
                  />
                  <span className="mt-2 font-serif text-[17px] font-bold leading-tight text-charcoal sm:mt-2.5 sm:text-[21px]">
                    View Full
                    <br />
                    Menu
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-2 inline-flex h-7 w-7 items-center justify-center rounded-full border border-saffron/65 text-saffron transition-colors group-hover:bg-saffron group-hover:text-white sm:mt-3 sm:h-8 sm:w-8"
                  >
                    <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
