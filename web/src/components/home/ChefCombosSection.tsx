"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Minus, Plus, Sparkles } from "lucide-react";
import type { MenuItem } from "@/lib/types";
import { filterV1RestaurantMenu } from "@/lib/v1Scope";
import { getMenuItemImage } from "@/lib/images";
import { formatMenuItemRate } from "@/lib/format";
import { useCart } from "@/components/CartContext";
import { usePatchedMenuItems } from "@/components/CataloguePatchContext";

export function ChefCombosSection({ items: rawItems }: { items: MenuItem[] }) {
  const items = usePatchedMenuItems(rawItems);
  const { entries, addItem, updateQty } = useCart();

  const combos = useMemo(() => {
    const safe = filterV1RestaurantMenu(items);
    return safe
      .filter((item) => Boolean(item.isChefCombo))
      .sort(
        (a, b) =>
          (a.comboSortOrder ?? Number.MAX_SAFE_INTEGER) -
          (b.comboSortOrder ?? Number.MAX_SAFE_INTEGER)
      );
  }, [items]);

  if (combos.length === 0) return null;

  const getQty = (id: string) =>
    entries.find((e) => e.item.id === id)?.quantity ?? 0;

  return (
    <section
      id="combos"
      aria-label="Chef's Recommendations and Meal Combos"
      className="bg-charcoal py-14 text-white sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-turmeric-soft" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-turmeric-soft sm:text-xs">
                Chef&apos;s Picks &amp; Sharing Packs
              </span>
            </div>
            <h2 className="mt-2 font-serif text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Chef&apos;s Recommendations &amp; Meal Combos
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/80 sm:text-[15px]">
              Generous family biryani buckets, crispy fried-chicken packs, and MFC special sharing platters prepared fresh for groups.
            </p>
          </div>
          <Link
            href="/menu"
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-bold text-white transition hover:border-saffron hover:bg-saffron"
          >
            View Full Menu
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {combos.map((item) => {
            const qty = getQty(item.id);
            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-white/5 backdrop-blur-xs"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-black/50">
                  <img
                    src={getMenuItemImage(item)}
                    alt={item.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-saffron px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-white">
                    Sharing Pack
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <h3 className="font-serif text-lg font-bold leading-snug text-white">
                    {item.name}
                  </h3>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-base font-extrabold text-turmeric-soft tabular-nums">
                      {formatMenuItemRate(item)}
                    </span>
                    {!item.available ? (
                      <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/70">
                        Sold Out
                      </span>
                    ) : qty > 0 ? (
                      <div className="inline-flex items-center gap-2 rounded-full bg-white px-2 py-1 text-xs font-bold text-charcoal">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${item.name}`}
                          onClick={() => updateQty(item.id, qty - 1)}
                          className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-[#FFF0E5]"
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <span className="min-w-[14px] text-center tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${item.name}`}
                          onClick={() => updateQty(item.id, qty + 1)}
                          className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-[#FFF0E5]"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addItem(item)}
                        className="inline-flex items-center gap-1 rounded-full bg-saffron px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-saffron-deep"
                      >
                        Add
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
