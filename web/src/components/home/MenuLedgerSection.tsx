"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Minus, Plus, Star } from "lucide-react";
import type { MenuCategory, MenuItem } from "@/lib/types";
import { useCart } from "@/components/CartContext";
import { formatMenuItemRate } from "@/lib/format";
import { getMenuItemImage } from "@/lib/images";

interface MenuLedgerSectionProps {
  categories: MenuCategory[];
  items: MenuItem[];
}

export function MenuLedgerSection({ categories, items }: MenuLedgerSectionProps) {
  const { entries, addItem, updateQty } = useCart();
  const trackRef = useRef<HTMLDivElement>(null);
  const [activePage, setActivePage] = useState(0);

  const categoryLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.label);
    }
    return map;
  }, [categories]);

  const showcaseItems = useMemo(() => {
    const sorted = [...items].sort((a, b) => {
      const aScore =
        (a.available ? 4 : 0) +
        (a.featured ? 2 : 0) +
        (a.rate !== null ? 1 : 0);
      const bScore =
        (b.available ? 4 : 0) +
        (b.featured ? 2 : 0) +
        (b.rate !== null ? 1 : 0);
      return bScore - aScore;
    });

    // Avoid showing duplicated product photography in the horizontal showcase
    const picked: MenuItem[] = [];
    const seenImages = new Set<string>();
    for (const item of sorted) {
      const img = getMenuItemImage(item);
      if (seenImages.has(img)) continue;
      seenImages.add(img);
      picked.push(item);
      if (picked.length >= 9) break;
    }
    return picked;
  }, [items]);

  const totalPages = Math.max(1, Math.ceil(showcaseItems.length / 3));

  const scrollToPage = (pageIndex: number) => {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(totalPages - 1, pageIndex));
    setActivePage(clamped);
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior: "smooth",
    });
  };

  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(totalPages - 1, next));
    if (clamped !== activePage) {
      setActivePage(clamped);
    }
  };

  const handleTrackKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollToPage(activePage + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollToPage(activePage - 1);
    }
  };

  const getItemQuantity = (id: string) => {
    return entries.find((entry) => entry.item.id === id)?.quantity ?? 0;
  };

  return (
    <section
      id="menu"
      aria-label="Popular menu showcase"
      className="relative overflow-hidden bg-[#FAF2EA] pb-16 pt-10 sm:pb-20 sm:pt-12"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-8">
          {/* Left Editorial Column */}
          <div className="lg:col-span-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
              Customer Favorites
            </p>
            <h2 className="mt-2.5 font-serif text-3xl font-bold leading-[1.08] tracking-tight text-[#2A1810] sm:text-[42px]">
              Popular
              <br />
              This Week
            </h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#4B3A32] sm:text-[15px]">
              The most loved picks from our sweets, bakery and restaurant.
            </p>

            <Link
              href="/menu"
              className="mt-6 inline-flex items-center gap-2.5 rounded-xl bg-[#D95B16] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <span>View Full Menu</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>

          {/* Right Horizontal Product Carousel */}
          <div
            className="relative lg:col-span-8"
            role="region"
            aria-roledescription="carousel"
            aria-label="Popular menu items"
          >
            <div className="flex items-center gap-3">
              {showcaseItems.length === 0 ? (
                <div className="w-full rounded-2xl border border-dashed border-[#E6D5C5] bg-white/80 px-6 py-10 text-center">
                  <p className="text-sm font-bold text-[#2A1810]">
                    Menu items are being updated
                  </p>
                  <p className="mt-1 text-xs text-[#5C4940]">
                    Explore the full menu page for live branch availability.
                  </p>
                </div>
              ) : (
                <div
                  ref={trackRef}
                  tabIndex={0}
                  onScroll={handleTrackScroll}
                  onKeyDown={handleTrackKeyDown}
                  aria-label="Scrollable popular menu items"
                  className="no-scrollbar flex w-full snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth py-1 touch-pan-x focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron"
                >
                  {showcaseItems.map((item) => {
                    const thumb = getMenuItemImage(item);
                    const qty = getItemQuantity(item.id);
                    const categoryLabel =
                      categoryLabels.get(item.category) ?? item.category;
                    const isVerifiedBestseller =
                      item.note?.toLowerCase().includes("bestseller") ?? false;

                    return (
                      <article
                        key={item.id}
                        className="flex w-[260px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-[#EFE3D7] bg-white shadow-[0_8px_24px_rgba(42,24,16,0.06)] transition hover:border-[#D95B16]/45 sm:w-[calc((100%-20px)/2)] xl:w-[calc((100%-40px)/3)]"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F6ECE2]">
                          <img
                            src={thumb}
                            alt={item.name}
                            loading="lazy"
                            className="h-full w-full object-cover object-center transition-transform duration-300 hover:scale-105"
                          />
                          {isVerifiedBestseller && (
                            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#D95B16] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                              <Star className="h-3 w-3 fill-white" aria-hidden="true" />
                              Bestseller
                            </span>
                          )}
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-4">
                          <div>
                            <h3 className="line-clamp-1 font-serif text-[17px] font-bold text-[#2A1810]">
                              {item.name}
                            </h3>
                            <p className="mt-0.5 line-clamp-1 text-xs font-medium text-[#6B5A52]">
                              {categoryLabel}
                            </p>
                          </div>

                          <div className="mt-3.5 flex items-center justify-between gap-2 pt-1">
                            <div className="flex items-baseline gap-1 tabular-nums">
                              {item.rate !== null ? (
                                <>
                                  <span className="text-lg font-extrabold text-[#2A1810]">
                                    ₹{item.rate}
                                  </span>
                                  {item.unit && (
                                    <span className="text-xs font-medium text-[#6B5A52]">
                                      / {item.unit.replace(/^per\s+/i, "")}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-xs font-bold text-[#6B5A52]">
                                  {formatMenuItemRate(item)}
                                </span>
                              )}
                            </div>

                            {!item.available ? (
                              <span className="rounded-full bg-[#F5ECE4] px-3 py-1 text-xs font-semibold text-[#6B5A52]">
                                Sold Out
                              </span>
                            ) : qty > 0 ? (
                              <div className="inline-flex items-center gap-2 rounded-full border border-[#D95B16] bg-[#FFF7F0] px-2 py-1 text-xs font-bold text-[#D95B16]">
                                <button
                                  type="button"
                                  aria-label={`Decrease quantity of ${item.name}`}
                                  onClick={() => updateQty(item.id, qty - 1)}
                                  className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-[#D95B16] hover:text-white"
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
                                  className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-[#D95B16] hover:text-white"
                                >
                                  <Plus className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => addItem(item)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#D95B16]/80 bg-white px-3.5 py-1.5 text-xs font-bold text-[#D95B16] transition-colors hover:bg-[#D95B16] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                              >
                                <span>Add</span>
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Carousel Arrow Controls (Desktop) */}
              {totalPages > 1 && (
                <div className="hidden shrink-0 flex-col gap-2.5 sm:flex">
                  <button
                    type="button"
                    aria-label="Previous popular items"
                    onClick={() => scrollToPage(activePage - 1)}
                    disabled={activePage === 0}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6D5C5] bg-white text-[#2A1810] shadow-xs transition hover:border-[#D95B16] hover:text-[#D95B16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next popular items"
                    onClick={() => scrollToPage(activePage + 1)}
                    disabled={activePage >= totalPages - 1}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D95B16] text-white shadow-xs transition hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            {/* Pagination Dots */}
            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-center gap-2 sm:pr-12">
                {Array.from({ length: totalPages }).map((_, idx) => {
                  const isCurrent = idx === activePage;
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Go to slide ${idx + 1}`}
                      aria-current={isCurrent ? "true" : undefined}
                      onClick={() => scrollToPage(idx)}
                      className={`h-2 rounded-full transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
                        isCurrent
                          ? "w-2.5 bg-[#D95B16]"
                          : "w-2 bg-[#E5C7AE] hover:bg-[#D95B16]/60"
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Organic Wave Emerging into Catering & Celebrations (White) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden leading-none"
      >
        <svg
          viewBox="0 0 1440 76"
          preserveAspectRatio="none"
          className="block h-10 w-full sm:h-14"
        >
          <path
            d="M0,42 C340,10 720,72 1080,32 C1260,12 1360,30 1440,38 L1440,76 L0,76 Z"
            fill="#F7D5B8"
            fillOpacity="0.45"
          />
          <path
            d="M0,52 C360,22 740,76 1120,42 C1280,28 1380,40 1440,46 L1440,76 L0,76 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    </section>
  );
}
