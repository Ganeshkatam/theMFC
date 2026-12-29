"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUpDown,
  Beef,
  Check,
  ChefHat,
  Coffee,
  CupSoda,
  Drumstick,
  Flame,
  GlassWater,
  LayoutGrid,
  Leaf,
  Loader2,
  Minus,
  Plus,
  Sandwich,
  Search,
  Soup,
  Star,
  Tag,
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
} from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { getMenuItemImage } from "@/lib/images";
import { getPublicApiBase } from "@/lib/env";
import { sanitizeMediaUrlsDeep } from "@/lib/mediaUrl";
import {
  DEFAULT_MENU_QUERY,
  MENU_AVAILABILITY_OPTIONS,
  MENU_DIET_OPTIONS,
  MENU_SORT_OPTIONS,
  buildMenuHref,
  hasActiveMenuFilters,
  parseMenuQuery,
  serializeMenuQuery,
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

function getCartLineKey(productId: string, packMultiplier?: number): string {
  return `${productId}::${packMultiplier ?? 1}`;
}

function MenuDishCard({
  item,
  isAdded,
  selectedVariantIdx,
  cartQtyMap,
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
  onSelectVariant: (idx: number) => void;
  onOpenDetail: () => void;
  onAdd: () => void;
  onUpdateQty: (item: MenuItem, nextQty: number, packMultiplier?: number) => void;
  eager?: boolean;
}) {
  const variants = getItemVariants(item);
  const defaultIdx =
    variants.length > 0
      ? Math.max(0, variants.findIndex((v) => v.multiplier === 1))
      : 0;
  const activeVariant =
    variants.length > 0
      ? variants[selectedVariantIdx ?? defaultIdx] ?? variants[0]
      : null;
  const activePackMultiplier = activeVariant?.multiplier;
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

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden rounded-[16px] border bg-[#FFFCF8] p-1.5 shadow-[0_6px_20px_rgba(42,24,16,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D95B16]/45 hover:shadow-[0_12px_28px_rgba(42,24,16,0.08)] sm:rounded-[20px] sm:p-2.5 ${
        totalInCartQty > 0
          ? "border-[#D95B16]/55 ring-1 ring-[#D95B16]/15"
          : "border-[#EFE1D2]"
      }`}
    >
      <button
        type="button"
        onClick={onOpenDetail}
        aria-label={`View details for ${item.name}`}
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-[12px] bg-[#FDF7F0] text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#C84E10] sm:rounded-[14px]"
      >
        <img
          src={getMenuItemImage(item)}
          alt={item.name}
          loading={eager ? "eager" : "lazy"}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />

        {showOffer && item.activeOffer ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#C2410C] px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
            <Tag className="h-2.5 w-2.5" aria-hidden="true" />
            {item.activeOffer.offerLabel}
          </span>
        ) : item.featured ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#FBE7C6]/95 px-2 py-0.5 text-[10.5px] font-bold text-[#8A4A0B] shadow-2xs">
            <Star className="h-2.5 w-2.5 fill-[#D95B16] text-[#D95B16]" aria-hidden="true" />
            Popular
          </span>
        ) : null}

        {!item.available ? (
          <span className="absolute right-2 top-2 rounded-full bg-[#2A1810]/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Sold Out
          </span>
        ) : totalInCartQty > 0 ? (
          <span
            aria-label={`${totalInCartQty} in bag`}
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#C84E10] px-2 py-0.5 text-[10px] font-bold text-white shadow-sm tabular-nums"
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
            className="line-clamp-1 w-full cursor-pointer text-left text-[13px] font-bold leading-snug text-[#241309] transition hover:text-[#C84E10] sm:text-[14.5px]"
          >
            {item.name}
          </button>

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
                    onClick={() => onSelectVariant(idx)}
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold transition ${
                      selected
                        ? "border-[#C84E10] bg-[#FDEEE2] text-[#C84E10]"
                        : variantQty > 0
                          ? "border-[#D96A2C]/60 bg-[#FFF5EC] text-[#C84E10]"
                          : "border-[#E5D5C5] bg-white text-[#6B5A50] hover:border-[#C84E10]/50"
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

        <div className="mt-2 flex items-center justify-between gap-1.5 sm:mt-2.5 sm:gap-2">
          <div className="min-w-0">
            {displayRate !== null ? (
              <div className="flex flex-wrap items-baseline gap-1">
                <span className="text-[14px] font-bold text-[#241309] tabular-nums sm:text-[15.5px]">
                  ₹{displayRate}
                </span>
                {showOffer && item.activeOffer && (
                  <span className="text-[10.5px] font-semibold text-[#8A786D] line-through tabular-nums sm:text-[11px]">
                    ₹{item.activeOffer.originalPrice}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-[#6B5A50] sm:text-xs">
                {formatMenuItemRate(item)}
              </span>
            )}
          </div>

          {activeCartQty > 0 ? (
            <div
              role="group"
              aria-label={`Quantity in bag for ${item.name}`}
              className="inline-flex min-h-[30px] shrink-0 items-center gap-0.5 rounded-full border-[1.5px] border-[#C84E10] bg-[#FFF5EC] px-1 text-[11.5px] font-bold text-[#C84E10] shadow-2xs sm:min-h-[34px] sm:gap-1 sm:px-1.5 sm:text-[12.5px]"
            >
              <button
                type="button"
                aria-label={`Decrease quantity of ${item.name}`}
                onClick={() =>
                  onUpdateQty(item, activeCartQty - 1, activePackMultiplier)
                }
                className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-[#C84E10] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C84E10] sm:h-[26px] sm:w-[26px]"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="min-w-[16px] text-center tabular-nums">
                {activeCartQty}
              </span>
              <button
                type="button"
                disabled={!item.available || activeCartQty >= 50}
                aria-label={`Increase quantity of ${item.name}`}
                onClick={() =>
                  onUpdateQty(item, activeCartQty + 1, activePackMultiplier)
                }
                className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-[#C84E10] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C84E10] disabled:opacity-40 sm:h-[26px] sm:w-[26px]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!item.available}
              onClick={onAdd}
              className={`inline-flex min-h-[30px] shrink-0 items-center justify-center gap-0.5 whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84E10] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[34px] sm:gap-1 sm:px-3.5 sm:text-[12.5px] ${
                isAdded
                  ? "border border-leaf bg-leaf text-white"
                  : "border-[1.5px] border-[#D96A2C] bg-[#FFFCF8] text-[#C84E10] hover:bg-[#C84E10] hover:text-white"
              }`}
            >
              {isAdded ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Added
                </>
              ) : !item.available ? (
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

function filterAndPaginateLocal(
  items: MenuItem[],
  scopedCatIds: Set<string>,
  state: MenuQueryState
): { items: MenuItem[]; pagination: MenuPaginationMeta } {
  const q = state.q.trim().toLowerCase();
  const filtered = filterV1RestaurantMenu(items).filter((item) => {
    if (!scopedCatIds.has(item.category)) return false;
    if (state.category !== "all" && item.category !== state.category) return false;
    if (state.diet === "veg" && item.dietary !== "veg") return false;
    if (state.diet === "non_veg" && item.dietary !== "non-veg") return false;
    if (state.availability === "available" && !item.available) return false;
    if (state.minPrice !== undefined && (item.rate === null || item.rate < state.minPrice)) {
      return false;
    }
    if (state.maxPrice !== undefined && (item.rate === null || item.rate > state.maxPrice)) {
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
      !item.category.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (state.sort) {
      case "price_asc":
        return (a.rate ?? Number.MAX_SAFE_INTEGER) - (b.rate ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name);
      case "price_desc":
        return (b.rate ?? -1) - (a.rate ?? -1) || a.name.localeCompare(b.name);
      case "name_asc":
        return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
      case "name_desc":
        return b.name.localeCompare(a.name) || a.id.localeCompare(b.id);
      case "newest":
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

function CategoryCarouselRow({
  category,
  items,
  addedId,
  packIdxById,
  cartQtyMap,
  eagerFirstFive,
  onSelectVariant,
  onOpenDetail,
  onAdd,
  onUpdateQty,
  onViewAll,
}: {
  category: MenuCategory;
  items: MenuItem[];
  addedId: string | null;
  packIdxById: Record<string, number>;
  cartQtyMap: Map<string, number>;
  eagerFirstFive: boolean;
  onSelectVariant: (itemId: string, vIdx: number) => void;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onUpdateQty: (item: MenuItem, nextQty: number, packMultiplier?: number) => void;
  onViewAll: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const { canLeft, canRight } = useHorizontalScroll(trackRef, items.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={`${category.label} dishes`}
      className="space-y-4"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="h-7 w-1.5 rounded-full bg-[#D94F04]" />
          <h2
            id={`menu-cat-${category.id}`}
            className="font-serif text-[26px] font-bold leading-none text-[#241309] sm:text-[30px]"
          >
            {category.label}
          </h2>
          <span className="text-xs font-semibold text-[#6B5A50] tabular-nums">
            ({items.length})
          </span>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-[#C84E10] transition hover:underline"
        >
          <span>View All</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="relative">
        {canLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[#FDF7F0] to-transparent"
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
              className="w-[46%] min-w-[158px] max-w-[205px] shrink-0 snap-start sm:w-[220px] sm:max-w-none lg:w-[calc((100%-64px)/5)]"
            >
              <MenuDishCard
                item={item}
                isAdded={addedId === item.id}
                selectedVariantIdx={packIdxById[item.id]}
                cartQtyMap={cartQtyMap}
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
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#FDF7F0] to-transparent"
          />
        )}
      </div>
    </section>
  );
}

export function MenuExplorer({
  categories,
  items: rawItems,
  defaultFloor = "all",
  defaultCategory,
  initialState,
  initialPageItems,
  initialPagination,
  initialInvalidCategory = false,
  compact = false,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
  defaultFloor?: "all" | FloorType;
  defaultCategory?: MenuCategoryId;
  initialState?: MenuQueryState;
  initialPageItems?: MenuItem[];
  initialPagination?: MenuPaginationMeta;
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
  const [packIdxById, setPackIdxById] = useState<Record<string, number>>({});
  const [addedId, setAddedId] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);

  const [remoteItems, setRemoteItems] = useState<MenuItem[] | null>(
    initialPageItems && (!initialState || initialState.page === 1) ? initialPageItems : null
  );
  const [remotePagination, setRemotePagination] = useState<MenuPaginationMeta | null>(
    initialPagination && (!initialState || initialState.page === 1) ? initialPagination : null
  );
  const [invalidCategory, setInvalidCategory] = useState(initialInvalidCategory);
  const [isFetching, setIsFetching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [localVisibleCount, setLocalVisibleCount] = useState(queryState.limit);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const appendAbortRef = useRef<AbortController | null>(null);
  const loadingMoreGuardRef = useRef(false);

  const filterKey = useMemo(
    () => serializeMenuQuery({ ...queryState, page: 1 }, { includeDefaults: true }).toString(),
    [queryState]
  );

  const lastFetchedFilterRef = useRef<string>(
    initialPageItems && initialState && initialState.page === 1
      ? serializeMenuQuery({ ...initialState, page: 1 }, { includeDefaults: true }).toString()
      : ""
  );

  // Sync draft input when URL changes via Back/Forward or category/chip clicks
  useEffect(() => {
    setSearchDraft(queryState.q);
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

  // Fetch initial chunk (page 1) whenever category/search/filter/sort URL state changes
  useEffect(() => {
    setLocalVisibleCount(queryState.limit);
    appendAbortRef.current?.abort();
    appendAbortRef.current = null;
    loadingMoreGuardRef.current = false;
    setIsLoadingMore(false);

    if (!syncUrl) return;
    const categoryInvalid =
      queryState.category !== "all" &&
      (!isV1RestaurantCategory(queryState.category) || !scopedCatIds.has(queryState.category));

    if (categoryInvalid) {
      setInvalidCategory(true);
      setRemoteItems([]);
      setRemotePagination({ page: 1, limit: queryState.limit, total: 0, totalPages: 0 });
      return;
    }

    setInvalidCategory(false);
    if (filterKey === lastFetchedFilterRef.current && remoteItems !== null) {
      return;
    }

    const controller = new AbortController();
    setIsFetching(true);
    fetch(`${getPublicApiBase()}/menu?${filterKey}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        if (res.status === 400) {
          const d = (await res.json().catch(() => ({}))) as { code?: string };
          if (d.code === "INVALID_CATEGORY") {
            setInvalidCategory(true);
            setRemoteItems([]);
            setRemotePagination({ page: 1, limit: queryState.limit, total: 0, totalPages: 0 });
            return;
          }
          throw new Error("Invalid menu query");
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = sanitizeMediaUrlsDeep(
          (await res.json()) as {
            items?: MenuItem[];
            pagination?: MenuPaginationMeta;
          }
        );
        if (Array.isArray(data.items) && data.pagination) {
          lastFetchedFilterRef.current = filterKey;
          setRemoteItems(filterV1RestaurantMenu(data.items));
          setRemotePagination(data.pagination);
        } else {
          setRemoteItems(null);
          setRemotePagination(null);
        }
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setRemoteItems(null);
        setRemotePagination(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsFetching(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncUrl, filterKey, scopedCatIds, queryState.category, queryState.limit]);

  const activeFilters = hasActiveMenuFilters(queryState);
  const showGroupedSections =
    !compact &&
    !defaultCategory &&
    !invalidCategory &&
    queryState.category === "all" &&
    queryState.sort === "popular" &&
    !activeFilters;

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

  const fallbackPage = useMemo(
    () =>
      filterAndPaginateLocal(items, scopedCatIds, {
        ...queryState,
        page: 1,
        limit: localVisibleCount,
      }),
    [items, scopedCatIds, queryState, localVisibleCount]
  );

  const displayedItems = remoteItems ?? fallbackPage.items;
  const pagination = remotePagination ?? fallbackPage.pagination;
  const hasMoreItems =
    !showGroupedSections &&
    !invalidCategory &&
    displayedItems.length > 0 &&
    displayedItems.length < pagination.total;
  const remainingCount = Math.max(0, pagination.total - displayedItems.length);

  const loadMoreItems = useCallback(() => {
    if (showGroupedSections || invalidCategory || isFetching || loadingMoreGuardRef.current) {
      return;
    }
    if (displayedItems.length >= pagination.total) return;

    // Local fallback mode: simply reveal next chunk on demand
    if (remoteItems === null || !syncUrl) {
      setLocalVisibleCount((prev) => prev + queryState.limit);
      return;
    }

    const nextPage = (remotePagination?.page ?? 1) + 1;
    if (remotePagination && nextPage > remotePagination.totalPages) return;

    loadingMoreGuardRef.current = true;
    setIsLoadingMore(true);
    appendAbortRef.current?.abort();
    const controller = new AbortController();
    appendAbortRef.current = controller;

    const nextQs = serializeMenuQuery(
      { ...queryState, page: nextPage },
      { includeDefaults: true }
    ).toString();

    fetch(`${getPublicApiBase()}/menu?${nextQs}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = sanitizeMediaUrlsDeep(
          (await res.json()) as {
            items?: MenuItem[];
            pagination?: MenuPaginationMeta;
          }
        );
        if (!Array.isArray(data.items) || !data.pagination) return;
        const incoming = filterV1RestaurantMenu(data.items);
        setRemoteItems((prev) => {
          const base = prev ?? [];
          const seen = new Set(base.map((x) => x.id));
          const merged = [...base];
          for (const item of incoming) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
        setRemotePagination(data.pagination);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        // Gracefully reveal remaining dishes from the SSR catalogue on transient fetch failure
        const nextCount = displayedItems.length + queryState.limit;
        setRemoteItems(null);
        setRemotePagination(null);
        setLocalVisibleCount(nextCount);
      })
      .finally(() => {
        if (appendAbortRef.current === controller) appendAbortRef.current = null;
        loadingMoreGuardRef.current = false;
        setIsLoadingMore(false);
      });
  }, [
    showGroupedSections,
    invalidCategory,
    isFetching,
    displayedItems.length,
    pagination.total,
    remoteItems,
    remotePagination,
    syncUrl,
    queryState,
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
    queryState.category === "all"
      ? "All Items"
      : scopedCategories.find((c) => c.id === queryState.category)?.label || "Items";

  const handleUpdateQty = useCallback(
    (item: MenuItem, nextQty: number, packMultiplier?: number) => {
      updateQty(item.id, nextQty, packMultiplier);
    },
    [updateQty]
  );

  const handleAdd = (item: MenuItem) => {
    const variants = getItemVariants(item);
    let added = false;
    if (variants.length > 0) {
      const defaultIdx = Math.max(
        0,
        variants.findIndex((v) => v.multiplier === 1)
      );
      const vIdx = packIdxById[item.id] ?? defaultIdx;
      const variant = variants[vIdx] ?? variants[0];
      const adjustedRate = getVariantPrice(item, variant);
      added = addItem(
        variant.multiplier === 1
          ? item
          : { ...item, unit: variant.label, rate: adjustedRate },
        1,
        variant.multiplier
      );
    } else {
      added = addItem(item, 1);
    }
    if (!added) return;
    setAddedId(item.id);
    window.setTimeout(
      () => setAddedId((p) => (p === item.id ? null : p)),
      1100
    );
  };

  const clearAllFilters = () => {
    setSearchDraft("");
    if (syncUrl) {
      router.push("/menu", { scroll: false });
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Chips + Separate Search / Diet / Sort / Offers Controls */}
      <div className="flex flex-col gap-4 sm:gap-5">
        {/* Horizontal Database-Driven Category Chips with scroll hints & controls */}
        {!compact && !defaultCategory && scopedCategories.length > 1 && (
          <HorizontalScrollBar
            ariaLabel="Scroll menu categories"
            className="flex items-center gap-2.5 pb-1"
            fadeBg="from-[#FDF7F0]"
          >
            <div role="tablist" aria-label="Menu categories" className="flex items-center gap-2.5">
              <button
                type="button"
                role="tab"
                aria-selected={queryState.category === "all"}
                onClick={() => applyPatch({ category: "all" })}
                className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-5 text-[13.5px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84E10] ${
                  queryState.category === "all"
                    ? "border-[#C6470E] bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] text-white shadow-[0_6px_16px_rgba(184,59,11,0.22)]"
                    : "border-[#E6D5C3] bg-[#FFFCF8] text-[#241309] hover:border-[#D95B16] hover:text-[#C84E10]"
                }`}
              >
                <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>All</span>
              </button>

              {scopedCategories.map((cat) => {
                const active = queryState.category === cat.id;
                const Icon = CATEGORY_ICONS[cat.id] || Utensils;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => applyPatch({ category: cat.id })}
                    className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-[13.5px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84E10] ${
                      active
                        ? "border-[#C6470E] bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] text-white shadow-[0_6px_16px_rgba(184,59,11,0.22)]"
                        : "border-[#E6D5C3] bg-[#FFFCF8] text-[#241309] hover:border-[#D95B16] hover:text-[#C84E10]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </HorizontalScrollBar>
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
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5A50]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search dishes..."
              aria-label="Search menu items"
              className="h-11 w-full rounded-full border border-[#E5D5C5] bg-[#FFFCF8] pl-11 pr-9 text-sm text-[#241309] placeholder:text-[#8E7D73] focus:border-[#D95B16] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D95B16]/15"
            />
            {searchDraft && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchDraft("");
                  applyPatch({ q: "" });
                }}
                className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#6B5A50] hover:bg-[#F3E6D8]"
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
              className={`inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84E10] ${
                queryState.offer
                  ? "border-[#C2410C] bg-[#FFF0E0] text-[#C2410C]"
                  : "border-[#E3D0BC] bg-[#FFFCF8] text-[#241309] hover:border-[#D95B16]"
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
        <div className="space-y-10">
          {groupedByCategory.map(({ category, items: catItems }, groupIdx) => (
            <CategoryCarouselRow
              key={category.id}
              category={category}
              items={catItems}
              addedId={addedId}
              packIdxById={packIdxById}
              cartQtyMap={cartQtyMap}
              eagerFirstFive={groupIdx === 0}
              onSelectVariant={(itemId, vIdx) =>
                setPackIdxById((prev) => ({ ...prev, [itemId]: vIdx }))
              }
              onOpenDetail={(item) => setActiveItem(item)}
              onAdd={handleAdd}
              onUpdateQty={handleUpdateQty}
              onViewAll={() => {
                applyPatch({ category: category.id });
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          ))}
        </div>
      ) : displayedItems.length === 0 ? (
        <EmptyState
          variant="results"
          title="No Results Found"
          description="We couldn't find any dishes matching your selected category or filters. Try adjusting your search."
          actionLabel="Reset Filters"
          onAction={clearAllFilters}
          actionVariant="outline"
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="h-7 w-1.5 rounded-full bg-[#D94F04]" />
              <h2 className="font-serif text-[26px] font-bold leading-none text-[#241309] sm:text-[30px]">
                {activeCategoryLabel}
              </h2>
              <span className="text-sm font-semibold text-[#6B5A50] tabular-nums">
                ({pagination.total})
              </span>
            </div>

            <p className="text-xs font-medium text-[#6B5A50] tabular-nums">
              {isFetching
                ? "Updating results…"
                : `Showing ${displayedItems.length} of ${pagination.total} items`}
            </p>
          </div>

          <div
            className={`grid grid-cols-2 gap-2.5 transition-opacity sm:gap-4 md:grid-cols-3 lg:grid-cols-5 ${
              isFetching ? "opacity-65" : "opacity-100"
            }`}
          >
            {displayedItems.map((item, idx) => (
              <div
                key={item.id}
                style={
                  idx >= 10
                    ? {
                        contentVisibility: "auto",
                        containIntrinsicSize: "auto none auto 280px",
                      }
                    : undefined
                }
              >
                <MenuDishCard
                  item={item}
                  isAdded={addedId === item.id}
                  selectedVariantIdx={packIdxById[item.id]}
                  cartQtyMap={cartQtyMap}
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
              {isLoadingMore ? (
                <div className="inline-flex items-center gap-2 rounded-full border border-[#EFE1D2] bg-[#FFFCF8] px-4 py-2 text-xs font-semibold text-[#574E45]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#C84E10]" aria-hidden="true" />
                  <span>Loading more dishes…</span>
                </div>
              ) : (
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
              )}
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
