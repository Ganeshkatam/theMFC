"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bike,
  ChevronLeft,
  ChevronRight,
  Crown,
  Drumstick,
  Flame,
  LayoutGrid,
  QrCode,
  Sandwich,
  ShoppingBag,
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

const QUICK_ORDER_PATHS = [
  { href: "/menu", label: "Delivery", Icon: Bike },
  { href: "/menu", label: "Pickup", Icon: ShoppingBag },
  { href: "/qr", label: "Dine-In QR", Icon: QrCode },
] as const;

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
      className="group relative flex min-h-[154px] snap-start items-stretch justify-between overflow-hidden rounded-2xl border border-[#F3E2D0] bg-[#FDF1E4] shadow-[0_8px_22px_rgba(24,24,27,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-saffron/45 hover:shadow-[0_14px_30px_rgba(24,24,27,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
    >
      <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-between p-4 pr-2 sm:p-5 sm:pr-2">
        <div>
          <Icon className="h-6 w-6 text-saffron" strokeWidth={1.7} aria-hidden={true} />
          <h3 className="mt-2 font-serif text-[19px] font-bold leading-[1.14] text-charcoal transition-colors group-hover:text-saffron sm:text-[21px]">
            {category.label}
          </h3>
        </div>

        <span
          aria-hidden="true"
          className="mt-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-saffron text-white shadow-xs transition-transform group-hover:translate-x-0.5 group-hover:bg-saffron-deep"
        >
          <ArrowRight className="h-4 w-4" />
        </span>
      </div>

      <div className="relative w-[44%] shrink-0 overflow-hidden sm:w-[46%]">
        <img
          src={imageSrc}
          alt={`${category.label} — ${category.subtitle}`}
          loading="lazy"
          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#FDF1E4] to-transparent"
        />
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
      className="relative overflow-hidden bg-[#FFF9F3] py-14 sm:py-16 lg:py-20"
    >
      <div className="relative z-10 mx-auto w-full px-5 sm:px-8 lg:px-12 xl:px-16">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-8">
          {/* Left Editorial Column */}
          <div className="flex flex-col justify-between lg:col-span-4 xl:col-span-3">
            <div className="lg:pt-6">
              <div className="flex items-center gap-3">
                <span className="h-[1.5px] w-8 bg-saffron/65" aria-hidden="true" />
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-saffron sm:text-xs">
                  Pick Your Mood
                </span>
                <span className="h-[1.5px] w-8 bg-saffron/65" aria-hidden="true" />
              </div>

              <h2 className="mt-4 font-serif text-[38px] font-bold leading-[1.06] tracking-[-0.02em] text-charcoal sm:text-[44px] xl:text-[42px]">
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

              {/* Subtle Quick Ordering links (no branch selector) */}
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-grey">
                {QUICK_ORDER_PATHS.map(({ href, label, Icon }) => (
                  <Link
                    key={label}
                    href={href}
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-saffron"
                  >
                    <Icon className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
                    {label}
                  </Link>
                ))}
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
          <div className="grid grid-cols-1 items-stretch gap-4 lg:col-span-8 xl:col-span-9 md:grid-cols-[minmax(220px,28%)_minmax(0,1fr)] xl:grid-cols-[minmax(230px,26%)_minmax(0,1fr)]">
            {/* Pinned Spotlight Category */}
            <Link
              href={`/menu/${encodeURIComponent(spotlight.id)}`}
              className="group relative flex min-h-[324px] flex-col justify-between overflow-hidden rounded-3xl bg-charcoal p-6 text-white shadow-[0_14px_34px_rgba(24,24,27,0.22)] transition duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <img
                src={resolveCategoryImage(spotlight)}
                alt={`${spotlight.label} — ${spotlight.subtitle}`}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover object-bottom transition-transform duration-500 group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(24,24,27,0.9)_0%,rgba(24,24,27,0.68)_44%,rgba(24,24,27,0.16)_78%,rgba(24,24,27,0.32)_100%)]"
              />

              <div className="relative z-10">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBE09B] px-3 py-1 text-[11px] font-bold text-[#3D2206] shadow-xs">
                  <Crown className="h-3.5 w-3.5 text-saffron-deep" aria-hidden="true" />
                  Most Loved at MFC
                </span>

                <h3 className="mt-4 font-serif text-[38px] font-bold leading-none text-white sm:text-[42px]">
                  {spotlight.label}
                </h3>
                <p className="mt-2.5 max-w-[220px] text-[13.5px] leading-relaxed text-white/88">
                  {spotlight.subtitle}
                </p>

                <span
                  aria-hidden="true"
                  className="mt-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/60 bg-white/10 text-white backdrop-blur-xs transition-colors group-hover:border-saffron group-hover:bg-saffron"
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
                role="region"
                aria-label="Scrollable menu categories"
                onScroll={updateScrollState}
                className="grid h-full snap-x snap-mandatory grid-flow-col grid-rows-2 gap-4 overflow-x-auto scroll-smooth py-0.5 no-scrollbar auto-cols-[80%] sm:auto-cols-[calc((100%-1rem)/2)] xl:auto-cols-[calc((100%-2rem)/3)]"
              >
                {others.map((category) => (
                  <SmallCategoryCard key={category.id} category={category} />
                ))}

                <Link
                  href="/menu"
                  className="group flex min-h-[154px] snap-start flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed border-saffron/45 bg-[#FFF8F1] p-5 text-center transition duration-200 hover:-translate-y-0.5 hover:border-saffron hover:bg-[#FDF0E3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  <LayoutGrid
                    className="h-7 w-7 text-saffron"
                    strokeWidth={1.7}
                    aria-hidden="true"
                  />
                  <span className="mt-2.5 font-serif text-[21px] font-bold leading-tight text-charcoal">
                    View Full
                    <br />
                    Menu
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-saffron/65 text-saffron transition-colors group-hover:bg-saffron group-hover:text-white"
                  >
                    <ArrowRight className="h-4 w-4" />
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
