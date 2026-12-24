"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { MenuItem } from "@/lib/types";
import { filterV1RestaurantMenu } from "@/lib/v1Scope";
import { getMenuItemImage } from "@/lib/images";
import { formatMenuItemRate } from "@/lib/format";

const SIGNATURE_META: Record<string, string> = {
  "kababs-tandoori-chicken-full": "Smoky, juicy and full of flavour.",
  "curries-paneer-butter-masala": "Soft paneer in a rich and creamy gravy.",
  "starters-sizzler-chicken": "A spicy, sizzling favourite at MFC.",
  "curries-butter-chicken-curry": "Tender chicken in velvety tomato gravy.",
  "biryani-mfc-spl-chicken-biryani": "Fragrant basmati rice & signature spices.",
  "biryani-hyd-spl-chicken-dum-biryani": "Slow-cooked Hyderabadi dum perfection.",
  "fried-chicken-big-bucket": "Crispy golden crunch made for sharing.",
  "noodles-mfc-spl-chicken-noodles-big": "Wok-tossed Indo-Chinese house special.",
};

const SIGNATURE_PRIORITY_IDS = Object.keys(SIGNATURE_META);

export function SignatureSpecialtiesSection({ items }: { items: MenuItem[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activePage, setActivePage] = useState(0);

  const dishes = useMemo(() => {
    const safe = filterV1RestaurantMenu(items);
    const byId = new Map(safe.map((i) => [i.id, i]));
    const picked: MenuItem[] = [];

    for (const id of SIGNATURE_PRIORITY_IDS) {
      const hit = byId.get(id);
      if (hit) picked.push(hit);
    }
    if (picked.length < 8) {
      for (const item of safe) {
        if (item.featured && !picked.some((p) => p.id === item.id)) {
          picked.push(item);
          if (picked.length >= 8) break;
        }
      }
    }
    return picked;
  }, [items]);

  if (dishes.length === 0) return null;

  const totalPages = Math.max(1, Math.ceil(dishes.length / 4));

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

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const next = Math.max(
      0,
      Math.min(totalPages - 1, Math.round(el.scrollLeft / el.clientWidth))
    );
    if (next !== activePage) setActivePage(next);
  };

  return (
    <section
      id="signatures"
      aria-label="Our Signature Specialties"
      className="relative overflow-hidden bg-[#B83E14]"
    >
      {/* Top Half: Cream Editorial Left + Curved Dark Biryani Photo Right */}
      <div className="relative bg-[#F9EFE2]">
        <div className="relative grid w-full grid-cols-1 lg:min-h-[430px] lg:grid-cols-12 xl:min-h-[470px]">
          {/* Left Cream Editorial Copy */}
          <div className="relative z-10 flex flex-col justify-center px-5 pb-12 pt-12 sm:px-8 lg:col-span-5 lg:py-16 lg:pl-12 lg:pr-6 xl:pl-16">
            <div className="flex items-center gap-3">
              <span className="h-[1.5px] w-7 bg-[#C44314]/70" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C44314] sm:text-xs">
                MFC Signatures
              </span>
              <span className="h-[1.5px] w-7 bg-[#C44314]/70" aria-hidden="true" />
            </div>

            <h2 className="mt-4 font-serif text-[42px] font-bold italic leading-[1.03] tracking-[-0.02em] text-[#2D160B] sm:text-[52px] xl:text-[60px]">
              Our Signature
              <br />
              <span className="text-[#D9480F]">Specialties</span>
            </h2>

            {/* Subtle burnt-orange brush underline */}
            <svg
              viewBox="0 0 180 14"
              fill="none"
              aria-hidden="true"
              className="mt-2 h-3 w-40 text-[#D9480F]/75"
            >
              <path
                d="M2 10C48 4 128 2 178 7"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </svg>

            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#433027] sm:text-[16.5px]">
              The most loved dishes at MFC — crafted with our signature recipes, rich flavours and the finest ingredients.
            </p>

            <div className="mt-7">
              <Link
                href="/menu"
                className="inline-flex items-center gap-2 rounded-full bg-[#C44314] px-7 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#A6350D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C44314]"
              >
                <span>Explore Specials</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right Curved Dark Biryani Photography Showcase */}
          <div className="relative min-h-[280px] sm:min-h-[340px] lg:col-span-7 lg:min-h-full">
            <Image
              src="/images/signature-biryani.webp"
              alt="MFC Special Hyderabadi chicken dum biryani served steaming hot in a copper handi with raita"
              fill
              sizes="(max-width: 1024px) 100vw, 58vw"
              className="object-cover object-center"
            />

            {/* Cream Curved Arch Cutaway (Desktop) */}
            <svg
              viewBox="0 0 140 500"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-px z-10 hidden h-full w-28 lg:block xl:w-36"
            >
              <path
                d="M0,0 L120,0 C12,115 10,360 140,500 L0,500 Z"
                fill="#F9EFE2"
              />
            </svg>

            {/* Scalloped Crest Badge */}
            <div className="absolute right-5 top-6 z-20 flex h-[108px] w-[108px] flex-col items-center justify-center rounded-full border-2 border-[#D99B62] bg-[#FFF6EB]/95 p-3 text-center shadow-[0_10px_28px_rgba(0,0,0,0.35)] ring-4 ring-[#FFF6EB]/25 sm:right-8 sm:top-8 sm:h-[122px] sm:w-[122px]">
              <span className="font-serif text-[13px] font-bold italic leading-tight text-[#2D160B] sm:text-[15px]">
                MFC
                <br />
                Special
                <br />
                Biryani
              </span>
              <span className="mt-1.5 h-[2px] w-7 rounded-full bg-[#D9480F]" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Torn/Organic Terracotta Wave Edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-px z-20 overflow-hidden leading-none"
        >
          <svg
            viewBox="0 0 1440 36"
            preserveAspectRatio="none"
            className="block h-6 w-full sm:h-8"
          >
            <path
              d="M0,18 Q120,2 240,14 T480,10 T720,20 T960,8 T1200,18 T1440,12 L1440,36 L0,36 Z"
              fill="#B83E14"
            />
          </svg>
        </div>
      </div>

      {/* Bottom Half: Burnt-Terracotta Signature Dishes Carousel */}
      <div className="relative z-10 mx-auto w-full px-5 pb-12 pt-8 sm:px-8 sm:pb-14 sm:pt-10 lg:px-12 xl:px-16">
        <div className="relative flex items-center gap-3">
          {totalPages > 1 && (
            <button
              type="button"
              aria-label="Previous signature dishes"
              onClick={() => scrollToPage(activePage - 1)}
              disabled={activePage === 0}
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#B83E14] shadow-md transition hover:scale-105 disabled:opacity-40 sm:flex"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div
            ref={trackRef}
            onScroll={handleScroll}
            className="no-scrollbar flex w-full snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth py-1 sm:gap-5"
          >
            {dishes.map((item) => {
              const subtitle =
                SIGNATURE_META[item.id] ?? formatMenuItemRate(item);

              return (
                <Link
                  key={item.id}
                  href={`/menu/${item.category}?q=${encodeURIComponent(item.name)}`}
                  className="group flex w-[250px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl bg-[#FFF3E6] shadow-[0_12px_28px_rgba(40,10,2,0.28)] transition hover:-translate-y-1 sm:w-[calc((100%-20px)/2)] lg:w-[calc((100%-60px)/4)]"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#241209]">
                    <img
                      src={getMenuItemImage(item)}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="line-clamp-1 font-serif text-[18px] font-bold italic text-[#2D160B] transition-colors group-hover:text-[#C44314]">
                        {item.name}
                      </h3>
                      <p className="mt-1 line-clamp-1 text-xs font-medium text-[#5C4940]">
                        {subtitle}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span
                        className="block h-[3px] w-9 rounded-full bg-[#D9480F]"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-bold text-[#B83E14] tabular-nums">
                        {formatMenuItemRate(item)}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {totalPages > 1 && (
            <button
              type="button"
              aria-label="Next signature dishes"
              onClick={() => scrollToPage(activePage + 1)}
              disabled={activePage >= totalPages - 1}
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#B83E14] shadow-md transition hover:scale-105 disabled:opacity-40 sm:flex"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Bottom Pagination Dots + View Full Menu */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-4 text-sm font-bold text-white">
          <div className="flex items-center gap-2">
            {Array.from({ length: totalPages }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Go to signature slide ${idx + 1}`}
                aria-current={idx === activePage ? "true" : undefined}
                onClick={() => scrollToPage(idx)}
                className={`h-2.5 rounded-full transition-all ${
                  idx === activePage
                    ? "w-2.5 bg-[#FF8A4C]"
                    : "w-2.5 bg-white/60 hover:bg-white"
                }`}
              />
            ))}
          </div>
          <span className="h-4 w-px bg-white/40" aria-hidden="true" />
          <Link
            href="/menu"
            className="inline-flex items-center gap-1.5 text-white transition hover:text-[#FFE0C2]"
          >
            <span>View Full Menu</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
