"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Plus } from "lucide-react";
import { gsap, useGSAP } from "@/lib/gsap";
import type { DietaryType, MenuCategory, MenuCategoryId, MenuItem } from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { useCart } from "@/components/CartContext";

export function MenuLedgerSection({
  categories,
  items,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
}) {
  const ledgerRef = useRef<HTMLDivElement>(null);
  const [activeCategory, setActiveCategory] = useState<MenuCategoryId>("sweets");
  const [dietFilter, setDietFilter] = useState<"all" | DietaryType>("all");
  const [addedId, setAddedId] = useState<string | null>(null);
  const { addItem, openCart } = useCart();

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".ledger-row", {
          opacity: 0,
          y: 8,
          duration: 0.24,
          stagger: 0.03,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
      });
    },
    {
      scope: ledgerRef,
      dependencies: [activeCategory, dietFilter],
      revertOnUpdate: true,
    }
  );

  const currentCategory = categories.find((c) => c.id === activeCategory);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (item.category !== activeCategory) return false;
      if (dietFilter !== "all" && item.dietary !== dietFilter) return false;
      return true;
    });
  }, [items, activeCategory, dietFilter]);

  const handleAdd = (item: MenuItem) => {
    addItem(item);
    setAddedId(item.id);
    setTimeout(() => setAddedId((prev) => (prev === item.id ? null : prev)), 1100);
  };

  return (
    <section id="menu-ledger" className="border-b border-border-warm bg-ivory py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-maroon">
              Signature Menu Ledger
            </p>
            <h2 className="mt-1.5 font-serif text-3xl font-semibold text-espresso sm:text-4xl">
              From the Sweet Counter &amp; Kitchen
            </h2>
          </div>

          {/* Dietary Filter Pills */}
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
                  className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    selected
                      ? "border-maroon bg-maroon text-ivory"
                      : "border-border-warm bg-surface text-cocoa hover:border-espresso/40"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Horizontal Scrollable Category Tabs */}
        <div
          role="tablist"
          aria-label="Menu categories"
          className="mt-8 flex gap-2 overflow-x-auto pb-2"
        >
          {categories.map((cat) => {
            const isSelected = cat.id === activeCategory;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveCategory(cat.id)}
                className={`relative shrink-0 min-h-[44px] rounded-[8px] px-4 py-2 text-sm font-medium transition-colors duration-200 ${
                  isSelected
                    ? "bg-maroon text-cream"
                    : "border border-border-warm bg-surface text-grey hover:text-charcoal"
                }`}
              >
                <span className="relative z-10">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Ledger Frame */}
        <div
          ref={ledgerRef}
          className="mt-5 rounded-[16px] border border-border-warm bg-surface p-6 shadow-xs sm:p-8"
        >
          <div className="mb-6 flex flex-col gap-2 border-b border-border-warm pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-serif text-2xl font-semibold text-espresso">
                {currentCategory?.label}
              </h3>
              <p className="mt-0.5 text-xs text-cocoa">{currentCategory?.subtitle}</p>
            </div>
            <span className="text-xs font-medium text-cocoa">
              {filteredItems.length}{" "}
              {filteredItems.length === 1 ? "item" : "items"}
            </span>
          </div>

          {filteredItems.length === 0 ? (
            <p className="py-8 text-center text-sm text-cocoa">
              No items match this dietary filter in {currentCategory?.label}.
            </p>
          ) : (
            <ul className="divide-y divide-espresso/10">
              {filteredItems.map((item) => {
                const isAdded = addedId === item.id;
                return (
                  <li
                    key={item.id}
                    className="ledger-row flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2.5">
                        <span
                          aria-label={item.dietary === "veg" ? "Vegetarian" : "Non-vegetarian"}
                          className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-xs border ${
                            item.dietary === "veg" ? "border-leaf" : "border-maroon"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              item.dietary === "veg" ? "bg-leaf" : "bg-maroon"
                            }`}
                          />
                        </span>
                        <span className="text-base font-semibold text-espresso">
                          {item.name}
                        </span>
                        {!item.available && (
                          <span className="rounded-full bg-espresso/10 px-2 py-0.5 text-[11px] font-medium text-cocoa">
                            Unavailable today
                          </span>
                        )}
                      </div>
                      {item.note && (
                        <p className="mt-1 pl-6 text-xs text-cocoa">{item.note}</p>
                      )}
                    </div>

                    {/* Dotted Ledger Connector on Desktop */}
                    <div
                      aria-hidden="true"
                      className="hidden flex-1 border-b border-dotted border-espresso/20 mx-4 lg:block"
                    />

                    <div className="flex items-center justify-between gap-4 pl-6 sm:justify-end sm:pl-0">
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          item.rate !== null ? "text-espresso" : "text-cocoa"
                        }`}
                      >
                        {formatMenuItemRate(item)}
                      </span>

                      <button
                        type="button"
                        disabled={!item.available}
                        onClick={() => handleAdd(item)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                          isAdded
                            ? "border-leaf bg-leaf text-ivory"
                            : "border-maroon/30 bg-ivory text-maroon hover:bg-maroon hover:text-ivory"
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Added
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            Add
                          </>
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Ledger Footer Actions */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-espresso/10 pt-5">
            <p className="text-xs text-cocoa">
              Prices marked &ldquo;In-store rate&rdquo; are confirmed directly at the counter—never guessed from aggregator markups.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={openCart}
                className="text-xs font-semibold text-maroon hover:underline"
              >
                Open Takeaway Drawer
              </button>
              <Link
                href="/menu"
                className="inline-flex items-center gap-1.5 rounded-full bg-espresso px-4 py-2 text-xs font-semibold text-ivory hover:bg-maroon"
              >
                Full Menu &amp; Search
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
