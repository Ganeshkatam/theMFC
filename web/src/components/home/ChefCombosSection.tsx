"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  ShoppingCart,
  UtensilsCrossed,
} from "lucide-react";
import type { MenuCategory, MenuItem } from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { filterV1RestaurantMenu } from "@/lib/v1Scope";
import {
  resolveCatalogueImageUrl,
  resolveShowcasePricing,
  selectChefShowcase,
} from "@/lib/chefShowcaseCore";
import { useCart } from "@/components/CartContext";
import { usePatchedMenuItems } from "@/components/CataloguePatchContext";
import { ProductDetailModal } from "@/components/ProductDetailModal";

interface ChefCombosSectionProps {
  items: MenuItem[];
  categories?: MenuCategory[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function NeutralImageFallback({ dark = false }: { dark?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`flex h-full w-full items-center justify-center ${
        dark ? "bg-charcoal text-white/40" : "bg-[#F4EAE0] text-grey/60"
      }`}
    >
      <UtensilsCrossed className="h-8 w-8" strokeWidth={1.6} />
    </div>
  );
}

function formatPrimaryPrice(item: MenuItem, sellingPrice: number | null): string {
  if (sellingPrice !== null) return `₹${sellingPrice}`;
  return formatMenuItemRate(item);
}

function QuantityControl({
  item,
  qty,
  onDecrease,
  onIncrease,
  variant,
}: {
  item: MenuItem;
  qty: number;
  onDecrease: () => void;
  onIncrease: () => void;
  variant: "featured" | "combo";
}) {
  const wrapperClass =
    variant === "featured"
      ? "inline-flex shrink-0 items-center gap-2 rounded-xl bg-saffron px-2.5 py-2 text-sm font-bold text-white shadow-sm"
      : "inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-saffron bg-[#FFF6EC] px-2 py-1.5 text-xs font-bold text-saffron";
  const btnHover =
    variant === "featured"
      ? "hover:bg-saffron-deep"
      : "hover:bg-saffron hover:text-white";

  return (
    <div className={wrapperClass}>
      <button
        type="button"
        aria-label={`Decrease quantity of ${item.name}`}
        onClick={(e) => {
          e.stopPropagation();
          onDecrease();
        }}
        className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${btnHover}`}
      >
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span className="min-w-[16px] text-center tabular-nums">{qty}</span>
      <button
        type="button"
        aria-label={`Increase quantity of ${item.name}`}
        onClick={(e) => {
          e.stopPropagation();
          onIncrease();
        }}
        className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${btnHover}`}
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

function FeaturedRecommendationCard({
  item,
  qty,
  onOpen,
  onAdd,
  onUpdateQty,
}: {
  item: MenuItem;
  qty: number;
  onOpen: () => void;
  onAdd: () => void;
  onUpdateQty: (nextQty: number) => void;
}) {
  const imageUrl = resolveCatalogueImageUrl(item);
  const pricing = resolveShowcasePricing(item);
  const priceText = formatPrimaryPrice(item, pricing.sellingPrice);

  return (
    <article className="group relative flex min-h-[310px] w-full flex-col justify-between overflow-hidden rounded-3xl bg-charcoal text-white shadow-[0_14px_34px_rgba(24,24,27,0.18)] sm:aspect-[16/11] sm:min-h-[340px] lg:aspect-[4/3] lg:min-h-[420px]">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`View details for ${item.name}`}
        className="absolute inset-0 block h-full w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-saffron"
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <NeutralImageFallback dark />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(24,24,27,0.18)_0%,rgba(24,24,27,0.34)_42%,rgba(24,24,27,0.88)_100%)]"
        />
      </button>

      {/* Top Chef's Pick badge */}
      <div className="pointer-events-none relative z-10 flex items-center justify-between gap-2 p-5 sm:p-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron px-3.5 py-1.5 text-xs font-bold text-white shadow-sm">
          <ChefHat className="h-4 w-4" aria-hidden="true" />
          Chef&apos;s Pick
        </span>
        {pricing.hasValidOffer && pricing.offerLabel && (
          <span className="inline-flex items-center rounded-full bg-turmeric px-3 py-1 text-xs font-bold text-charcoal shadow-sm">
            {pricing.offerLabel}
          </span>
        )}
      </div>

