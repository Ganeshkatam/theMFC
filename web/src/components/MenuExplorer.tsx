"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUpDown,
  Beef,
  Check,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Coffee,
  CupSoda,
  Drumstick,
  Flame,
  GlassWater,
  LayoutGrid,
  Leaf,
  Minus,
  Plus,
  Sandwich,
  Search,
  Soup,
  Sparkles,
  Star,
  Tag,
  TicketPercent,
  Utensils,
  UtensilsCrossed,
  Wheat,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import type {
  FloorType,
  MenuCategory,
  MenuCategoryId,
  MenuItem,
  PublicOffer,
} from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { getMenuItemImage } from "@/lib/images";
import { toFrontendMediaUrl } from "@/lib/mediaUrl";
import {
  buildCouponHintsByItem,
  formatShortNoteTag,
  resolveCardPrimaryBadge,
  resolveCardSecondaryBadge,
  type CardPrimaryBadge,
  type CouponHint,
} from "@/lib/menuBadges";
import {
  DEFAULT_MENU_QUERY,
  MENU_AVAILABILITY_OPTIONS,
  MENU_DIET_OPTIONS,
  MENU_SORT_OPTIONS,
  buildMenuHref,
  hasActiveMenuFilters,
  parseMenuQuery,
  updateMenuQuery,
  type MenuAvailabilityFilter,
  type MenuDietFilter,
  type MenuQueryState,
  type MenuSortMode,
} from "@/lib/menuQuery";
import {
  filterV1RestaurantCategories,
  filterV1RestaurantMenu,
  isV1RestaurantCategory,
} from "@/lib/v1Scope";
import { useCart } from "./CartContext";
import { usePatchedMenuItems } from "./CataloguePatchContext";
import { MenuBagBar } from "./MenuBagBar";
import { MenuOffersStrip } from "./MenuOffersStrip";
import { ProductDetailModal } from "./ProductDetailModal";

export interface MenuPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

function getItemVariants(item: MenuItem) {
  return Array.isArray(item.variants) ? item.variants : [];
}

function getVariantPrice(
  item: MenuItem,
  variant: {
    multiplier: number;
    overrideRate?: number | null;
    effectiveRate?: number | null;
  }
): number | null {
  if (variant.effectiveRate !== undefined && variant.effectiveRate !== null) {
    return variant.effectiveRate;
  }
  if (variant.overrideRate !== undefined && variant.overrideRate !== null) {
    return variant.overrideRate;
  }
  return item.rate !== null ? Math.round(item.rate * variant.multiplier) : null;
}

const CATEGORY_ICONS: Record<
  string,
  React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  biryani: ChefHat,
  curries: Soup,
  "roti-naans": Wheat,
  kababs: Flame,
  starters: UtensilsCrossed,
  "fried-chicken": Drumstick,
  noodles: Utensils,
  "fried-rice": Beef,
  burgers: Sandwich,
  mocktails: GlassWater,
  milkshakes: CupSoda,
  beverages: Coffee,
};

function getDefaultVariantIdx(variants: ReturnType<typeof getItemVariants>): number {
  if (variants.length === 0) return 0;
  const baseAvail = variants.findIndex((v) => v.multiplier === 1 && v.available !== false);
  if (baseAvail >= 0) return baseAvail;
  const anyAvail = variants.findIndex((v) => v.available !== false);
  if (anyAvail >= 0) return anyAvail;
  return Math.max(0, variants.findIndex((v) => v.multiplier === 1));
}

function getCartLineKey(productId: string, packMultiplier?: number): string {
  return `${productId}::${packMultiplier ?? 1}`;
}

