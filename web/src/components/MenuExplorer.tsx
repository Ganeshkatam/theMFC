"use client";

import React, { useMemo, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import type {
  DietaryType,
  FloorType,
  MenuCategory,
  MenuCategoryId,
  MenuItem,
} from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { getMenuItemImage } from "@/lib/images";
import { useCart } from "./CartContext";

export function MenuExplorer({
  categories,
  items,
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
  const [query, setQuery] = useState("");
  const [floor, setFloor] = useState<"all" | FloorType>(defaultFloor);
  const [diet, setDiet] = useState<"all" | DietaryType>("all");
  const [addedId, setAddedId] = useState<string | null>(null);
  const { addItem } = useCart();

  const visibleCategories = useMemo(() => {
    return categories.filter((c) => {
      if (defaultCategory && c.id !== defaultCategory) return false;
      if (floor !== "all" && c.floor !== floor) return false;
      return true;
    });
  }, [categories, floor, defaultCategory]);

  const filteredByCat = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleCategories
      .map((cat) => ({
        category: cat,
        items: items.filter((item) => {
          if (item.category !== cat.id) return false;
          if (diet !== "all" && item.dietary !== diet) return false;
          if (q && !item.name.toLowerCase().includes(q) && !(item.note ?? "").toLowerCase().includes(q)) {
            return false;
          }
          return true;
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [visibleCategories, items, diet, query]);

  const handleAdd = (item: MenuItem) => {
    addItem(item);
    setAddedId(item.id);
    setTimeout(() => setAddedId((p) => (p === item.id ? null : p)), 1000);
  };

  return (
    <div className="space-y-6">
      {/* Filter Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-espresso/15 bg-parchment/60 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cocoa" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sweets, biryani, namkeen, cakes..."
            aria-label="Search menu items"
            className="w-full rounded-full border border-espresso/15 bg-ivory py-2 pl-10 pr-4 text-sm text-espresso placeholder:text-cocoa/60 focus:border-maroon focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!compact && !defaultCategory && (
            <div className="inline-flex rounded-full border border-espresso/15 bg-ivory p-0.5 text-xs font-semibold">
              {(
                [
                  { id: "all", label: "All Floors" },
                  { id: "ground", label: "Ground (Sweets/Bakery)" },
                  { id: "first", label: "First (Dining)" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFloor(f.id)}
                  className={`rounded-full px-3 py-1.5 transition-colors ${
                    floor === f.id
                      ? "bg-espresso text-ivory"
                      : "text-cocoa hover:text-espresso"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          <div className="inline-flex rounded-full border border-espresso/15 bg-ivory p-0.5 text-xs font-semibold">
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
                className={`rounded-full px-3 py-1.5 transition-colors ${
                  diet === d.id
                    ? "bg-maroon text-ivory"
                    : "text-cocoa hover:text-espresso"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Category Jump Pills (especially handy in QR mode) */}
      {filteredByCat.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {filteredByCat.map(({ category }) => (
            <a
              key={category.id}
              href={`#cat-${category.id}`}
              className="shrink-0 rounded-full border border-espresso/15 bg-parchment px-3.5 py-1.5 text-xs font-semibold text-espresso hover:border-maroon hover:text-maroon"
            >
              {category.label}
            </a>
          ))}
        </div>
      )}

      {/* Grouped Ledger */}
      {filteredByCat.length === 0 ? (
        <div className="rounded-2xl border border-espresso/15 bg-parchment/40 p-10 text-center text-sm text-cocoa">
          No menu items matched your search or filter.
        </div>
      ) : (
        <div className="space-y-8">
          {filteredByCat.map(({ category, items: catItems }) => (
            <section
              key={category.id}
              id={`cat-${category.id}`}
              className="scroll-mt-24 rounded-2xl border border-espresso/15 bg-parchment/40 p-5 sm:p-6"
            >
              <div className="mb-4 border-b border-espresso/10 pb-3">
                <h2 className="font-serif text-2xl font-semibold text-espresso">
                  {category.label}
                </h2>
                <p className="text-xs text-cocoa">{category.subtitle}</p>
              </div>

              <ul className="divide-y divide-espresso/10">
                {catItems.map((item) => {
                  const isAdded = addedId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border-warm bg-white p-1">
                          <img
                            src={getMenuItemImage(item)}
                            alt={item.name}
                            width={48}
                            height={48}
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              aria-label={
                                item.dietary === "veg" ? "Vegetarian" : "Non-vegetarian"
                              }
                              className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border ${
                                item.dietary === "veg" ? "border-leaf" : "border-maroon"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  item.dietary === "veg" ? "bg-leaf" : "bg-maroon"
                                }`}
                              />
                            </span>
                            <span className="truncate text-sm font-semibold text-espresso sm:text-base">
                              {item.name}
                            </span>
                            {!item.available && (
                              <span className="rounded-full bg-espresso/10 px-2 py-0.5 text-[11px] font-medium text-cocoa">
                                Unavailable
                              </span>
                            )}
                          </div>
                          {item.note && (
                            <p className="mt-0.5 pl-5 text-xs text-cocoa">{item.note}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <span className="text-xs font-semibold text-espresso tabular-nums sm:text-sm">
                          {formatMenuItemRate(item)}
                        </span>
                        <button
                          type="button"
                          disabled={!item.available}
                          onClick={() => handleAdd(item)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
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
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
