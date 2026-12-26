"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  Beef,
  Check,
  ChefHat,
  ChevronDown,
  Drumstick,
  Flame,
  LayoutGrid,
  Leaf,
  Plus,
  Sandwich,
  Search,
  Soup,
  Star,
  Utensils,
  UtensilsCrossed,
  Wheat,
  X,
} from "lucide-react";
import type {
  DietaryType,
  FloorType,
  MenuCategory,
  MenuCategoryId,
  MenuItem,
} from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { getMenuItemImage } from "@/lib/images";
import {
  filterV1RestaurantCategories,
  filterV1RestaurantMenu,
} from "@/lib/v1Scope";
import { useCart } from "./CartContext";
import { usePatchedMenuItems } from "./CataloguePatchContext";
import { ProductDetailModal } from "./ProductDetailModal";

type SortMode = "popular" | "price-asc" | "price-desc" | "name-asc";

const SORT_LABELS: Record<SortMode, string> = {
  popular: "Popular",
  "price-asc": "Price: Low to High",
  "price-desc": "Price: High to Low",
  "name-asc": "Name: A–Z",
};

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
};

const DIET_LABELS: Record<"all" | DietaryType, string> = {
  all: "All",
  veg: "Veg",
  "non-veg": "Non-Veg",
};

function MenuDishCard({
  item,
  isAdded,
  selectedVariantIdx,
  onSelectVariant,
  onOpenDetail,
  onAdd,
  eager = false,
}: {
  item: MenuItem;
  isAdded: boolean;
  selectedVariantIdx: number | undefined;
  onSelectVariant: (idx: number) => void;
  onOpenDetail: () => void;
  onAdd: () => void;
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
  const displayRate = activeVariant
    ? getVariantPrice(item, activeVariant)
    : item.activeOffer && item.activeOffer.discountInr > 0
      ? item.activeOffer.sellingPrice
      : item.rate;
  const showOffer =
    !activeVariant &&
    Boolean(item.activeOffer && item.activeOffer.discountInr > 0);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[16px] border border-[#EFE1D2] bg-[#FFFCF8] p-1.5 shadow-[0_6px_20px_rgba(42,24,16,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D95B16]/45 hover:shadow-[0_12px_28px_rgba(42,24,16,0.08)] sm:rounded-[20px] sm:p-2.5">
      {/* Product Photo */}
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

        {item.featured && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#FBE7C6]/95 px-2 py-0.5 text-[10.5px] font-bold text-[#8A4A0B] shadow-2xs">
            <Star className="h-2.5 w-2.5 fill-[#D95B16] text-[#D95B16]" aria-hidden="true" />
            Popular
          </span>
        )}

        {!item.available && (
          <span className="absolute right-2 top-2 rounded-full bg-[#2A1810]/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Sold Out
          </span>
        )}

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

      {/* Card Body */}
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
                return (
                  <button
                    key={variant.label}
                    type="button"
                    onClick={() => onSelectVariant(idx)}
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold transition ${
                      selected
                        ? "border-[#C84E10] bg-[#FDEEE2] text-[#C84E10]"
                        : "border-[#E5D5C5] bg-white text-[#6B5A50] hover:border-[#C84E10]/50"
                    }`}
                  >
                    {variant.shortLabel}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Price + Outlined Add + Pill */}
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
            ) : (
              <>
                Add
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export function MenuExplorer({
  categories,
  items: rawItems,
  defaultFloor = "all",
  defaultCategory,
  compact = false,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
  defaultFloor?: "all" | FloorType;
  defaultCategory?: MenuCategoryId;
  compact?: boolean;
}) {
  const items = usePatchedMenuItems(rawItems);
  const [query, setQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState<"all" | MenuCategoryId>(
    defaultCategory ?? "all"
  );
  const [diet, setDiet] = useState<"all" | DietaryType>("all");
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>("popular");
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [packIdxById, setPackIdxById] = useState<Record<string, number>>({});
  const [addedId, setAddedId] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);

  const filterRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  const { addItem } = useCart();

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const scopedCategories = useMemo(() => {
    return filterV1RestaurantCategories(categories).filter((c) => {
      if (defaultCategory && c.id !== defaultCategory) return false;
      if (defaultFloor !== "all" && c.floor !== defaultFloor) return false;
      return true;
    });
  }, [categories, defaultFloor, defaultCategory]);

  const scopedCatIds = useMemo(
    () => new Set(scopedCategories.map((c) => c.id)),
    [scopedCategories]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = filterV1RestaurantMenu(items).filter((item) => {
      if (!scopedCatIds.has(item.category)) return false;
      if (selectedCat !== "all" && item.category !== selectedCat) return false;
      if (diet !== "all" && item.dietary !== diet) return false;
      if (featuredOnly && !item.featured) return false;
      if (availableOnly && !item.available) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !(item.description ?? "").toLowerCase().includes(q) &&
        !(item.note ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "popular") {
        const featDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
        if (featDiff !== 0) return featDiff;
        return Number(Boolean(b.available)) - Number(Boolean(a.available));
      }
      if (sortBy === "price-asc") {
        const pa = a.rate ?? Number.MAX_SAFE_INTEGER;
        const pb = b.rate ?? Number.MAX_SAFE_INTEGER;
        return pa - pb;
      }
      if (sortBy === "price-desc") {
        const pa = a.rate ?? -1;
        const pb = b.rate ?? -1;
        return pb - pa;
      }
      return a.name.localeCompare(b.name);
    });
  }, [
    items,
    scopedCatIds,
    selectedCat,
    diet,
    featuredOnly,
    availableOnly,
    query,
    sortBy,
  ]);

  const activeFilterCount =
    (diet !== "all" ? 1 : 0) +
    (featuredOnly ? 1 : 0) +
    (availableOnly ? 1 : 0);

  const showGroupedSections =
    !compact &&
    !defaultCategory &&
    selectedCat === "all" &&
    query.trim() === "" &&
    activeFilterCount === 0;

  const groupedByCategory = useMemo(() => {
    if (!showGroupedSections) return [];
    return scopedCategories
      .map((category) => ({
        category,
        items: filteredItems.filter((item) => item.category === category.id),
      }))
      .filter((group) => group.items.length > 0);
  }, [showGroupedSections, scopedCategories, filteredItems]);

  const activeCategoryLabel =
    selectedCat === "all"
      ? "All Items"
      : scopedCategories.find((c) => c.id === selectedCat)?.label || "Items";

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
          : {
              ...item,
              unit: variant.label,
              rate: adjustedRate,
            },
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
    setDiet("all");
    setFeaturedOnly(false);
    setAvailableOnly(false);
    setQuery("");
  };

  return (
    <div className="space-y-6">
      {/* Mobile: Search/Diet/Sort above Category Pills; Desktop: Category Pills above Search/Diet/Sort */}
      <div className="flex flex-col gap-4 sm:gap-5">
        {/* Compact Horizontal Category Pill Strip */}
        {!compact && !defaultCategory && scopedCategories.length > 1 && (
          <div
            role="tablist"
            aria-label="Menu categories"
            className="no-scrollbar order-2 flex items-center gap-2.5 overflow-x-auto overscroll-x-contain pb-1 md:order-1"
          >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCat === "all"}
            onClick={() => setSelectedCat("all")}
            className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-5 text-[13.5px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84E10] ${
              selectedCat === "all"
                ? "border-[#C6470E] bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] text-white shadow-[0_6px_16px_rgba(184,59,11,0.22)]"
                : "border-[#E6D5C3] bg-[#FFFCF8] text-[#241309] hover:border-[#D95B16] hover:text-[#C84E10]"
            }`}
          >
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>All Items</span>
          </button>

          {scopedCategories.map((cat) => {
            const active = selectedCat === cat.id;
            const Icon = CATEGORY_ICONS[cat.id] || Utensils;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCat(cat.id)}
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
      )}

      {/* Search + Diet + Sort Pill Toolbar */}
      <div className="order-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between md:order-2">
        <div className="relative flex-1 sm:max-w-[440px]">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5A50]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dishes..."
            aria-label="Search menu items"
            className="h-11 w-full rounded-full border border-[#E5D5C5] bg-[#FFFCF8] pl-11 pr-4 text-sm text-[#241309] placeholder:text-[#8E7D73] focus:border-[#D95B16] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D95B16]/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Diet Dropdown Pill */}
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              onClick={() => {
                setFilterOpen((v) => !v);
                setSortOpen(false);
              }}
              aria-expanded={filterOpen}
              className="relative inline-flex h-11 items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-[#FFFCF8] px-4 text-xs font-bold text-[#241309] transition hover:border-[#D95B16]"
            >
              <Leaf className="h-3.5 w-3.5 text-[#5C4B40]" aria-hidden="true" />
              <span className="text-[#6B5A50]">Diet:</span>
              <span>{DIET_LABELS[diet]}</span>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {filterOpen && (
              <div className="absolute left-0 z-30 mt-2 w-60 space-y-3 rounded-2xl border border-[#EFE3D7] bg-white p-4 shadow-xl sm:left-auto sm:right-0">
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#7A685E]">
                    Dietary
                  </p>
                  <div className="flex gap-1.5">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "veg", label: "Veg" },
                        { id: "non-veg", label: "Non-Veg" },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDiet(d.id)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                          diet === d.id
                            ? "bg-[#C84E10] text-white"
                            : "bg-[#FDF7F0] text-[#4B3A32]"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-[#EFE3D7] pt-2.5 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-[#2A1810]">
                    <input
                      type="checkbox"
                      checked={featuredOnly}
                      onChange={(e) => setFeaturedOnly(e.target.checked)}
                      className="accent-[#C84E10]"
                    />
                    Popular items only
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-[#2A1810]">
                    <input
                      type="checkbox"
                      checked={availableOnly}
                      onChange={(e) => setAvailableOnly(e.target.checked)}
                      className="accent-[#C84E10]"
                    />
                    Available now only
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Sort Dropdown */}
          <div className="relative" ref={sortRef}>
            <button
              type="button"
              onClick={() => {
                setSortOpen((v) => !v);
                setFilterOpen(false);
              }}
              aria-expanded={sortOpen}
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-[#FFFCF8] px-4 text-xs font-bold text-[#241309] transition hover:border-[#D95B16]"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-[#6B5A50]" aria-hidden="true" />
              <span className="text-[#6B5A50]">Sort by:</span>
              <span>{SORT_LABELS[sortBy]}</span>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {sortOpen && (
              <div className="absolute right-0 z-30 mt-2 w-48 rounded-2xl border border-[#EFE3D7] bg-white p-1.5 shadow-xl">
                {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setSortBy(mode);
                      setSortOpen(false);
                    }}
                    className={`block w-full rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                      sortBy === mode
                        ? "bg-[#FDEEE2] text-[#C84E10]"
                        : "text-[#2A1810] hover:bg-[#FDF7F0]"
                    }`}
                  >
                    {SORT_LABELS[mode]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Filter Chips */}
      {(activeFilterCount > 0 || query.trim() !== "") && (
        <div className="order-3 flex flex-wrap items-center gap-2">
          {diet !== "all" && (
            <button
              type="button"
              onClick={() => setDiet("all")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
            >
              {diet === "veg" ? "Vegetarian" : "Non-Vegetarian"}
              <X className="h-3 w-3" />
            </button>
          )}
          {featuredOnly && (
            <button
              type="button"
              onClick={() => setFeaturedOnly(false)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
            >
              Popular
              <X className="h-3 w-3" />
            </button>
          )}
          {availableOnly && (
            <button
              type="button"
              onClick={() => setAvailableOnly(false)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-3 py-1 text-xs font-semibold text-[#2A1810]"
            >
              Available Only
              <X className="h-3 w-3" />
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

      {/* Results: Grouped Category Sections OR Flat Filtered Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-[#EFE3D7] bg-white p-12 text-center">
          <p className="font-serif text-xl font-bold text-[#2A1810]">
            No items match your filters
          </p>
          <p className="mt-1 text-sm text-[#6B5A50]">
            Try clearing your search or switching categories.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="mt-4 inline-flex h-10 items-center rounded-full bg-[#C84E10] px-6 text-xs font-bold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : showGroupedSections ? (
        <div className="space-y-10">
          {groupedByCategory.map(({ category, items: catItems }, groupIdx) => {
            const previewItems = catItems.slice(0, 5);
            return (
              <section
                key={category.id}
                aria-labelledby={`menu-cat-${category.id}`}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="h-7 w-1.5 rounded-full bg-[#D94F04]"
                    />
                    <h2
                      id={`menu-cat-${category.id}`}
                      className="font-serif text-[26px] font-bold leading-none text-[#241309] sm:text-[30px]"
                    >
                      {category.label}
                    </h2>
                  </div>

                  {catItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCat(category.id);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-[#C84E10] transition hover:underline"
                    >
                      <span>View All</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Horizontal swipe rail on mobile (~2 cards visible), crisp 5-col grid on desktop */}
                <div className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto overscroll-x-contain pb-1 sm:grid sm:grid-cols-2 sm:gap-3.5 sm:overflow-visible sm:pb-0 md:grid-cols-3 lg:grid-cols-5">
                  {previewItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="w-[46%] min-w-[158px] max-w-[196px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:max-w-none"
                    >
                      <MenuDishCard
                        item={item}
                        isAdded={addedId === item.id}
                        selectedVariantIdx={packIdxById[item.id]}
                        onSelectVariant={(idx) =>
                          setPackIdxById((prev) => ({ ...prev, [item.id]: idx }))
                        }
                        onOpenDetail={() => setActiveItem(item)}
                        onAdd={() => handleAdd(item)}
                        eager={groupIdx === 0 && idx < 5}
                      />
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="h-7 w-1.5 rounded-full bg-[#D94F04]" />
            <h2 className="font-serif text-[26px] font-bold leading-none text-[#241309] sm:text-[30px]">
              {activeCategoryLabel}
            </h2>
            <span className="text-sm font-semibold text-[#6B5A50] tabular-nums">
              ({filteredItems.length})
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
            {filteredItems.map((item) => (
              <MenuDishCard
                key={item.id}
                item={item}
                isAdded={addedId === item.id}
                selectedVariantIdx={packIdxById[item.id]}
                onSelectVariant={(idx) =>
                  setPackIdxById((prev) => ({ ...prev, [item.id]: idx }))
                }
                onOpenDetail={() => setActiveItem(item)}
                onAdd={() => handleAdd(item)}
              />
            ))}
          </div>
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
