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
      className="relative overflow-x-clip bg-[#FDF7F0] pt-12 pb-28 sm:pt-16 sm:pb-36 lg:pb-44"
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

      {/* Desktop & Tablet Sculptural Categories-to-Popular-Menu Transition */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden overflow-hidden leading-none sm:block"
      >
        <div className="relative mx-auto max-w-[1440px]">
          <img
            src="/images/transition-pootharekulu.webp"
            alt=""
            loading="lazy"
            className="pointer-events-none relative z-20 ml-[10%] w-52 select-none drop-shadow-[0_6px_12px_rgba(42,24,16,0.12)] md:ml-[14%] md:w-64 lg:ml-[17%] lg:w-72"
            style={{ marginBottom: "-26px" }}
          />
        </div>

        <svg
          viewBox="0 0 1440 148"
          preserveAspectRatio="none"
          className="relative z-10 block h-24 w-full md:h-28 lg:h-36"
        >
          <defs>
            <linearGradient id="mfc-cat-menu-peach" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F8D2B5" />
              <stop offset="100%" stopColor="#FBE5D3" />
            </linearGradient>
            <clipPath id="mfc-burgundy-accent-clip">
              <path d="M840,76 C1060,90 1280,58 1440,0 L1440,148 L840,148 Z" />
            </clipPath>
          </defs>

          {/* Right Burgundy Accent Shape */}
          <path
            d="M840,76 C1060,90 1280,58 1440,0 L1440,148 L840,148 Z"
            fill="#5E1111"
          />

          {/* Subtle Traditional Ornamental Detailing inside Burgundy Accent */}
          <g
            clipPath="url(#mfc-burgundy-accent-clip)"
            opacity="0.24"
            stroke="#DF9E70"
            fill="none"
            strokeWidth="1.2"
          >
            <circle cx="1368" cy="58" r="56" />
            <circle cx="1368" cy="58" r="42" strokeDasharray="4 4" />
            <circle cx="1368" cy="58" r="26" />
            <circle cx="1368" cy="58" r="12" />
            <path d="M1368,2 L1368,114 M1312,58 L1424,58 M1328,18 L1408,98 M1408,18 L1328,98" />
          </g>

          {/* Sculptural Layered Peach Surface */}
          <path
            d="M0,78 C180,104 340,106 540,74 C760,38 960,42 1160,72 C1285,90 1375,84 1440,62 L1440,148 L0,148 Z"
            fill="url(#mfc-cat-menu-peach)"
          />
        </svg>
      </div>

      {/* Dedicated Compact Mobile Transition */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden leading-none sm:hidden"
      >
        <svg
          viewBox="0 0 390 54"
          preserveAspectRatio="none"
          className="block h-12 w-full"
        >
          <path
            d="M230,30 C300,32 350,18 390,2 L390,54 L230,54 Z"
            fill="#5E1111"
          />
          <path
            d="M0,26 C95,46 185,12 295,28 C338,34 368,28 390,20 L390,54 L0,54 Z"
            fill="#FBE5D3"
          />
        </svg>
      </div>
    </section>
  );
}
