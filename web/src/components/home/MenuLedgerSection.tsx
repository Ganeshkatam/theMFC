"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Heart, Minus, Pause, Play, Plus } from "lucide-react";
import type { MenuCategory, MenuItem } from "@/lib/types";
import { filterV1RestaurantCategories, filterV1RestaurantMenu } from "@/lib/v1Scope";
import { useCart } from "@/components/CartContext";
import { usePatchedMenuItems } from "@/components/CataloguePatchContext";
import { ProductDetailModal } from "@/components/ProductDetailModal";
import { formatMenuItemRate } from "@/lib/format";
import { getMenuItemImage } from "@/lib/images";

interface MenuLedgerSectionProps {
  categories: MenuCategory[];
  items: MenuItem[];
}

const FAV_STORAGE_KEY = "mfc_favorites_v1";
const FAV_EVENT = "mfc-favorites-sync";
const EMPTY_FAVS = "[]";
const AUTO_SCROLL_INTERVAL_MS = 4500;

function subscribeFavs(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(FAV_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(FAV_EVENT, callback);
  };
}

function getFavSnapshot(): string {
  try {
    return localStorage.getItem(FAV_STORAGE_KEY) ?? EMPTY_FAVS;
  } catch {
    return EMPTY_FAVS;
  }
}

function getServerFavSnapshot(): string {
  return EMPTY_FAVS;
}

interface ResolvedCardPricing {
  primaryText: string;
  isStartingPrice: boolean;
  mrp: number | null;
  offerLabel: string | null;
}

function resolveCardPricing(item: MenuItem): ResolvedCardPricing {
  // Server-verified promotion takes precedence when backend confirms a valid activeOffer
  if (item.activeOffer && item.activeOffer.discountInr > 0) {
    return {
      primaryText: `₹${item.activeOffer.sellingPrice}`,
      isStartingPrice: false,
      mrp: item.activeOffer.originalPrice,
      offerLabel: item.activeOffer.offerLabel,
    };
  }

  const variantRates = (item.variants ?? [])
    .filter((v) => v.available !== false)
    .map((v) => v.effectiveRate ?? v.overrideRate ?? null)
    .filter((r): r is number => typeof r === "number" && Number.isFinite(r) && r > 0);

  let sellingPrice: number | null = item.rate;
  let isStartingPrice = false;

  if (variantRates.length > 0) {
    const minVariant = Math.min(...variantRates);
    const maxVariant = Math.max(...variantRates);
    sellingPrice = minVariant;
    isStartingPrice = minVariant !== maxVariant;
  }

  // Strictly no unverified MRP or fake promotional badges
  const primaryText =
    sellingPrice !== null
      ? `₹${sellingPrice}`
      : formatMenuItemRate(item);

  return {
    primaryText,
    isStartingPrice,
    mrp: null,
    offerLabel: null,
  };
}

