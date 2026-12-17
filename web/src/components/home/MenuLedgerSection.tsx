"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import type { MenuCategory, MenuItem } from "@/lib/types";
import { useCart } from "@/components/CartContext";
import { formatMenuItemRate } from "@/lib/format";

interface MenuLedgerSectionProps {
  categories: MenuCategory[];
  items: MenuItem[];
}

type QuickFilter = "all" | "veg" | "non-veg" | "under_250" | "featured";

const CATEGORY_THUMBNAILS: Record<string, string> = {
  sweets: "/images/gulab-jamun.webp",
  namkeen: "/images/snacks.webp",
  bakery: "/images/fullcake.webp",
  biryani: "/images/biryaniplate.webp",
  "north-indian": "/images/dish.webp",
  "fast-food": "/images/combo.webp",
};

export function MenuLedgerSection({ categories, items }: MenuLedgerSectionProps) {
  const { addItem } = useCart();
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (activeCategory !== "all" && item.category !== activeCategory) return false;
      if (quickFilter === "veg" && item.dietary !== "veg") return false;
      if (quickFilter === "non-veg" && item.dietary !== "non-veg") return false;
      if (quickFilter === "featured" && !item.featured) return false;
      if (quickFilter === "under_250" && (item.rate === null || item.rate >= 250)) {
        return false;
      }
      return true;
    });
  }, [items, activeCategory, quickFilter]);

  const displayedItems = filteredItems.slice(0, 12);

  return (
    <section id="menu" className="border-b border-border-warm bg-white py-12 sm:py-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-charcoal sm:text-3xl">
              Trending &amp; Menu Picks
            </h2>
            <p className="mt-1 text-sm text-grey">
              Live availability and confirmed rates from our catalog.
            </p>
          </div>

          <Link
            href="/menu"
            className="rounded-full border border-border-warm bg-surface px-4 py-2 text-xs font-bold text-charcoal transition hover:border-saffron/40 hover:text-saffron"
          >
            Browse All ({items.length})
          </Link>
        </div>

        {/* Category Pills */}
        <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveCategory("all")}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
              activeCategory === "all"
                ? "bg-saffron text-white"
                : "bg-surface text-charcoal hover:bg-border-warm/50"
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                activeCategory === cat.id
                  ? "bg-saffron text-white"
                  : "bg-surface text-charcoal hover:bg-border-warm/50"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Quick Narrowing Filters */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "All" },
              { id: "veg", label: "Veg Only" },
              { id: "non-veg", label: "Non-Veg" },
              { id: "featured", label: "Featured" },
              { id: "under_250", label: "Under ₹250" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setQuickFilter(f.id)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                quickFilter === f.id
                  ? "border-saffron bg-saffron/10 text-saffron-deep"
                  : "border-border-warm bg-white text-grey hover:text-charcoal"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* 4-Column Product Grid */}
        {displayedItems.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-border-warm bg-surface px-6 py-10 text-center">
            <p className="text-sm font-bold text-charcoal">No matching items</p>
            <p className="mt-1 text-xs text-grey">
              Try another category or reset your quick filters.
            </p>
          </div>
        ) : (
          <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {displayedItems.map((item) => {
              const thumb =
                CATEGORY_THUMBNAILS[item.category] || "/images/sweet.webp";
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-border-warm bg-white p-4 shadow-xs transition hover:border-saffron/40 hover:shadow-md"
                >
                  <div>
                    <div className="relative flex h-40 items-center justify-center rounded-xl bg-surface p-3">
                      <img
                        src={thumb}
                        alt={item.name}
                        width={160}
                        height={130}
                        className="h-32 w-auto object-contain"
                      />
                      <span
                        className={`absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold shadow-xs ${
                          item.dietary === "veg" ? "text-success" : "text-error"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.dietary === "veg" ? "bg-success" : "bg-error"
                          }`}
                        />
                        {item.dietary === "veg" ? "Veg" : "Non-Veg"}
                      </span>
                      {item.featured && (
                        <span className="absolute right-2.5 top-2.5 rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Signature
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 text-base font-bold text-charcoal">
                      {item.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-grey">
                      {item.note || `${item.floor === "ground" ? "Ground Floor" : "First Floor"} · ${item.unit}`}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border-warm pt-3">
                    <span className="text-sm font-extrabold tabular-nums text-charcoal">
                      {formatMenuItemRate(item)}
                    </span>

                    {item.available ? (
                      <button
                        type="button"
                        onClick={() => addItem(item)}
                        className="inline-flex items-center gap-1 rounded-full bg-saffron px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-saffron-deep"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add
                      </button>
                    ) : (
                      <span className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-grey">
                        Sold Out
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
