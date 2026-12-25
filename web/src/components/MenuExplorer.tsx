"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  LayoutGrid,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Star,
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
  popular: "Featured",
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

const CATEGORY_PREVIEW_IMAGES: Record<string, string> = {
  biryani: "/images/categories/biryani.webp",
  curries: "/images/categories/curries.webp",
  "roti-naans": "/images/categories/roti-naans.webp",
  kababs: "/images/categories/kababs.webp",
  starters: "/images/categories/starters.webp",
  "fried-chicken": "/images/categories/fried-chicken.webp",
  noodles: "/images/categories/noodles.webp",
  "fried-rice": "/images/categories/fried-rice.webp",
  burgers: "/images/categories/burgers.webp",
  beverages: "/images/categories/beverages.webp",
};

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
  const [quantities, setQuantities] = useState<Record<string, number>>({});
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

  const activeCategoryLabel =
    selectedCat === "all"
      ? "All Items"
      : scopedCategories.find((c) => c.id === selectedCat)?.label || "Items";

  const getQty = (id: string) => quantities[id] ?? 1;

  const setQty = (id: string, next: number) => {
    setQuantities((prev) => ({
      ...prev,
      [id]: Math.max(1, Math.min(20, next)),
    }));
  };

  const handleAdd = (item: MenuItem) => {
    const qty = getQty(item.id);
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
        qty,
        variant.multiplier
      );
    } else {
      added = addItem(item, qty);
    }
    if (!added) return;
    setAddedId(item.id);
    setQuantities((prev) => ({ ...prev, [item.id]: 1 }));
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
      {/* Visual Horizontal Category Card Strip */}
      {!compact && !defaultCategory && scopedCategories.length > 1 && (
        <div
          role="tablist"
          aria-label="Menu categories"
          className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCat === "all"}
            onClick={() => setSelectedCat("all")}
            className={`flex min-w-[116px] shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-center transition ${
              selectedCat === "all"
                ? "border-[#D95B16] bg-[#FDEEE2] shadow-[0_6px_18px_rgba(217,91,22,0.14)]"
                : "border-[#EFE3D7] bg-white hover:border-[#D95B16]/50"
            }`}
          >
            <LayoutGrid
              className="h-7 w-7 text-[#D95B16]"
              aria-hidden="true"
            />
            <span className="text-xs font-bold text-[#2A1810]">All Items</span>
          </button>

          {scopedCategories.map((cat) => {
            const active = selectedCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCat(cat.id)}
                className={`flex min-w-[120px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-center transition ${
                  active
                    ? "border-[#D95B16] bg-[#FDEEE2] shadow-[0_6px_18px_rgba(217,91,22,0.14)]"
                    : "border-[#EFE3D7] bg-white hover:border-[#D95B16]/50"
                }`}
              >
                <div className="h-11 w-14 overflow-hidden rounded-lg bg-[#FDF7F0]">
                  <img
                    src={
                      CATEGORY_PREVIEW_IMAGES[cat.id] ||
                      "/images/categories/biryani.webp"
                    }
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </div>
                <span className="whitespace-nowrap text-xs font-bold text-[#2A1810]">
                  {cat.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Toolbar: Count + Search + Filter + Sort */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-baseline gap-2">
          <h2 className="font-serif text-2xl font-bold text-[#2A1810]">
            {activeCategoryLabel}
          </h2>
          <span className="text-sm font-semibold text-[#6B5A50] tabular-nums">
            ({filteredItems.length})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative min-w-[220px] flex-1 sm:w-72 sm:flex-none">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A685E]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for biryanis, curries, starters..."
              aria-label="Search menu items"
              className="h-10 w-full rounded-full border border-[#E5D5C5] bg-white pl-10 pr-4 text-sm text-[#2A1810] placeholder:text-[#8E7D73] focus:border-[#D95B16] focus:outline-none"
            />
          </div>

          {/* Filter Dropdown */}
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              onClick={() => {
                setFilterOpen((v) => !v);
                setSortOpen(false);
              }}
              aria-expanded={filterOpen}
              className="relative inline-flex h-10 items-center gap-2 rounded-full border border-[#E5D5C5] bg-white px-4 text-xs font-bold text-[#2A1810] transition hover:border-[#D95B16]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D95B16] px-1 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {filterOpen && (
              <div className="absolute right-0 z-30 mt-2 w-60 space-y-3 rounded-2xl border border-[#EFE3D7] bg-white p-4 shadow-xl">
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
                    Featured items only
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
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E5D5C5] bg-white px-4 text-xs font-bold text-[#2A1810] transition hover:border-[#D95B16]"
            >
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
        <div className="flex flex-wrap items-center gap-2">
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
              Featured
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

      {/* 4-Column Product Card Grid */}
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
            className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#C84E10] px-5 text-xs font-bold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {filteredItems.map((item) => {
            const isAdded = addedId === item.id;
            const qty = getQty(item.id);
            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#EFE3D7] bg-white shadow-[0_6px_22px_rgba(42,24,16,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D95B16]/40 hover:shadow-[0_12px_28px_rgba(42,24,16,0.09)]"
              >
                {/* Product Image Area (opens Product Detail Modal) */}
                <button
                  type="button"
                  onClick={() => setActiveItem(item)}
                  aria-label={`View details for ${item.name}`}
                  className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#FDF7F0] text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#C84E10]"
                >
                  <img
                    src={getMenuItemImage(item)}
                    alt={item.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />

                  {item.featured && (
                    <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#FBE7C6] px-2.5 py-0.5 text-[11px] font-bold text-[#8A4A0B] shadow-xs">
                      <Star className="h-3 w-3 fill-[#D95B16] text-[#D95B16]" />
                      Featured
                    </span>
                  )}

                  {!item.available && (
                    <span className="absolute right-2.5 top-2.5 rounded-full bg-[#2A1810]/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                      Unavailable
                    </span>
                  )}

                  <span
                    aria-label={
                      item.dietary === "veg"
                        ? "Vegetarian"
                        : "Non-vegetarian"
                    }
                    className={`absolute bottom-2.5 left-2.5 inline-flex h-4 w-4 items-center justify-center rounded-[3px] border bg-white/95 ${
                      item.dietary === "veg"
                        ? "border-leaf"
                        : "border-maroon"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        item.dietary === "veg" ? "bg-leaf" : "bg-maroon"
                      }`}
                    />
                  </span>
                </button>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <button
                      type="button"
                      onClick={() => setActiveItem(item)}
                      className="line-clamp-1 w-full cursor-pointer text-left text-sm font-bold text-[#2A1810] transition hover:text-[#C84E10] sm:text-[15px]"
                      title={item.name}
                    >
                      {item.name}
                    </button>
                    <p className="mt-1 text-sm font-bold text-[#2A1810] tabular-nums">
                      {(() => {
                        const variants = getItemVariants(item);
                        const defaultIdx =
                          variants.length > 0
                            ? Math.max(
                                0,
                                variants.findIndex((v) => v.multiplier === 1)
                              )
                            : 0;
                        const activeVariant =
                          variants.length > 0
                            ? variants[packIdxById[item.id] ?? defaultIdx] ??
                              variants[0]
                            : null;
                        const displayRate = activeVariant
                          ? getVariantPrice(item, activeVariant)
                          : item.activeOffer && item.activeOffer.discountInr > 0
                            ? item.activeOffer.sellingPrice
                            : item.rate;
                        const displayUnit = activeVariant
                          ? activeVariant.label
                          : item.unit;
                        const showOffer =
                          !activeVariant &&
                          Boolean(item.activeOffer && item.activeOffer.discountInr > 0);
                        return displayRate !== null ? (
                          <span className="inline-flex flex-wrap items-baseline gap-1.5">
                            <span>₹{displayRate}</span>
                            {showOffer && item.activeOffer && (
                              <>
                                <span className="text-xs font-semibold text-[#8A786D] line-through">
                                  ₹{item.activeOffer.originalPrice}
                                </span>
                                <span className="rounded-full bg-[#FDE047] px-2 py-0.5 text-[10px] font-bold text-[#3D2206]">
                                  {item.activeOffer.offerLabel}
                                </span>
                              </>
                            )}
                            <span className="text-xs font-medium text-[#7A685E]">
                              / {displayUnit}
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-[#6B5A50]">
                            {formatMenuItemRate(item)}
                          </span>
                        );
                      })()}
                    </p>

                    {getItemVariants(item).length > 0 && (
                      <div
                        role="group"
                        aria-label={`Select pack weight for ${item.name}`}
                        className="mt-2 grid grid-cols-3 gap-1"
                      >
                        {getItemVariants(item).map((variant, idx, arr) => {
                          const defaultIdx = Math.max(
                            0,
                            arr.findIndex((v) => v.multiplier === 1)
                          );
                          const selected =
                            (packIdxById[item.id] ?? defaultIdx) === idx;
                          return (
                            <button
                              key={variant.label}
                              type="button"
                              onClick={() =>
                                setPackIdxById((prev) => ({
                                  ...prev,
                                  [item.id]: idx,
                                }))
                              }
                              className={`rounded-md border py-1 text-[10px] font-bold transition ${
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

                  {/* Stepper + Add to Cart */}
                  <div className="mt-3 flex items-center gap-1.5">
                    <div className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[#E5D5C5] bg-[#FDF7F0]">
                      <button
                        type="button"
                        disabled={!item.available}
                        onClick={() => setQty(item.id, qty - 1)}
                        aria-label={`Decrease quantity for ${item.name}`}
                        className="px-1.5 text-[#2A1810] hover:text-[#C84E10] disabled:opacity-40"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-4 text-center text-xs font-bold tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={!item.available}
                        onClick={() => setQty(item.id, qty + 1)}
                        aria-label={`Increase quantity for ${item.name}`}
                        className="px-1.5 text-[#2A1810] hover:text-[#C84E10] disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!item.available}
                      onClick={() => handleAdd(item)}
                      className={`inline-flex h-8 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-45 ${
                        isAdded
                          ? "bg-leaf"
                          : "bg-[#C84E10] hover:bg-[#A93F0A]"
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check className="h-3.5 w-3.5 shrink-0" />
                          Added
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
                          <span className="xl:inline hidden">Add to Cart</span>
                          <span className="xl:hidden">Add</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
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