export function MenuLedgerSection({ categories, items: rawItems }: MenuLedgerSectionProps) {
  const items = usePatchedMenuItems(rawItems);
  const { entries, addItem, updateQty } = useCart();
  const trackRef = useRef<HTMLDivElement>(null);
  const [activePage, setActivePage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const activePageRef = useRef(0);
  const totalPagesRef = useRef(1);

  const rawFavs = useSyncExternalStore(
    subscribeFavs,
    getFavSnapshot,
    getServerFavSnapshot
  );

  const favIds = useMemo(() => {
    try {
      const parsed = JSON.parse(rawFavs);
      return new Set<string>(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
    } catch {
      return new Set<string>();
    }
  }, [rawFavs]);

  const toggleFav = useCallback(
    (id: string) => {
      try {
        const next = new Set(favIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify([...next]));
        window.dispatchEvent(new Event(FAV_EVENT));
      } catch {
        // Ignore storage quota errors
      }
    },
    [favIds]
  );

  const safeCategories = useMemo(
    () => filterV1RestaurantCategories(categories),
    [categories]
  );

  const categoryLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of safeCategories) {
      map.set(cat.id, cat.label);
    }
    return map;
  }, [safeCategories]);

  // Strict zero-hardcoding + restaurant-only V1 scope + hide unavailable dishes
  const showcaseItems = useMemo(() => {
    const eligible = filterV1RestaurantMenu(items).filter(
      (item) => item.available === true && item.visible !== false
    );

    const sorted = [...eligible].sort((a, b) => {
      const aScore =
        (a.featured ? 4 : 0) +
        (a.rate !== null || (a.variants && a.variants.length > 0) ? 2 : 0) +
        (a.description || a.note ? 1 : 0);
      const bScore =
        (b.featured ? 4 : 0) +
        (b.rate !== null || (b.variants && b.variants.length > 0) ? 2 : 0) +
        (b.description || b.note ? 1 : 0);
      return bScore - aScore;
    });

    // Prioritize diverse photography in the first row(s), then fill up to 15 items (3 pages x 5)
    const picked: MenuItem[] = [];
    const pickedIds = new Set<string>();
    const seenImages = new Set<string>();

    for (const item of sorted) {
      const img = getMenuItemImage(item);
      if (seenImages.has(img)) continue;
      seenImages.add(img);
      picked.push(item);
      pickedIds.add(item.id);
      if (picked.length >= 15) break;
    }

    if (picked.length < 15) {
      for (const item of sorted) {
        if (pickedIds.has(item.id)) continue;
        picked.push(item);
        pickedIds.add(item.id);
        if (picked.length >= 15) break;
      }
    }

    return picked;
  }, [items]);

  const syncScrollMetrics = useCallback(() => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;

    const styles = getComputedStyle(el);
    const gap = parseFloat(styles.columnGap || styles.gap || "20") || 20;
    const step = el.clientWidth + gap;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const pages =
      maxScroll <= 4
        ? 1
        : Math.max(2, Math.ceil((maxScroll - 8) / step) + 1);
    const current =
      maxScroll <= 4
        ? 0
        : Math.min(pages - 1, Math.round(el.scrollLeft / step));

    activePageRef.current = current;
    totalPagesRef.current = pages;
    setTotalPages(pages);
    setActivePage(current);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    syncScrollMetrics();
    const el = trackRef.current;
    if (!el) return;

    const onResize = () => syncScrollMetrics();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [showcaseItems.length, syncScrollMetrics]);

  const scrollToPage = useCallback((pageIndex: number) => {
    const el = trackRef.current;
    if (!el) return;
    const pages = totalPagesRef.current;
    const styles = getComputedStyle(el);
    const gap = parseFloat(styles.columnGap || styles.gap || "20") || 20;
    const step = el.clientWidth + gap;
    const clamped = Math.max(0, Math.min(pages - 1, pageIndex));
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const targetLeft = clamped >= pages - 1 ? maxScroll : clamped * step;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({
      left: targetLeft,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, []);

  // Auto-advance carousel gently; pauses on hover, focus, modal open, hidden tab, or reduced motion.
  useEffect(() => {
    if (totalPages <= 1 || isPaused || isHovered || isFocused || selectedItem) {
      return;
    }
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    let intervalId: number | null = null;
    const stop = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };
    const start = () => {
      stop();
      if (document.hidden || motionQuery.matches) return;
      intervalId = window.setInterval(() => {
        if (document.hidden) return;
        const next = (activePageRef.current + 1) % Math.max(1, totalPagesRef.current);
        scrollToPage(next);
      }, AUTO_SCROLL_INTERVAL_MS);
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    const onMotionChange = () => {
      if (motionQuery.matches) stop();
      else start();
    };

    start();
    document.addEventListener("visibilitychange", onVisibility);
    motionQuery.addEventListener("change", onMotionChange);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, [totalPages, isPaused, isHovered, isFocused, selectedItem, scrollToPage]);

  const handleTrackKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollToPage(activePage + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollToPage(activePage - 1);
    }
  };

  const getItemQuantity = (id: string) => {
    return entries.find((entry) => entry.item.id === id)?.quantity ?? 0;
  };

  return (
    <section
      id="menu"
      aria-label="Popular this week at MFC"
      className="relative overflow-hidden bg-[#FFF8F1] py-14 sm:py-16 lg:py-20"
    >
      {/* Subtle Top-Left Organic Orange Accent */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 260"
        className="pointer-events-none absolute -left-2 top-0 h-[210px] w-[72px] text-[#D9480F] sm:h-[260px] sm:w-[96px]"
        fill="currentColor"
      >
        <path d="M0 0 H74 C52 72 48 128 32 190 C22 226 10 246 0 260 Z" />
      </svg>

      {/* Subtle Top-Right Botanical Line Art */}
      <svg
        aria-hidden="true"
        viewBox="0 0 180 140"
        className="pointer-events-none absolute -right-4 top-0 hidden h-[132px] w-[176px] text-[#D9480F]/55 sm:block"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M172 8 C132 32 92 64 56 104" />
        <path d="M148 24 C122 10 92 14 78 32 C104 42 132 38 148 24 Z" />
        <path d="M126 42 C102 58 88 80 86 102 C110 92 126 68 126 42 Z" />
        <path d="M158 52 C148 76 144 98 148 120 C166 104 170 78 158 52 Z" />
        <path d="M104 62 C78 52 52 58 34 74 C58 84 84 78 104 62 Z" />
      </svg>

      {/* Subtle Bottom-Right Soft Peach Curve */}
      <svg
        aria-hidden="true"
        viewBox="0 0 360 120"
        className="pointer-events-none absolute bottom-0 right-0 h-[96px] w-[280px] text-[#FBE7D6] sm:h-[120px] sm:w-[380px]"
        fill="currentColor"
      >
        <path d="M0 120 C68 62 150 74 228 34 C282 6 328 2 360 0 V120 Z" />
      </svg>

      <div className="relative z-10 mx-auto w-full px-5 sm:px-8 lg:px-12 xl:px-16">
        {/* Header */}
        <div className="max-w-2xl">
          <div className="flex items-center gap-3">
            <span className="h-[1.5px] w-10 bg-[#D9480F]/65" aria-hidden="true" />
            <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#D9480F] sm:text-xs">
              MFC Favourites
            </span>
            <span className="h-[1.5px] w-10 bg-[#D9480F]/65" aria-hidden="true" />
          </div>

          <h2 className="mt-2.5 font-serif text-[38px] font-bold italic leading-[1.08] tracking-[-0.02em] text-[#2D160B] sm:text-[50px] lg:text-[56px]">
            Popular{" "}
            <span className="relative inline-block text-[#D9480F]">
              This Week
              <span
                aria-hidden="true"
                className="absolute -bottom-1 left-0 right-0 h-[3px] rounded-full bg-[#D9480F]/85"
              />
            </span>
          </h2>

          <p className="mt-3.5 text-[15px] leading-relaxed text-[#4B3A32] sm:text-[17px]">
            A handpicked selection of what our customers are loving this week at MFC.
          </p>
        </div>

        {/* Carousel Region */}
        <div
          className="relative mt-8 sm:mt-10"
          role="region"
          aria-roledescription="carousel"
          aria-label="Popular dishes carousel"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onFocusCapture={() => setIsFocused(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsFocused(false);
            }
          }}
        >
          {/* Left Floating Chevron — hidden until user scrolls right */}
          {canScrollLeft && (
            <button
              type="button"
              aria-label="Previous popular dishes"
              onClick={() => scrollToPage(activePage - 1)}
              className="absolute -left-2 top-[44%] z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#F0D6C0] bg-white text-[#D9480F] shadow-[0_8px_22px_rgba(45,22,11,0.14)] transition hover:scale-105 hover:border-[#D9480F] hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] sm:flex lg:-left-5"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          {/* Right Floating Chevron */}
          {canScrollRight && (
            <button
              type="button"
              aria-label="Next popular dishes"
              onClick={() => scrollToPage(activePage + 1)}
              className="absolute -right-2 top-[44%] z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#F0D6C0] bg-white text-[#D9480F] shadow-[0_8px_22px_rgba(45,22,11,0.14)] transition hover:scale-105 hover:border-[#D9480F] hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] sm:flex lg:-right-5"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          {showcaseItems.length === 0 ? (
            <div className="w-full rounded-3xl border border-dashed border-[#E6D5C5] bg-white/85 px-6 py-12 text-center">
              <p className="text-base font-bold text-[#2D160B]">
                Popular dishes are being updated
              </p>
              <p className="mt-1 text-sm text-[#5C4940]">
                Explore our full menu for live dish availability and pricing.
              </p>
            </div>
          ) : (
            <div
              ref={trackRef}
              tabIndex={0}
              onScroll={syncScrollMetrics}
              onKeyDown={handleTrackKeyDown}
              aria-label="Scrollable popular dishes"
              className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain scroll-smooth px-1 py-3 touch-pan-x focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9480F] sm:gap-5"
            >
              {showcaseItems.map((item) => {
                const thumb = getMenuItemImage(item);
                const qty = getItemQuantity(item.id);
                const isVeg = item.dietary === "veg";
                const isFav = favIds.has(item.id);
                const pricing = resolveCardPricing(item);
                const subtitle =
                  item.description?.trim() ||
                  item.note?.trim() ||
                  categoryLabels.get(item.category) ||
                  item.category;

                return (
                  <article
                    key={item.id}
                    className="group flex w-[82%] shrink-0 snap-start flex-col overflow-hidden rounded-3xl border border-[#F3E5D8] bg-white shadow-[0_12px_28px_rgba(45,22,11,0.08)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D9480F]/40 hover:shadow-[0_18px_38px_rgba(45,22,11,0.12)] sm:w-[calc((100%-20px)/2)] lg:w-[calc((100%-40px)/3)] xl:w-[calc((100%-80px)/5)]"
                  >
                    {/* Dish Photo with Dietary Badge & Heart */}
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-3xl bg-[#F6ECE2]">
                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        aria-label={`View details for ${item.name}`}
                        className="block h-full w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D9480F]"
                      >
                        <img
                          src={thumb}
                          alt={item.name}
                          loading="lazy"
                          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                        />
                      </button>

                      {/* Veg / Non-Veg Indicator */}
                      <span
                        title={isVeg ? "Vegetarian" : "Non-Vegetarian"}
                        aria-label={isVeg ? "Vegetarian" : "Non-Vegetarian"}
                        className={`pointer-events-none absolute left-3.5 top-3.5 inline-flex h-6 w-6 items-center justify-center rounded-[5px] border-2 bg-white shadow-xs ${
                          isVeg ? "border-[#15803D]" : "border-[#C81E1E]"
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            isVeg ? "bg-[#15803D]" : "bg-[#C81E1E]"
                          }`}
                        />
                      </span>

                      {/* Favourite Toggle (Local Saved List) */}
                      <button
                        type="button"
                        aria-pressed={isFav}
                        aria-label={
                          isFav
                            ? `Remove ${item.name} from favourites`
                            : `Save ${item.name} to favourites`
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFav(item.id);
                        }}
                        className="absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/28 text-white backdrop-blur-xs transition hover:bg-black/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        <Heart
                          className={`h-4.5 w-4.5 transition-transform ${
                            isFav
                              ? "scale-110 fill-[#FF5A1F] text-[#FF5A1F]"
                              : "text-white"
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    {/* Card Content */}
                    <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                      <div>
                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          className="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F]"
                        >
                          <h3 className="line-clamp-1 text-[16px] font-extrabold leading-snug text-[#2D160B] transition-colors group-hover:text-[#D9480F] sm:text-[17px]">
                            {item.name}
                          </h3>
                          <p className="mt-0.5 line-clamp-1 text-[13px] font-medium text-[#6B5A50]">
                            {subtitle}
                          </p>
                        </button>

                        {/* Price Row */}
                        <div className="mt-2.5 flex flex-wrap items-baseline gap-2 tabular-nums">
                          {pricing.isStartingPrice && (
                            <span className="text-xs font-semibold text-[#6B5A50]">
                              From
                            </span>
                          )}
                          <span className="text-[19px] font-extrabold leading-none text-[#2D160B]">
                            {pricing.primaryText}
                          </span>
                          {pricing.mrp !== null && (
                            <span className="text-[13px] font-semibold text-[#8A786D] line-through">
                              ₹{pricing.mrp}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Bottom Offer Pill + Add Button */}
                      <div className="mt-3.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          {pricing.offerLabel && (
                            <span className="inline-flex items-center truncate rounded-full bg-[#FDE047] px-2.5 py-1 text-[11px] font-bold text-[#3D2206]">
                              {pricing.offerLabel}
                            </span>
                          )}
                        </div>

                        {qty > 0 ? (
                          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#D9480F] bg-[#FFF5EC] px-2 py-1 text-xs font-bold text-[#D9480F]">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.name}`}
                              onClick={() => updateQty(item.id, qty - 1)}
                              className="flex h-5 w-5 items-center justify-center rounded-full transition-colors hover:bg-[#D9480F] hover:text-white"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="min-w-[14px] text-center tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.name}`}
                              onClick={() => updateQty(item.id, qty + 1)}
                              className="flex h-5 w-5 items-center justify-center rounded-full transition-colors hover:bg-[#D9480F] hover:text-white"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addItem(item)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D9480F] px-3.5 py-1.5 text-[12.5px] font-bold text-white shadow-xs transition-colors hover:bg-[#BF3C08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F]"
                          >
                            <Plus className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination Dots + Auto-Scroll Toggle */}
          {totalPages > 1 && (
            <div className="mt-5 flex items-center justify-center gap-3">
              <div className="flex items-center gap-2.5">
                {Array.from({ length: totalPages }).map((_, idx) => {
                  const isCurrent = idx === activePage;
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Go to slide ${idx + 1}`}
                      aria-current={isCurrent ? "true" : undefined}
                      onClick={() => scrollToPage(idx)}
                      className={`h-2.5 rounded-full transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] ${
                        isCurrent
                          ? "w-7 bg-[#D9480F]"
                          : "w-3.5 bg-[#F4CEB2] hover:bg-[#D9480F]/60"
                      }`}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                aria-pressed={isPaused}
                aria-label={isPaused ? "Resume auto-scroll" : "Pause auto-scroll"}
                title={isPaused ? "Resume auto-scroll" : "Pause auto-scroll"}
                onClick={() => setIsPaused((p) => !p)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#F0D6C0] bg-white text-[#D9480F] transition hover:border-[#D9480F] hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F]"
              >
                {isPaused ? (
                  <Play className="h-3.5 w-3.5 translate-x-[0.5px]" aria-hidden="true" />
                ) : (
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Centered Bottom CTA */}
        <div className="mt-8 flex justify-center sm:mt-9">
          <Link
            href="/menu"
            className="inline-flex items-center gap-2.5 rounded-full bg-[#D9480F] px-9 py-4 text-[16px] font-bold text-white shadow-[0_10px_24px_rgba(217,72,15,0.28)] transition hover:-translate-y-0.5 hover:bg-[#BF3C08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F]"
          >
            <span>Explore Full Menu</span>
            <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <ProductDetailModal
        item={selectedItem}
        category={
          selectedItem
            ? safeCategories.find((c) => c.id === selectedItem.category)
            : undefined
        }
        onClose={() => setSelectedItem(null)}
      />
    </section>
  );
}