function CardBadgePill({
  badge,
  className = "",
}: {
  badge: CardPrimaryBadge;
  className?: string;
}) {
  if (badge.kind === "offer") {
    return (
      <span
        className={`inline-flex max-w-full items-center gap-1 truncate rounded-full bg-[#C2410C] px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs ${className}`}
      >
        <Tag className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{badge.label}</span>
      </span>
    );
  }
  if (badge.kind === "combo") {
    return (
      <span
        className={`inline-flex max-w-full items-center gap-1 truncate rounded-full bg-[#18181B]/92 px-2 py-0.5 text-[10px] font-bold text-[#FCD34D] shadow-2xs ${className}`}
      >
        <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{badge.label}</span>
      </span>
    );
  }
  if (badge.kind === "special") {
    return (
      <span
        className={`inline-flex max-w-full items-center gap-1 truncate rounded-full bg-[#B45309] px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs ${className}`}
      >
        <ChefHat className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{badge.label}</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-[#FEF3C7]/95 px-2 py-0.5 text-[10px] font-bold text-[#92400E] shadow-2xs ${className}`}
    >
      <Star className="h-2.5 w-2.5 shrink-0 fill-[#EA580C] text-[#EA580C]" aria-hidden="true" />
      <span>{badge.label}</span>
    </span>
  );
}

function MenuDishCard({
  item,
  isAdded,
  selectedVariantIdx,
  cartQtyMap,
  couponHint,
  onSelectVariant,
  onOpenDetail,
  onAdd,
  onUpdateQty,
  eager = false,
}: {
  item: MenuItem;
  isAdded: boolean;
  selectedVariantIdx: number | undefined;
  cartQtyMap: Map<string, number>;
  couponHint?: CouponHint;
  onSelectVariant: (idx: number) => void;
  onOpenDetail: () => void;
  onAdd: () => void;
  onUpdateQty: (item: MenuItem, nextQty: number, packMultiplier?: number) => void;
  eager?: boolean;
}) {
  const variants = getItemVariants(item);
  const defaultIdx = getDefaultVariantIdx(variants);
  const activeVariant =
    variants.length > 0
      ? variants[selectedVariantIdx ?? defaultIdx] ?? variants[0]
      : null;
  const activePackMultiplier = activeVariant?.multiplier;
  const isVariantAvailable = activeVariant ? activeVariant.available !== false : true;
  const canOrder = item.available && isVariantAvailable;
  const activeCartQty = cartQtyMap.get(getCartLineKey(item.id, activePackMultiplier)) ?? 0;
  const totalInCartQty =
    variants.length > 0
      ? variants.reduce(
          (sum, v) => sum + (cartQtyMap.get(getCartLineKey(item.id, v.multiplier)) ?? 0),
          0
        )
      : activeCartQty;
  const displayRate = activeVariant
    ? getVariantPrice(item, activeVariant)
    : item.activeOffer && item.activeOffer.discountInr > 0
      ? item.activeOffer.sellingPrice
      : item.rate;
  const showOffer =
    !activeVariant &&
    Boolean(item.activeOffer && item.activeOffer.discountInr > 0);
  const primaryBadge = resolveCardPrimaryBadge(
    item,
    showOffer && item.activeOffer ? item.activeOffer.offerLabel : null
  );
  const secondaryBadge = resolveCardSecondaryBadge(item, primaryBadge);
  const shortNote = formatShortNoteTag(item.note);
  const showCouponHint = !showOffer && Boolean(couponHint);

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden rounded-[16px] border bg-white p-1.5 shadow-[0_4px_16px_rgba(24,24,27,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#EA580C]/45 hover:shadow-[0_12px_26px_rgba(24,24,27,0.09)] sm:rounded-[20px] sm:p-2.5 ${
        totalInCartQty > 0
          ? "border-[#EA580C]/55 ring-1 ring-[#EA580C]/15"
          : "border-[#E4E4E7]"
      }`}
    >
      <button
        type="button"
        onClick={onOpenDetail}
        aria-label={`View details for ${item.name}`}
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-[12px] bg-[#F4F4F5] text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#C2410C] sm:rounded-[14px]"
      >
        <img
          src={getMenuItemImage(item)}
          alt={item.name}
          loading={eager ? "eager" : "lazy"}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />

        {primaryBadge ? (
          <div className="pointer-events-none absolute left-2 top-2 flex max-w-[calc(100%-4.5rem)] flex-nowrap items-center gap-1 overflow-hidden">
            <CardBadgePill badge={primaryBadge} />
            {secondaryBadge ? (
              <CardBadgePill badge={secondaryBadge} className="hidden sm:inline-flex" />
            ) : null}
          </div>
        ) : null}

        {!canOrder ? (
          <span className="absolute right-2 top-2 rounded-full bg-[#18181B]/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Sold Out
          </span>
        ) : totalInCartQty > 0 ? (
          <span
            aria-label={`${totalInCartQty} in bag`}
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#C2410C] px-2 py-0.5 text-[10px] font-bold text-white shadow-sm tabular-nums"
          >
            {totalInCartQty} in bag
          </span>
        ) : null}

        <span
          aria-label={item.dietary === "veg" ? "Vegetarian" : "Non-vegetarian"}
          className={`absolute bottom-2 left-2 inline-flex h-4 w-4 items-center justify-center rounded-[3px] border bg-white/95 ${
            item.dietary === "veg" ? "border-leaf" : "border-error"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              item.dietary === "veg" ? "bg-leaf" : "bg-error"
            }`}
          />
        </span>
      </button>

      <div className="flex flex-1 flex-col justify-between px-1 pb-1 pt-2 sm:pt-2.5">
        <div>
          <button
            type="button"
            onClick={onOpenDetail}
            title={item.name}
            className="line-clamp-1 w-full cursor-pointer text-left text-[13px] font-bold leading-snug text-[#18181B] transition hover:text-[#C2410C] sm:text-[14.5px]"
          >
            {item.name}
          </button>

          {item.description ? (
            <p className="mt-0.5 line-clamp-2 text-[11px] leading-[1.35] text-[#52525B] sm:mt-1 sm:text-[11.5px]">
              {item.description}
            </p>
          ) : null}

          {(shortNote || showCouponHint) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {shortNote ? (
                <span className="inline-flex max-w-full truncate rounded-md bg-[#F4F4F5] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#52525B] sm:text-[10px]">
                  {shortNote}
                </span>
              ) : null}
              {showCouponHint && couponHint ? (
                <span className="inline-flex max-w-full items-center gap-0.5 truncate rounded-md border border-dashed border-[#EA580C]/45 bg-[#FFF7F0] px-1.5 py-0.5 text-[9.5px] font-bold text-[#C2410C] sm:text-[10px]">
                  <TicketPercent className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{couponHint.label}</span>
                </span>
              ) : null}
            </div>
          )}

          {variants.length > 0 && (
            <div
              role="group"
              aria-label={`Select portion for ${item.name}`}
              className="mt-2 flex flex-wrap gap-1"
            >
              {variants.map((variant, idx) => {
                const selected = (selectedVariantIdx ?? defaultIdx) === idx;
                const variantQty =
                  cartQtyMap.get(getCartLineKey(item.id, variant.multiplier)) ?? 0;
                return (
                  <button
                    key={variant.label}
                    type="button"
                    disabled={variant.available === false}
                    onClick={() => onSelectVariant(idx)}
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold transition disabled:cursor-not-allowed disabled:opacity-45 disabled:line-through ${
                      selected
                        ? "border-[#C2410C] bg-[#FFF1E6] text-[#C2410C]"
                        : variantQty > 0
                          ? "border-[#EA580C]/60 bg-[#FFF7F0] text-[#C2410C]"
                          : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#C2410C]/50"
                    }`}
                  >
                    {variant.shortLabel}
                    {variantQty > 0 ? ` (${variantQty})` : ""}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="min-w-0">
            {displayRate !== null ? (
              <div className="flex flex-wrap items-baseline gap-1">
                <span className="text-[14px] font-extrabold text-[#18181B] tabular-nums sm:text-[15.5px]">
                  ₹{displayRate}
                </span>
                {showOffer && item.activeOffer && (
                  <span className="text-[10.5px] font-semibold text-[#71717A] line-through tabular-nums sm:text-[11px]">
                    ₹{item.activeOffer.originalPrice}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-[#52525B] sm:text-xs">
                {formatMenuItemRate(item)}
              </span>
            )}
          </div>

          {activeCartQty > 0 ? (
            <div
              role="group"
              aria-label={`Quantity in bag for ${item.name}`}
              className="inline-flex min-h-[30px] shrink-0 items-center gap-0.5 rounded-full border-[1.5px] border-[#C2410C] bg-[#FFF7F0] px-1 text-[11.5px] font-bold text-[#C2410C] shadow-2xs sm:min-h-[34px] sm:gap-1 sm:px-1.5 sm:text-[12.5px]"
            >
              <button
                type="button"
                aria-label={`Decrease quantity of ${item.name}`}
                onClick={() =>
                  onUpdateQty(item, activeCartQty - 1, activePackMultiplier)
                }
                className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-[#C2410C] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C2410C] sm:h-[26px] sm:w-[26px]"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="min-w-[16px] text-center tabular-nums">
                {activeCartQty}
              </span>
              <button
                type="button"
                disabled={!canOrder || activeCartQty >= 50}
                aria-label={`Increase quantity of ${item.name}`}
                onClick={() =>
                  onUpdateQty(item, activeCartQty + 1, activePackMultiplier)
                }
                className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-[#C2410C] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C2410C] disabled:opacity-40 sm:h-[26px] sm:w-[26px]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!canOrder}
              onClick={onAdd}
              className={`inline-flex min-h-[30px] shrink-0 items-center justify-center gap-0.5 whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[34px] sm:gap-1 sm:px-3.5 sm:text-[12.5px] ${
                isAdded
                  ? "border border-leaf bg-leaf text-white"
                  : "border-[1.5px] border-[#EA580C] bg-white text-[#C2410C] hover:bg-[#EA580C] hover:text-white"
              }`}
            >
              {isAdded ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Added
                </>
              ) : !canOrder ? (
                "Unavailable"
              ) : (
                <>
                  Add
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function getEffectiveItemPrice(item: MenuItem): number | null {
  const variants = getItemVariants(item);
  if (variants.length > 0) {
    const defaultVariant = variants[getDefaultVariantIdx(variants)] ?? variants[0];
    return getVariantPrice(item, defaultVariant);
  }
  if (item.activeOffer && item.activeOffer.discountInr > 0) {
    return item.activeOffer.sellingPrice;
  }
  return item.rate;
}

function filterAndPaginateLocal(
  items: MenuItem[],
  scopedCatIds: Set<string>,
  state: MenuQueryState,
  categoryLabelById: Map<string, string>
): { items: MenuItem[]; pagination: MenuPaginationMeta } {
  const q = state.q.trim().toLowerCase();
  const filtered = filterV1RestaurantMenu(items).filter((item) => {
    if (!scopedCatIds.has(item.category)) return false;
    if (state.ids.length > 0) {
      if (!state.ids.includes(item.id.toLowerCase())) return false;
    } else if (state.categories.length > 0) {
      if (!state.categories.includes(item.category)) return false;
    } else if (state.category !== "all" && item.category !== state.category) {
      return false;
    }
    if (state.diet === "veg" && item.dietary !== "veg") return false;
    if (state.diet === "non_veg" && item.dietary !== "non-veg") return false;
    if (state.availability === "available" && !item.available) return false;
    const effectivePrice = getEffectiveItemPrice(item);
    if (state.minPrice !== undefined && (effectivePrice === null || effectivePrice < state.minPrice)) {
      return false;
    }
    if (state.maxPrice !== undefined && (effectivePrice === null || effectivePrice > state.maxPrice)) {
      return false;
    }
    if (state.offer && !(item.activeOffer && item.activeOffer.discountInr > 0)) {
      return false;
    }
    if (
      q &&
      !item.name.toLowerCase().includes(q) &&
      !(item.description ?? "").toLowerCase().includes(q) &&
      !(item.note ?? "").toLowerCase().includes(q) &&
      !item.category.toLowerCase().includes(q) &&
      !(categoryLabelById.get(item.category) ?? "").toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (state.sort) {
      case "price_asc":
        return (
          (getEffectiveItemPrice(a) ?? Number.MAX_SAFE_INTEGER) -
            (getEffectiveItemPrice(b) ?? Number.MAX_SAFE_INTEGER) ||
          a.name.localeCompare(b.name)
        );
      case "price_desc":
        return (
          (getEffectiveItemPrice(b) ?? -1) - (getEffectiveItemPrice(a) ?? -1) ||
          a.name.localeCompare(b.name)
        );
      case "name_asc":
        return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
      case "name_desc":
        return b.name.localeCompare(a.name) || a.id.localeCompare(b.id);
      case "newest": {
        const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
        const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
        if (tb !== ta) return tb - ta;
        return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
      }
      case "popular":
      default: {
        const feat = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
        if (feat !== 0) return feat;
        const avail = Number(Boolean(b.available)) - Number(Boolean(a.available));
        if (avail !== 0) return avail;
        return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
      }
    }
  });

  const total = sorted.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / state.limit);
  const start = (state.page - 1) * state.limit;
  return {
    items: sorted.slice(start, start + state.limit),
    pagination: {
      page: state.page,
      limit: state.limit,
      total,
      totalPages,
    },
  };
}

function useHorizontalScroll(ref: React.RefObject<HTMLDivElement | null>, depKey: string | number) {
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const sync = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(max - el.scrollLeft > 4);
  }, [ref]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        sync();
      });
    };
    sync();
    el.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    ro?.observe(el);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      el.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      ro?.disconnect();
    };
  }, [ref, sync, depKey]);

  return { canLeft, canRight };
}

function HorizontalScrollBar({
  children,
  ariaLabel,
  className = "",
  fadeBg = "from-[#FDF7F0]",
}: {
  children: React.ReactNode;
  ariaLabel: string;
  className?: string;
  fadeBg?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { canLeft, canRight } = useHorizontalScroll(scrollerRef, "chips");

  return (
    <div className="relative" role="region" aria-label={ariaLabel}>
      {canLeft && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r ${fadeBg} via-[#FDF7F0]/75 to-transparent`}
        />
      )}

      <div
        ref={scrollerRef}
        className={`no-scrollbar overflow-x-auto overscroll-x-contain scroll-smooth touch-manipulation motion-reduce:scroll-auto ${className}`}
      >
        {children}
      </div>

      {canRight && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l ${fadeBg} via-[#FDF7F0]/75 to-transparent`}
        />
      )}
    </div>
  );
}

function ComboSpotlightSection({
  items,
  cartQtyMap,
  couponHintsByItem,
  addedId,
  onOpenDetail,
  onAdd,
  onUpdateQty,
}: {
  items: MenuItem[];
  cartQtyMap: Map<string, number>;
  couponHintsByItem: Map<string, CouponHint>;
  addedId: string | null;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onUpdateQty: (item: MenuItem, nextQty: number, packMultiplier?: number) => void;
}) {
  if (items.length === 0) return null;

  return (
    <section
      aria-label="Combos and family packs"
      className="overflow-hidden rounded-[22px] bg-[linear-gradient(135deg,#18181B_0%,#2E150A_65%,#3F1B0B_100%)] p-4 text-white shadow-[0_14px_34px_rgba(24,24,27,0.16)] sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#FCD34D]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Share &amp; Save
          </span>
          <h2 className="mt-2 font-serif text-[23px] font-bold leading-tight text-white sm:text-[28px]">
            Combos &amp; Family Packs
          </h2>
          <p className="mt-0.5 text-xs text-white/75 sm:text-[13px]">
            Generous MFC buckets, platters &amp; family biryani packs ready for sharing.
          </p>
        </div>
        <span className="text-xs font-semibold text-white/70 tabular-nums">
          {items.length} packs
        </span>
      </div>

      <div className="no-scrollbar mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
        {items.map((item) => {
          const qty = cartQtyMap.get(getCartLineKey(item.id, undefined)) ?? 0;
          const couponHint = couponHintsByItem.get(item.id);
          const primaryBadge = resolveCardPrimaryBadge(
            item,
            item.activeOffer && item.activeOffer.discountInr > 0
              ? item.activeOffer.offerLabel
              : null
          );
          const isAdded = addedId === item.id;
          const shortNote = formatShortNoteTag(item.note);

          return (
            <article
              key={item.id}
              className="group flex w-[78%] min-w-[235px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-white/12 bg-white/8 p-2 backdrop-blur-xs transition hover:border-[#FB923C]/50 hover:bg-white/12 sm:w-auto sm:min-w-0"
            >
              <button
                type="button"
                onClick={() => onOpenDetail(item)}
                aria-label={`View details for ${item.name}`}
                className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-black/30 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FB923C]"
              >
                <img
                  src={getMenuItemImage(item)}
                  alt={item.name}
                  loading="eager"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                {primaryBadge ? (
                  <div className="pointer-events-none absolute left-2 top-2">
                    <CardBadgePill badge={primaryBadge} />
                  </div>
                ) : null}
                {qty > 0 && (
                  <span className="absolute right-2 top-2 rounded-full bg-[#EA580C] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                    {qty} in bag
                  </span>
                )}
              </button>

              <div className="flex flex-1 flex-col justify-between px-1 pb-1 pt-2.5">
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(item)}
                    className="line-clamp-1 w-full text-left text-[13.5px] font-bold text-white transition hover:text-[#FDBA74] sm:text-[14.5px]"
                  >
                    {item.name}
                  </button>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/75">
                    {shortNote || item.description}
                  </p>
                  {couponHint && (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-dashed border-[#FCD34D]/50 bg-[#FCD34D]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                      <TicketPercent className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      <span>{couponHint.label}</span>
                    </span>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-[16px] font-extrabold text-white tabular-nums">
                    {item.rate !== null ? `₹${item.rate}` : formatMenuItemRate(item)}
                  </span>

                  {qty > 0 ? (
                    <div
                      role="group"
                      aria-label={`Quantity in bag for ${item.name}`}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#EA580C] px-1.5 text-xs font-bold text-white"
                    >
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        onClick={() => onUpdateQty(item, qty - 1)}
                        className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/20"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="min-w-[14px] text-center tabular-nums">{qty}</span>
                      <button
                        type="button"
                        disabled={!item.available || qty >= 50}
                        aria-label={`Increase quantity of ${item.name}`}
                        onClick={() => onUpdateQty(item, qty + 1)}
                        className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/20 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!item.available}
                      onClick={() => onAdd(item)}
                      className={`inline-flex min-h-[32px] items-center gap-1 rounded-full px-3.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FB923C] disabled:opacity-45 ${
                        isAdded
                          ? "bg-leaf text-white"
                          : "bg-white text-[#C2410C] hover:bg-[#EA580C] hover:text-white"
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Added
                        </>
                      ) : (
                        <>
                          Add
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function CategoryCarouselRow({
  id,
  label,
  subtitle,
  items,
  addedId,
  packIdxById,
  cartQtyMap,
  couponHintsByItem,
  eagerFirstFive,
  onSelectVariant,
  onOpenDetail,
  onAdd,
  onUpdateQty,
  onViewAll,
  accentBar = "bg-[#EA580C]",
}: {
  id: string;
  label: string;
  subtitle?: string;
  items: MenuItem[];
  addedId: string | null;
  packIdxById: Record<string, number>;
  cartQtyMap: Map<string, number>;
  couponHintsByItem: Map<string, CouponHint>;
  eagerFirstFive: boolean;
  onSelectVariant: (itemId: string, vIdx: number) => void;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onUpdateQty: (item: MenuItem, nextQty: number, packMultiplier?: number) => void;
  onViewAll?: () => void;
  accentBar?: string;
}) {
  const category = { id, label };
  const trackRef = useRef<HTMLDivElement>(null);
  const prevBtnRef = useRef<HTMLButtonElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const { canLeft, canRight } = useHorizontalScroll(trackRef, items.length);

  // Redirect focus to the opposite arrow control if the focused button becomes disabled at an edge
  useEffect(() => {
    if (!canLeft && document.activeElement === prevBtnRef.current && canRight) {
      nextBtnRef.current?.focus();
    } else if (!canRight && document.activeElement === nextBtnRef.current && canLeft) {
      prevBtnRef.current?.focus();
    }
  }, [canLeft, canRight]);

  const scrollTrack = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = Math.max(240, Math.round(el.clientWidth * 0.8));
    el.scrollBy({
      left: direction * step,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label={`${category.label} dishes`}
      className="space-y-3.5"
    >
      <div className="flex items-start justify-between gap-4 sm:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <span aria-hidden="true" className={`h-6 w-1.5 shrink-0 rounded-full sm:h-7 ${accentBar}`} />
            <h2
              id={`menu-cat-${category.id}`}
              className="font-serif text-[23px] font-bold leading-none text-[#18181B] sm:text-[28px]"
            >
              {category.label}
            </h2>
            <span className="text-xs font-semibold text-[#71717A] tabular-nums">
              ({items.length})
            </span>
          </div>
          {subtitle ? (
            <p className="mt-1 pl-4 text-xs text-[#52525B] sm:pl-[18px] sm:text-[13px]">
              {subtitle}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {(canLeft || canRight) && (
            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                ref={prevBtnRef}
                type="button"
                disabled={!canLeft}
                onClick={() => scrollTrack(-1)}
                aria-label={`Previous ${category.label} dishes`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#18181B] touch-manipulation transition hover:border-[#EA580C] hover:text-[#C2410C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                ref={nextBtnRef}
                type="button"
                disabled={!canRight}
                onClick={() => scrollTrack(1)}
                aria-label={`Next ${category.label} dishes`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#18181B] touch-manipulation transition hover:border-[#EA580C] hover:text-[#C2410C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#C2410C] transition hover:underline sm:gap-1.5 sm:text-sm"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="relative">
        {canLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-white to-transparent"
          />
        )}
        <div
          ref={trackRef}
          role="group"
          aria-label={`${category.label} items`}
          className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto overscroll-x-contain pb-2 touch-manipulation scroll-smooth motion-reduce:scroll-auto sm:gap-4"
        >
          {items.map((item, idx) => (
            <div
              key={item.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${items.length}`}
              className="w-[46%] min-w-[158px] max-w-[210px] shrink-0 snap-start sm:w-[225px] sm:max-w-none lg:w-[calc((100%-64px)/5)]"
            >
              <MenuDishCard
                item={item}
                isAdded={addedId === item.id}
                selectedVariantIdx={packIdxById[item.id]}
                cartQtyMap={cartQtyMap}
                couponHint={couponHintsByItem.get(item.id)}
                onSelectVariant={(vIdx) => onSelectVariant(item.id, vIdx)}
                onOpenDetail={() => onOpenDetail(item)}
                onAdd={() => onAdd(item)}
                onUpdateQty={onUpdateQty}
                eager={eagerFirstFive && idx < 5}
              />
            </div>
          ))}
        </div>
        {canRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-white to-transparent"
          />
        )}
      </div>
    </section>
  );
}

export function MenuExplorer({
  categories,
  items: rawItems,
  offers = [],
  defaultFloor = "all",
  defaultCategory,
  initialState,
  initialInvalidCategory = false,
  compact = false,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
  offers?: PublicOffer[];
  defaultFloor?: "all" | FloorType;
  defaultCategory?: MenuCategoryId;
  initialState?: MenuQueryState;
  initialInvalidCategory?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const items = usePatchedMenuItems(rawItems);
  const { entries, addItem, updateQty } = useCart();

  // O(1) lookup map for reflecting live cart quantities across menu cards & variants
  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of entries) {
      const key = getCartLineKey(entry.item.id, entry.packMultiplier);
      map.set(key, (map.get(key) ?? 0) + entry.quantity);
    }
    return map;
  }, [entries]);

  // Derive URL query state as the single source of truth on `/menu`
  const syncUrl = pathname === "/menu" && !compact;
  const queryState: MenuQueryState = useMemo(() => {
    if (syncUrl && searchParams) {
      return parseMenuQuery(searchParams);
    }
    if (initialState) return initialState;
    return {
      ...DEFAULT_MENU_QUERY,
      category: defaultCategory ?? "all",
    };
  }, [syncUrl, searchParams, initialState, defaultCategory]);

  const [searchDraft, setSearchDraft] = useState(queryState.q);
  const debounceTimerRef = useRef<number | null>(null);
  const addedTimerRef = useRef<number | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [packIdxById, setPackIdxById] = useState<Record<string, number>>({});
  const [addedId, setAddedId] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);

  const initialRevealCount = Math.max(
    queryState.limit,
    queryState.page * queryState.limit
  );
  const filterKey = `${queryState.category}|${queryState.categories.join(",")}|${queryState.ids.join(",")}|${queryState.q}|${queryState.sort}|${queryState.diet}|${queryState.availability}|${queryState.offer ? 1 : 0}|${queryState.minPrice ?? ""}|${queryState.maxPrice ?? ""}|${queryState.limit}`;
  const [visibleState, setVisibleState] = useState<{ key: string; count: number }>({
    key: filterKey,
    count: initialRevealCount,
  });
  const localVisibleCount =
    visibleState.key === filterKey ? visibleState.count : initialRevealCount;
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  // Sync draft input when URL changes via Back/Forward or category/chip clicks
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setSearchDraft(queryState.q);
    });
    return () => {
      cancelled = true;
    };
  }, [queryState.q]);

  const scopedCategories = useMemo(() => {
    return filterV1RestaurantCategories(categories).filter((c) => {
      if (defaultCategory && c.id !== defaultCategory) return false;
      if (defaultFloor !== "all" && c.floor !== defaultFloor) return false;
      return true;
    });
  }, [categories, defaultFloor, defaultCategory]);

  const scopedCatIds = useMemo(
    () => new Set<string>(scopedCategories.map((c) => c.id)),
    [scopedCategories]
  );

  const categoryLabelById = useMemo(
    () => new Map<string, string>(scopedCategories.map((c) => [c.id, c.label])),
    [scopedCategories]
  );

  // Derive category validity synchronously without an effect
  const invalidCategory = syncUrl
    ? queryState.category !== "all" &&
      (!isV1RestaurantCategory(queryState.category) || !scopedCatIds.has(queryState.category))
    : initialInvalidCategory;

  const applyPatch = useCallback(
    (patch: Partial<MenuQueryState>, { replace = false } = {}) => {
      const next = updateMenuQuery(queryState, patch);
      if (syncUrl) {
        const href = buildMenuHref(next);
        if (replace) router.replace(href, { scroll: false });
        else router.push(href, { scroll: false });
      }
    },
    [queryState, syncUrl, router]
  );

  // Debounce search typing while preserving selected category & filters.
  // First search push creates a history entry so Back restores the unfiltered category view.
  useEffect(() => {
    if (!syncUrl) return;
    const trimmed = searchDraft.trim();
    if (trimmed === queryState.q) return;
    const isInitialSearch = queryState.q === "" && trimmed !== "";
    const timer = window.setTimeout(() => {
      debounceTimerRef.current = null;
      applyPatch({ q: trimmed }, { replace: !isInitialSearch });
    }, 280);
    debounceTimerRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (debounceTimerRef.current === timer) debounceTimerRef.current = null;
    };
  }, [searchDraft, queryState.q, syncUrl, applyPatch]);

  // Catalogue is already loaded via readStore() + kept fresh by StoreSyncPoller/CataloguePatchContext,
  // so filtering, sorting, searching, and infinite reveal run instantaneously with 0 extra API hits.
  const activeFilters = hasActiveMenuFilters(queryState);
  const showGroupedSections =
    !compact &&
    !defaultCategory &&
    !invalidCategory &&
    queryState.category === "all" &&
    queryState.sort === "popular" &&
    !activeFilters;

  const couponHintsByItem = useMemo(
    () => buildCouponHintsByItem(items, offers),
    [items, offers]
  );

  const categoryCountById = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of filterV1RestaurantMenu(items)) {
      if (!scopedCatIds.has(item.category)) continue;
      if (queryState.availability === "available" && !item.available) continue;
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    }
    return map;
  }, [items, scopedCatIds, queryState.availability]);

  const popularSpotlightItems = useMemo(() => {
    if (!showGroupedSections) return [];
    return filterV1RestaurantMenu(items)
      .filter((item) => scopedCatIds.has(item.category) && item.featured && item.available)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [showGroupedSections, items, scopedCatIds]);

  const comboSpotlightItems = useMemo(() => {
    if (!showGroupedSections) return [];
    return filterV1RestaurantMenu(items)
      .filter((item) => scopedCatIds.has(item.category) && item.isChefCombo && item.available)
      .sort(
        (a, b) =>
          (a.comboSortOrder ?? 999) - (b.comboSortOrder ?? 999) ||
          a.name.localeCompare(b.name)
      );
  }, [showGroupedSections, items, scopedCatIds]);

  const activeCategorySubtitle =
    queryState.ids.length === 0 &&
    queryState.categories.length === 0 &&
    queryState.category !== "all"
      ? scopedCategories.find((c) => c.id === queryState.category)?.subtitle
      : undefined;

  const groupedByCategory = useMemo(() => {
    if (!showGroupedSections) return [];
    const availablePool = filterV1RestaurantMenu(items).filter((item) => {
      if (!scopedCatIds.has(item.category)) return false;
      if (queryState.availability === "available" && !item.available) return false;
      return true;
    });
    return scopedCategories
      .map((category) => ({
        category,
        items: availablePool
          .filter((item) => item.category === category.id)
          .sort(
            (a, b) =>
              Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
              Number(Boolean(b.available)) - Number(Boolean(a.available)) ||
              a.name.localeCompare(b.name)
          ),
      }))
      .filter((group) => group.items.length > 0);
  }, [showGroupedSections, scopedCategories, items, scopedCatIds, queryState.availability]);

  const localPage = useMemo(
    () =>
      filterAndPaginateLocal(
        items,
        scopedCatIds,
        {
          ...queryState,
          page: 1,
          limit: localVisibleCount,
        },
        categoryLabelById
      ),
    [items, scopedCatIds, queryState, localVisibleCount, categoryLabelById]
  );

  const displayedItems = localPage.items;
  const pagination = localPage.pagination;
  const soldOutMatchCount = useMemo(() => {
    if (
      displayedItems.length > 0 ||
      showGroupedSections ||
      invalidCategory ||
      queryState.availability !== "available"
    ) {
      return 0;
    }
    return filterAndPaginateLocal(
      items,
      scopedCatIds,
      { ...queryState, availability: "all", page: 1, limit: 1 },
      categoryLabelById
    ).pagination.total;
  }, [
    displayedItems.length,
    showGroupedSections,
    invalidCategory,
    queryState,
    items,
    scopedCatIds,
    categoryLabelById,
  ]);
  const hasMoreItems =
    !showGroupedSections &&
    !invalidCategory &&
    displayedItems.length > 0 &&
    displayedItems.length < pagination.total;
  const remainingCount = Math.max(0, pagination.total - displayedItems.length);

  const loadMoreItems = useCallback(() => {
    if (showGroupedSections || invalidCategory) return;
    if (displayedItems.length >= pagination.total) return;
    setVisibleState((prev) => {
      const base = prev.key === filterKey ? prev.count : queryState.limit;
      return { key: filterKey, count: base + queryState.limit };
    });
  }, [
    showGroupedSections,
    invalidCategory,
    displayedItems.length,
    pagination.total,
    filterKey,
    queryState.limit,
  ]);

  // Automatically load next chunk on scroll when the sentinel approaches the viewport
  useEffect(() => {
    if (!hasMoreItems || typeof IntersectionObserver === "undefined") return;
    const node = loadMoreRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          loadMoreItems();
        }
      },
      { rootMargin: "320px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreItems, loadMoreItems]);

  const activeCategoryLabel =
    queryState.ids.length > 0
      ? "Selected Offer Items"
      : queryState.categories.length > 0
        ? queryState.categories
            .map((cid) => scopedCategories.find((c) => c.id === cid)?.label || cid)
            .join(" & ")
        : queryState.category === "all"
          ? "All Items"
          : scopedCategories.find((c) => c.id === queryState.category)?.label || "Items";

  const handleUpdateQty = useCallback(
    (item: MenuItem, nextQty: number, packMultiplier?: number) => {
      updateQty(item.id, nextQty, packMultiplier);
    },
    [updateQty]
  );

  const handleAdd = (item: MenuItem) => {
    if (!item.available) return;
    const variants = getItemVariants(item);
    let added = false;
    if (variants.length > 0) {
      const defaultIdx = getDefaultVariantIdx(variants);
      const vIdx = packIdxById[item.id] ?? defaultIdx;
      const variant = variants[vIdx] ?? variants[0];
      if (variant.available === false) return;
      const adjustedRate = getVariantPrice(item, variant);
      added = addItem(
        variant.multiplier === 1
          ? item
          : { ...item, unit: variant.label, rate: adjustedRate },
        1,
        variant.multiplier,
        variant.id ?? null
      );
    } else {
      added = addItem(item, 1);
    }
    if (!added) return;
    setAddedId(item.id);
    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => {
      addedTimerRef.current = null;
      setAddedId((p) => (p === item.id ? null : p));
    }, 1100);
  };

  const clearAllFilters = () => {
    setSearchDraft("");
    if (syncUrl) {
      router.push("/menu", { scroll: false });
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Active Offers Strip */}
      {!compact && !defaultCategory && offers.length > 0 && (
        <MenuOffersStrip
          offers={offers}
          onFilterByOfferHref={(href) => {
            if (syncUrl) {
              router.push(href, { scroll: false });
            }
          }}
        />
      )}

      {/* Sticky Category Photo Pills (mobile+desktop) + Search / Diet / Sort / Offers Controls */}
      <div className="flex flex-col gap-3.5 sm:gap-4">
        {/* Sticky compact photo category pill bar */}
        {!compact && !defaultCategory && scopedCategories.length > 1 && (
          <div className="sticky top-[84px] z-20 -mx-4 border-b border-[#E4E4E7]/85 bg-white/95 px-4 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-12 lg:px-12">
            <HorizontalScrollBar
              ariaLabel="Scroll menu categories"
              className="flex items-center gap-2 pb-0.5"
              fadeBg="from-white"
            >
              <div
                role="tablist"
                aria-label="Menu categories"
                className="flex items-center gap-2"
                onKeyDown={(e) => {
                  const count = scopedCategories.length + 1;
                  const currentIdx =
                    queryState.category === "all" &&
                    queryState.categories.length === 0 &&
                    queryState.ids.length === 0
                      ? 0
                      : Math.max(
                          0,
                          scopedCategories.findIndex(
                            (c) => c.id === queryState.category
                          ) + 1
                        );
                  let nextIdx: number | null = null;
                  if (e.key === "ArrowRight") nextIdx = (currentIdx + 1) % count;
                  else if (e.key === "ArrowLeft")
                    nextIdx = (currentIdx - 1 + count) % count;
                  else if (e.key === "Home") nextIdx = 0;
                  else if (e.key === "End") nextIdx = count - 1;
                  if (nextIdx === null) return;
                  e.preventDefault();
                  const targetCat =
                    nextIdx === 0 ? "all" : scopedCategories[nextIdx - 1].id;
                  applyPatch({ category: targetCat, categories: [], ids: [] });
                  tabRefs.current[nextIdx]?.focus();
                }}
              >
                <button
                  ref={(el) => {
                    tabRefs.current[0] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-controls="menu-results-panel"
                  aria-selected={
                    queryState.category === "all" &&
                    queryState.categories.length === 0 &&
                    queryState.ids.length === 0
                  }
                  tabIndex={
                    queryState.category === "all" &&
                    queryState.categories.length === 0 &&
                    queryState.ids.length === 0
                      ? 0
                      : -1
                  }
                  onClick={() => applyPatch({ category: "all", categories: [], ids: [] })}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border pl-3 pr-3.5 text-[13px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] ${
                    queryState.category === "all" &&
                    queryState.categories.length === 0 &&
                    queryState.ids.length === 0
                      ? "border-[#C2410C] bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] text-white shadow-[0_6px_16px_rgba(194,65,12,0.24)]"
                      : "border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B] hover:border-[#EA580C] hover:bg-white hover:text-[#C2410C]"
                  }`}
                >
                  <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>All</span>
                </button>

                {scopedCategories.map((cat, idx) => {
                  const active = queryState.category === cat.id;
                  const Icon = CATEGORY_ICONS[cat.id] || Utensils;
                  const thumbUrl = toFrontendMediaUrl(cat.imageUrl);
                  const count = categoryCountById.get(cat.id) ?? 0;
                  return (
                    <button
                      key={cat.id}
                      ref={(el) => {
                        tabRefs.current[idx + 1] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-controls="menu-results-panel"
                      aria-selected={active}
                      tabIndex={active ? 0 : -1}
                      onClick={() => applyPatch({ category: cat.id, categories: [], ids: [] })}
                      className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border py-1 pl-1.5 pr-3 text-[13px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] ${
                        active
                          ? "border-[#C2410C] bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] text-white shadow-[0_6px_16px_rgba(194,65,12,0.24)]"
                          : "border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B] hover:border-[#EA580C] hover:bg-white hover:text-[#C2410C]"
                      }`}
                    >
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt=""
                          aria-hidden="true"
                          className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-black/10"
                        />
                      ) : (
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#C2410C]">
                          <Icon className="h-3.5 w-3.5" aria-hidden={true} />
                        </span>
                      )}
                      <span>{cat.label}</span>
                      {count > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                            active ? "bg-white/20 text-white" : "bg-[#E4E4E7]/70 text-[#52525B]"
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </HorizontalScrollBar>
          </div>
        )}

        {/* Second Row: Search + Separate Diet, Sort, Availability & Offers Controls */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (debounceTimerRef.current !== null) {
                window.clearTimeout(debounceTimerRef.current);
                debounceTimerRef.current = null;
              }
              applyPatch({ q: searchDraft.trim() });
            }}
            className="relative flex-1 lg:max-w-[400px]"
          >
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search dishes or categories..."
              aria-label="Search menu items"
              className="h-11 w-full rounded-full border border-[#E4E4E7] bg-[#FAFAFA] pl-11 pr-9 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#EA580C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EA580C]/15"
            />
            {searchDraft && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchDraft("");
                  applyPatch({ q: "" });
                }}
                className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#52525B] hover:bg-[#F4F4F5]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </form>

          <div className="flex flex-wrap items-center gap-2">
            {/* Separate Dietary Filter Dropdown */}
            <CustomDropdown
              variant="pill"
              ariaLabel="Filter by diet"
              value={queryState.diet}
              onChange={(val) => applyPatch({ diet: val as MenuDietFilter })}
              leadingIcon={<Leaf className="h-3.5 w-3.5" aria-hidden="true" />}
              options={MENU_DIET_OPTIONS.map((o) => ({
                value: o.value,
                label: o.value === "all" ? "Diet: All" : o.label,
              }))}
              buttonClassName="min-h-[42px] px-3.5 text-xs font-bold"
            />

            {/* Separate Sorting Dropdown */}
            <CustomDropdown
              variant="pill"
              align="right"
              ariaLabel="Sort menu items"
              value={queryState.sort}
              onChange={(val) => applyPatch({ sort: val as MenuSortMode })}
              leadingIcon={<ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />}
              options={MENU_SORT_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
              buttonClassName="min-h-[42px] px-3.5 text-xs font-bold"
            />

            {/* Availability Dropdown */}
            <CustomDropdown
              variant="pill"
              align="right"
              ariaLabel="Filter by availability"
              value={queryState.availability}
              onChange={(val) =>
                applyPatch({ availability: val as MenuAvailabilityFilter })
              }
              options={MENU_AVAILABILITY_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
              buttonClassName="min-h-[42px] px-3.5 text-xs font-bold"
            />

            {/* Active Offers Toggle Chip */}
            <button
              type="button"
              aria-pressed={queryState.offer}
              onClick={() => applyPatch({ offer: !queryState.offer })}
              className={`inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] ${
                queryState.offer
                  ? "border-[#C2410C] bg-[#FFF1E6] text-[#C2410C]"
                  : "border-[#E4E4E7] bg-white text-[#18181B] hover:border-[#EA580C]"
              }`}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Offers</span>
            </button>
          </div>
        </div>

        {/* Active Filter Chips */}
        {(activeFilters || queryState.category !== "all" || queryState.sort !== "popular") && (
          <div className="flex flex-wrap items-center gap-2">
            {queryState.ids.length > 0 && (
              <button
                type="button"
                onClick={() => applyPatch({ ids: [] })}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
              >
                Selected Offer Items ({queryState.ids.length})
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {queryState.categories.length > 0 && (
              <button
                type="button"
                onClick={() => applyPatch({ categories: [] })}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
              >
                {activeCategoryLabel}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {queryState.category !== "all" && (
              <button
                type="button"
                onClick={() => applyPatch({ category: "all" })}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
              >
                {activeCategoryLabel}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {queryState.q && (
              <button
                type="button"
                onClick={() => {
                  setSearchDraft("");
                  applyPatch({ q: "" });
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
              >
                &ldquo;{queryState.q}&rdquo;
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {queryState.diet !== "all" && (
              <button
                type="button"
                onClick={() => applyPatch({ diet: "all" })}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
              >
                {queryState.diet === "veg" ? "Vegetarian" : "Non-Vegetarian"}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {queryState.availability === "all" && (
              <button
                type="button"
                onClick={() => applyPatch({ availability: "available" })}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
              >
                Including Sold Out
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {queryState.offer && (
              <button
                type="button"
                onClick={() => applyPatch({ offer: false })}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
              >
                Active Offers
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {queryState.sort !== "popular" && (
              <button
                type="button"
                onClick={() => applyPatch({ sort: "popular" })}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
              >
                Sort:{" "}
                {MENU_SORT_OPTIONS.find((o) => o.value === queryState.sort)?.label ??
                  queryState.sort}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {(queryState.minPrice !== undefined || queryState.maxPrice !== undefined) && (
              <button
                type="button"
                onClick={() => applyPatch({ minPrice: undefined, maxPrice: undefined })}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
              >
                Price: {queryState.minPrice !== undefined ? `₹${queryState.minPrice}` : "₹0"} –{" "}
                {queryState.maxPrice !== undefined ? `₹${queryState.maxPrice}` : "Any"}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-bold text-[#C84E10] underline underline-offset-2"
            >
              Clear All
            </button>
          </div>
        )}
      </div>

      {/* Results Area */}
      <div id="menu-results-panel" role="tabpanel" aria-label={activeCategoryLabel}>
      {invalidCategory ? (
        <EmptyState
          variant="results"
          title="Category Unavailable"
          description="That menu category does not exist or is not part of our current restaurant menu."
          actionLabel="View Full Menu"
          onAction={clearAllFilters}
          actionVariant="outline"
        />
      ) : showGroupedSections ? (
        <div className="space-y-10 sm:space-y-12">
          {/* Dark Value Showcase: Combos & Family Packs */}
          <ComboSpotlightSection
            items={comboSpotlightItems}
            cartQtyMap={cartQtyMap}
            couponHintsByItem={couponHintsByItem}
            addedId={addedId}
            onOpenDetail={(item) => setActiveItem(item)}
            onAdd={handleAdd}
            onUpdateQty={handleUpdateQty}
          />

          {/* Popular Picks Showcase (real featured=true items) */}
          {popularSpotlightItems.length > 0 && (
            <CategoryCarouselRow
              id="popular-picks"
              label="Popular Picks"
              subtitle="Chef-highlighted favourites loved across our kitchens"
              items={popularSpotlightItems}
              addedId={addedId}
              packIdxById={packIdxById}
              cartQtyMap={cartQtyMap}
              couponHintsByItem={couponHintsByItem}
              eagerFirstFive={true}
              accentBar="bg-[#F59E0B]"
              onSelectVariant={(itemId, vIdx) =>
                setPackIdxById((prev) => ({ ...prev, [itemId]: vIdx }))
              }
              onOpenDetail={(item) => setActiveItem(item)}
              onAdd={handleAdd}
              onUpdateQty={handleUpdateQty}
            />
          )}

          {groupedByCategory.map(({ category, items: catItems }, groupIdx) => (
            <CategoryCarouselRow
              key={category.id}
              id={category.id}
              label={category.label}
              subtitle={category.subtitle}
              items={catItems}
              addedId={addedId}
              packIdxById={packIdxById}
              cartQtyMap={cartQtyMap}
              couponHintsByItem={couponHintsByItem}
              eagerFirstFive={groupIdx === 0}
              onSelectVariant={(itemId, vIdx) =>
                setPackIdxById((prev) => ({ ...prev, [itemId]: vIdx }))
              }
              onOpenDetail={(item) => setActiveItem(item)}
              onAdd={handleAdd}
              onUpdateQty={handleUpdateQty}
              onViewAll={() => {
                applyPatch({ category: category.id });
                const prefersReduced =
                  typeof window !== "undefined" &&
                  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                window.scrollTo({
                  top: 0,
                  behavior: prefersReduced ? "auto" : "smooth",
                });
              }}
            />
          ))}
        </div>
      ) : displayedItems.length === 0 ? (
        <div className="space-y-4">
          <EmptyState
            variant="results"
            title="No Results Found"
            description={
              soldOutMatchCount > 0
                ? `${soldOutMatchCount} matching ${soldOutMatchCount === 1 ? "dish is" : "dishes are"} currently sold out. Include sold-out items to view ${soldOutMatchCount === 1 ? "it" : "them"}.`
                : queryState.ids.length > 0 && queryState.availability === "available"
                  ? "None of the selected offer items are currently available. Try checking sold-out items or browse the full menu."
                  : "We couldn't find any dishes matching your selected category or filters. Try adjusting your search."
            }
            actionLabel="Reset Filters"
            onAction={clearAllFilters}
            actionVariant="outline"
          />
          {soldOutMatchCount > 0 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => applyPatch({ availability: "all" })}
                className="inline-flex min-h-[42px] items-center rounded-full border border-[#C84E10] bg-white px-5 text-xs font-bold text-[#C84E10] transition hover:bg-[#FCEBD8]"
              >
                Include Sold Out ({soldOutMatchCount})
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-2 sm:items-center">
            <div>
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="h-7 w-1.5 rounded-full bg-[#EA580C]" />
                <h2 className="font-serif text-[25px] font-bold leading-none text-[#18181B] sm:text-[30px]">
                  {activeCategoryLabel}
                </h2>
                <span className="text-sm font-semibold text-[#71717A] tabular-nums">
                  ({pagination.total})
                </span>
              </div>
              {activeCategorySubtitle ? (
                <p className="mt-1 pl-[18px] text-xs text-[#52525B] sm:text-[13px]">
                  {activeCategorySubtitle}
                </p>
              ) : null}
            </div>

            <p className="text-xs font-medium text-[#52525B] tabular-nums">
              Showing {displayedItems.length} of {pagination.total} items
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
            {displayedItems.map((item, idx) => (
              <div
                key={item.id}
                style={
                  idx >= 10
                    ? {
                        contentVisibility: "auto",
                        containIntrinsicSize: "auto none auto 310px",
                      }
                    : undefined
                }
              >
                <MenuDishCard
                  item={item}
                  isAdded={addedId === item.id}
                  selectedVariantIdx={packIdxById[item.id]}
                  cartQtyMap={cartQtyMap}
                  couponHint={couponHintsByItem.get(item.id)}
                  onSelectVariant={(vIdx) =>
                    setPackIdxById((prev) => ({ ...prev, [item.id]: vIdx }))
                  }
                  onOpenDetail={() => setActiveItem(item)}
                  onAdd={() => handleAdd(item)}
                  onUpdateQty={handleUpdateQty}
                  eager={idx < 5}
                />
              </div>
            ))}
          </div>

          {/* On-demand infinite reveal sentinel + accessible fallback button */}
          {hasMoreItems ? (
            <div
              ref={loadMoreRef}
              aria-label="Load more menu items"
              className="flex flex-col items-center justify-center gap-2 py-4"
            >
              <button
                type="button"
                onClick={loadMoreItems}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#DECBB8] bg-[#FFFCF8] px-5 text-xs font-bold text-[#241309] transition hover:border-[#C84E10] hover:text-[#C84E10] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84E10]"
              >
                <span>Load more dishes</span>
                <span className="font-medium text-[#6B5A50] tabular-nums">
                  ({remainingCount} left)
                </span>
              </button>
            </div>
          ) : (
            pagination.total > 0 && (
              <p className="py-2 text-center text-xs font-medium text-[#6B5A50] tabular-nums">
                All {pagination.total} dishes shown
              </p>
            )
          )}
        </div>
      )}
      </div>

      {!compact && <MenuBagBar />}

      <ProductDetailModal
        item={activeItem}
        category={
          activeItem
            ? categories.find((c) => c.id === activeItem.category)
            : undefined
        }
        onClose={() => setActiveItem(null)}
      />
    </div>
  );
}
