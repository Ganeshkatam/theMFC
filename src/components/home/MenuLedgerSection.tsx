"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { gsap, useGSAP } from "@/lib/gsap";
import type {
  DietaryType,
  MenuCategory,
  MenuCategoryId,
  MenuItem,
} from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { useCart } from "@/components/CartContext";

export function MenuLedgerSection({
  categories,
  items,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [activeCategory, setActiveCategory] = useState<MenuCategoryId | "all">("all");
  const [dietFilter, setDietFilter] = useState<"all" | DietaryType>("all");
  const { entries, addItem, updateQty, openCart } = useCart();

  const qtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) map.set(e.item.id, e.quantity);
    return map;
  }, [entries]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (activeCategory !== "all" && item.category !== activeCategory) {
        return false;
      }
      if (dietFilter !== "all" && item.dietary !== dietFilter) return false;
      return true;
    });
  }, [items, activeCategory, dietFilter]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".menu-card", {
          opacity: 0,
          y: 10,
          duration: 0.25,
          stagger: 0.025,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
      });
    },
    {
      scope: gridRef,
      dependencies: [activeCategory, dietFilter],
      revertOnUpdate: true,
    }
  );

  return (
    <section id="menu-ledger" className="border-b border-border-warm bg-white py-12 sm:py-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Header & Diet Filter */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              Order Online or Pickup
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-charcoal sm:text-3xl">
              Explore Our Menu
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "All Items" },
                { id: "veg", label: "Veg Only" },
                { id: "non-veg", label: "Non-Veg" },
              ] as const
            ).map((pill) => {
              const selected = dietFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setDietFilter(pill.id)}
                  className={`min-h-[36px] rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors ${
                    selected
                      ? "border-maroon bg-maroon text-white"
                      : "border-border-warm bg-white text-grey hover:border-charcoal/40 hover:text-charcoal"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Menu categories"
          className="mt-6 flex gap-2 overflow-x-auto pb-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === "all"}
            onClick={() => setActiveCategory("all")}
            className={`shrink-0 min-h-[40px] rounded-[10px] px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              activeCategory === "all"
                ? "bg-charcoal text-white"
                : "border border-border-warm bg-gray-50 text-grey hover:text-charcoal"
            }`}
          >
            All ({items.length})
          </button>
          {categories.map((cat) => {
            const isSelected = cat.id === activeCategory;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 min-h-[40px] rounded-[10px] px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  isSelected
                    ? "bg-charcoal text-white"
                    : "border border-border-warm bg-gray-50 text-grey hover:text-charcoal"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Compact Food-Ordering Card Grid */}
        <div
          ref={gridRef}
          className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {filteredItems.map((item) => {
            const qty = qtyMap.get(item.id) ?? 0;
            return (
              <article
                key={item.id}
                className="menu-card mfc-card-shadow flex flex-col justify-between rounded-[14px] border border-border-warm bg-white p-4 transition-all duration-200 hover:border-gold/70"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        aria-label={
                          item.dietary === "veg"
                            ? "Vegetarian"
                            : "Non-vegetarian"
                        }
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border ${
                          item.dietary === "veg"
                            ? "border-deep-green"
                            : "border-maroon"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            item.dietary === "veg"
                              ? "bg-deep-green"
                              : "bg-maroon"
                          }`}
                        />
                      </span>
                      <span className="text-[11px] font-medium uppercase tracking-wide text-grey">
                        {item.floor === "ground" ? "Sweets & Bakery" : "Food Court"}
                      </span>
                    </div>

                    {!item.available && (
                      <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-grey">
                        Sold Out
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 text-base font-bold text-charcoal">
                    {item.name}
                  </h3>
                  {item.note && (
                    <p className="mt-1 text-xs leading-relaxed text-grey">
                      {item.note}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
                  <span className="text-sm font-bold text-charcoal tabular-nums">
                    {formatMenuItemRate(item)}
                  </span>

                  {qty > 0 ? (
                    <div className="inline-flex h-9 items-center rounded-[10px] border border-maroon bg-maroon text-white">
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, qty - 1)}
                        aria-label={`Decrease ${item.name} quantity`}
                        className="px-2.5 py-1 hover:bg-maroon-deep rounded-l-[9px]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-6 text-center text-xs font-bold tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, qty + 1)}
                        aria-label={`Increase ${item.name} quantity`}
                        className="px-2.5 py-1 hover:bg-maroon-deep rounded-r-[9px]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!item.available}
                      onClick={() => addItem(item)}
                      className="inline-flex h-9 items-center gap-1 rounded-[10px] border border-maroon/25 bg-parchment px-3.5 text-xs font-bold text-maroon transition-colors hover:bg-maroon hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add to Cart
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Footer Strip */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border-warm bg-gray-50 px-5 py-3.5">
          <p className="text-xs text-grey">
            Items marked &ldquo;In-store rate&rdquo; are confirmed directly at our counters without guessed aggregator markups.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openCart}
              className="text-xs font-semibold text-maroon hover:underline"
            >
              Open Cart
            </button>
            <Link
              href="/menu"
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-charcoal px-4 py-2 text-xs font-semibold text-white hover:bg-maroon"
            >
              Full Menu &amp; Search
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