      {/* Bottom info & action */}
      <div className="pointer-events-none relative z-10 flex flex-col gap-3 p-4 sm:gap-4 sm:p-7">
        <button
          type="button"
          onClick={onOpen}
          className="pointer-events-auto block max-w-md cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
        >
          <h3 className="font-serif text-[28px] font-bold leading-tight text-white sm:text-[34px]">
            {item.name}
          </h3>
          {(item.description || item.note) && (
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-white/85 sm:text-[15px]">
              {item.description || item.note}
            </p>
          )}
        </button>

        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums">
            {pricing.isStartingPrice && (
              <span className="text-xs font-semibold text-white/75">From</span>
            )}
            <span className="text-[26px] font-extrabold leading-none text-saffron sm:text-[30px]">
              {priceText}
            </span>
            {pricing.mrp !== null && (
              <span className="text-base font-semibold text-white/65 line-through">
                ₹{pricing.mrp}
              </span>
            )}
          </div>

          {!item.available ? (
            <span className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white/80">
              Unavailable
            </span>
          ) : qty > 0 ? (
            <QuantityControl
              item={item}
              qty={qty}
              variant="featured"
              onDecrease={() => onUpdateQty(qty - 1)}
              onIncrease={() => onUpdateQty(qty + 1)}
            />
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAdd();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-saffron px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              <span>Add to Cart</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function ComboProductCard({
  item,
  qty,
  onOpen,
  onAdd,
  onUpdateQty,
}: {
  item: MenuItem;
  qty: number;
  onOpen: () => void;
  onAdd: () => void;
  onUpdateQty: (nextQty: number) => void;
}) {
  const imageUrl = resolveCatalogueImageUrl(item);
  const pricing = resolveShowcasePricing(item);
  const priceText = formatPrimaryPrice(item, pricing.sellingPrice);

  return (
    <article className="group flex h-full w-[82%] max-w-[320px] shrink-0 snap-start flex-col gap-3 rounded-2xl border border-[#F0DCC9] bg-[#FFFDFB] p-3 shadow-[0_8px_22px_rgba(24,24,27,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-saffron/45 hover:shadow-[0_14px_30px_rgba(24,24,27,0.09)] lg:h-auto lg:w-auto lg:max-w-none lg:flex-row lg:items-stretch lg:gap-4">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`View details for ${item.name}`}
        className="relative aspect-[16/10] w-full shrink-0 cursor-pointer overflow-hidden rounded-xl bg-[#F4EAE0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron lg:aspect-[4/3] lg:w-[172px] xl:w-[188px]"
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <NeutralImageFallback />
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <button
              type="button"
              onClick={onOpen}
              className="block min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <h3 className="line-clamp-2 font-serif text-[20px] font-bold leading-snug text-charcoal transition-colors group-hover:text-saffron sm:text-[22px]">
                {item.name}
              </h3>
            </button>
            {pricing.hasValidOffer && pricing.offerLabel && (
              <span className="shrink-0 rounded-full bg-turmeric/25 px-2.5 py-0.5 text-[11px] font-bold text-charcoal">
                {pricing.offerLabel}
              </span>
            )}
          </div>
          {(item.description || item.note) && (
            <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-grey">
              {item.description || item.note}
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
            {pricing.isStartingPrice && (
              <span className="text-xs font-semibold text-grey">From</span>
            )}
            <span className="text-[22px] font-extrabold leading-none text-saffron">
              {priceText}
            </span>
            {pricing.mrp !== null && (
              <span className="text-sm font-semibold text-grey/75 line-through">
                ₹{pricing.mrp}
              </span>
            )}
          </div>

          {!item.available ? (
            <span className="rounded-xl bg-parchment px-3.5 py-2 text-xs font-semibold text-grey">
              Unavailable
            </span>
          ) : qty > 0 ? (
            <QuantityControl
              item={item}
              qty={qty}
              variant="combo"
              onDecrease={() => onUpdateQty(qty - 1)}
              onIncrease={() => onUpdateQty(qty + 1)}
            />
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAdd();
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-saffron bg-white px-4 py-2 text-xs font-bold text-saffron transition-colors hover:bg-saffron hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:text-sm"
            >
              <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function SectionSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading chef recommendations and combos"
      className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12"
    >
      <div className="h-[360px] animate-pulse rounded-3xl bg-[#F0E2D3] lg:col-span-6" />
      <div className="flex flex-col gap-4 lg:col-span-6">
        <div className="h-[172px] animate-pulse rounded-2xl bg-[#F0E2D3]" />
        <div className="h-[172px] animate-pulse rounded-2xl bg-[#F0E2D3]" />
      </div>
    </div>
  );
}

export function ChefCombosSection({
  items: rawItems,
  categories = [],
  loading = false,
  error = null,
  onRetry,
}: ChefCombosSectionProps) {
  const items = usePatchedMenuItems(rawItems);
  const { entries, addItem, updateQty, cartError } = useCart();
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const comboTrackRef = useRef<HTMLDivElement>(null);
  const [comboSlide, setComboSlide] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const { featured, combos } = useMemo(
    () => selectChefShowcase(filterV1RestaurantMenu(items)),
    [items]
  );

  const syncComboScroll = useCallback(() => {
    const el = comboTrackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft < maxScroll - 4);
    const firstCard = el.querySelector("article");
    if (firstCard) {
      const cardStep = firstCard.getBoundingClientRect().width + 14;
      setComboSlide(Math.min(Math.max(0, combos.length - 1), Math.round(el.scrollLeft / cardStep)));
    }
  }, [combos.length]);

  useEffect(() => {
    syncComboScroll();
    const el = comboTrackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(syncComboScroll);
    ro.observe(el);
    return () => ro.disconnect();
  }, [combos.length, syncComboScroll]);

  const scrollCombos = (dir: -1 | 1) => {
    const el = comboTrackRef.current;
    if (!el) return;
    const firstCard = el.querySelector("article");
    const step = firstCard ? firstCard.getBoundingClientRect().width + 14 : el.clientWidth * 0.85;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * step, behavior: reduce ? "auto" : "smooth" });
  };

  const handleComboKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollCombos(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollCombos(-1);
    }
  };

  const getQty = (id: string) =>
    entries.find((e) => e.item.id === id && (e.packMultiplier ?? 1) === 1)?.quantity ?? 0;

  if (!loading && !error && !featured && combos.length === 0) {
    return null;
  }

  const hasFeatured = Boolean(featured);
  const hasCombos = combos.length > 0;

  return (
    <section
      id="combos"
      aria-label="Chef's Recommendations and Combos"
      className="relative overflow-x-clip bg-[radial-gradient(circle_at_50%_0%,#FFFDF9_0%,#FFF6EC_65%,#FDECD8_100%)] py-14 sm:py-16 lg:py-20"
    >
      <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Centered Header */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center justify-center gap-3">
            <span className="h-[1.5px] w-10 bg-saffron/60 sm:w-14" aria-hidden="true" />
            <ChefHat className="h-7 w-7 text-saffron sm:h-8 sm:w-8" strokeWidth={1.7} aria-hidden="true" />
            <span className="h-[1.5px] w-10 bg-saffron/60 sm:w-14" aria-hidden="true" />
          </div>

          <h2 className="mt-2 font-serif text-[34px] font-bold leading-tight tracking-tight text-charcoal sm:text-[42px] lg:text-[46px]">
            Chef&apos;s Recommendations{" "}
            <span className="text-saffron">&amp; Combos</span>
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-grey sm:text-[16px]">
            Handpicked favourites by our chefs, and value combos for a complete meal.
          </p>
        </div>

        {/* Cart mutation error surface */}
        {cartError && (
          <div
            role="alert"
            className="mx-auto mt-5 flex max-w-xl items-center gap-2 rounded-xl border border-error/30 bg-red-50 px-4 py-2.5 text-xs font-medium text-error"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{cartError}</span>
          </div>
        )}

        {/* Loading / Error / Content */}
        {loading ? (
          <SectionSkeleton />
        ) : error ? (
          <div
            role="alert"
            className="mx-auto mt-8 flex max-w-xl flex-col items-center rounded-2xl border border-border-warm bg-white px-6 py-8 text-center"
          >
            <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-charcoal">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-saffron px-5 py-2 text-xs font-bold text-white transition hover:bg-saffron-deep"
              >
                Try Again
              </button>
            )}
          </div>
        ) : (
          <div
            className={`mt-8 grid grid-cols-1 gap-5 sm:mt-10 ${
              hasFeatured && hasCombos
                ? "lg:grid-cols-12 lg:items-start"
                : hasFeatured
                  ? "mx-auto max-w-3xl"
                  : combos.length === 1
                    ? "mx-auto max-w-2xl"
                    : "md:grid-cols-2"
            }`}
          >
            {featured && (
              <div className={hasFeatured && hasCombos ? "lg:sticky lg:top-24 lg:col-span-6" : ""}>
                <FeaturedRecommendationCard
                  item={featured}
                  qty={getQty(featured.id)}
                  onOpen={() => setSelectedItem(featured)}
                  onAdd={() => addItem(featured)}
                  onUpdateQty={(nextQty) => updateQty(featured.id, nextQty)}
                />
              </div>
            )}

            {hasCombos && (
              <div
                className={
                  hasFeatured
                    ? "lg:col-span-6"
                    : "contents"
                }
              >
                {hasFeatured && combos.length > 1 && (
                  <div className="mb-3 flex items-center justify-between lg:hidden">
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-grey">
                      Meal Combos ({combos.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canPrev}
                        onClick={() => scrollCombos(-1)}
                        aria-label="Previous combo"
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E6CEB4] bg-white text-charcoal transition hover:border-saffron hover:text-saffron disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={!canNext}
                        onClick={() => scrollCombos(1)}
                        aria-label="Next combo"
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E6CEB4] bg-white text-charcoal transition hover:border-saffron hover:text-saffron disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}

                <div
                  ref={comboTrackRef}
                  tabIndex={hasFeatured && combos.length > 1 ? 0 : undefined}
                  role={hasFeatured && combos.length > 1 ? "region" : undefined}
                  aria-roledescription={hasFeatured && combos.length > 1 ? "carousel" : undefined}
                  aria-label={hasFeatured && combos.length > 1 ? "Meal combos" : undefined}
                  onScroll={syncComboScroll}
                  onKeyDown={handleComboKeyDown}
                  className={
                    hasFeatured
                      ? "no-scrollbar flex snap-x snap-mandatory gap-3.5 overflow-x-auto overscroll-x-contain pb-2 touch-pan-x focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron lg:flex-col lg:gap-4 lg:overflow-visible lg:pb-0"
                      : "contents"
                  }
                >
                  {combos.map((item) => (
                    <ComboProductCard
                      key={item.id}
                      item={item}
                      qty={getQty(item.id)}
                      onOpen={() => setSelectedItem(item)}
                      onAdd={() => addItem(item)}
                      onUpdateQty={(nextQty) => updateQty(item.id, nextQty)}
                    />
                  ))}
                </div>
                {hasFeatured && combos.length > 1 && (
                  <p className="sr-only" role="status" aria-live="polite">
                    Showing combo {comboSlide + 1} of {combos.length}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Centered View Full Menu CTA */}
        <div className="mt-9 flex justify-center sm:mt-10">
          <Link
            href="/menu"
            className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-saffron px-8 py-3 text-[15px] font-bold text-white shadow-[0_10px_24px_rgba(234,88,12,0.26)] transition hover:-translate-y-0.5 hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            <span>View Full Menu</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <ProductDetailModal
        item={selectedItem}
        category={
          selectedItem
            ? categories.find((c) => c.id === selectedItem.category)
            : undefined
        }
        onClose={() => setSelectedItem(null)}
      />
    </section>
  );
}
