"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CakeSlice,
  Coffee,
  Cookie,
  Flame,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import type { FloorShowcase, MenuCategory, MenuCategoryId } from "@/lib/types";

const CATEGORY_VISUALS: Record<
  MenuCategoryId,
  {
    image: string;
    shortSubtitle: string;
    Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  }
> = {
  sweets: {
    image: "/images/gulab-jamun.webp",
    shortSubtitle: "Traditional & Pure Ghee",
    Icon: Sparkles,
  },
  namkeen: {
    image: "/images/snacks.webp",
    shortSubtitle: "Crispy Savoury Snacks",
    Icon: Cookie,
  },
  bakery: {
    image: "/images/fullcake.webp",
    shortSubtitle: "Fresh Bakes & Cakes",
    Icon: CakeSlice,
  },
  "biryani-meals": {
    image: "/images/biryaniplate.webp",
    shortSubtitle: "Single & Family Buckets",
    Icon: UtensilsCrossed,
  },
  "chinese-tandoor": {
    image: "/images/dish.webp",
    shortSubtitle: "Mughlai, Tandoori & Wok",
    Icon: Flame,
  },
  "fast-food-beverages": {
    image: "/images/combo.webp",
    shortSubtitle: "Chaat, Burgers & Coolers",
    Icon: Coffee,
  },
};

export function TwoFloorSection({
  floorShowcase: _floorShowcase,
  categories,
}: {
  floorShowcase: FloorShowcase;
  categories: MenuCategory[];
}) {
  return (
    <section
      id="floors"
      aria-label="Explore our categories"
      className="relative overflow-hidden bg-[#FDF7F0] pb-20 pt-10 sm:pb-24 sm:pt-14"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Centered Editorial Header */}
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-3">
            <span className="h-[1px] w-8 bg-[#D95B16]/60 sm:w-12" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
              Explore Our Categories
            </span>
            <span className="h-[1px] w-8 bg-[#D95B16]/60 sm:w-12" aria-hidden="true" />
          </div>

          <h2 className="mt-3 font-serif text-3xl font-bold tracking-tight text-[#2A1810] sm:text-4xl lg:text-[42px]">
            What Would You Like Today?
          </h2>
          <p className="mt-2.5 text-sm text-[#4B3A32] sm:text-base">
            From traditional sweets to hearty meals, freshly baked treats and more.
          </p>
        </div>

        {/* 6 Authoritative Catalogue Category Cards */}
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((cat) => {
            const visual = CATEGORY_VISUALS[cat.id];
            const Icon = visual?.Icon ?? UtensilsCrossed;
            const imageSrc = visual?.image ?? "/images/sweet.webp";
            const shortSubtitle = visual?.shortSubtitle ?? cat.subtitle;

            return (
              <Link
                key={cat.id}
                href={`/menu/${cat.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#EFE3D7] bg-[#FFFBF7] p-2.5 shadow-[0_6px_20px_rgba(42,24,16,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D95B16]/45 hover:shadow-[0_10px_28px_rgba(42,24,16,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F6ECE2]">
                  <img
                    src={imageSrc}
                    alt={cat.label}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>

                <div className="flex flex-1 flex-col items-center px-1.5 pb-2 pt-3.5 text-center">
                  <Icon
                    className="h-5 w-5 text-[#D95B16]"
                    aria-hidden={true}
                  />
                  <h3 className="mt-2 font-serif text-base font-bold leading-snug text-[#2A1810] sm:text-[17px]">
                    {cat.label}
                  </h3>
                  <p className="mt-1 text-[11.5px] leading-snug text-[#5C4940]">
                    {shortSubtitle}
                  </p>

                  <span
                    aria-hidden="true"
                    className="mt-auto inline-flex h-8 w-8 translate-y-0 items-center justify-center rounded-full bg-[#FBE7D6] text-[#D95B16] transition-colors group-hover:bg-[#D95B16] group-hover:text-white"
                    style={{ marginTop: "14px" }}
                  >
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Layered Peach/White Wave Emerging into Menu Section */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden leading-none"
      >
        <svg
          viewBox="0 0 1440 96"
          preserveAspectRatio="none"
          className="block h-14 w-full sm:h-18 lg:h-22"
        >
          <path
            d="M0,34 C340,86 680,10 1060,52 C1240,72 1360,36 1440,26 L1440,96 L0,96 Z"
            fill="#F7C9A2"
            fillOpacity="0.45"
          />
          <path
            d="M0,56 C380,92 760,24 1140,60 C1280,74 1375,52 1440,46 L1440,96 L0,96 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    </section>
  );
}
