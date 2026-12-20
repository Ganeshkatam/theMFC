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
    image: "/images/categories/sweets.webp",
    shortSubtitle: "Traditional & Pure Ghee",
    Icon: Sparkles,
  },
  namkeen: {
    image: "/images/categories/namkeen.webp",
    shortSubtitle: "Crispy Savoury Snacks",
    Icon: Cookie,
  },
  bakery: {
    image: "/images/categories/bakery.webp",
    shortSubtitle: "Biscuits, Bread & Cookies",
    Icon: Cookie,
  },
  cakes: {
    image: "/images/categories/cakes.webp",
    shortSubtitle: "Celebration & Custom Cakes",
    Icon: CakeSlice,
  },
  pastries: {
    image: "/images/categories/pastries.webp",
    shortSubtitle: "Fresh Sliced Pastries",
    Icon: CakeSlice,
  },
  biryani: {
    image: "/images/categories/biryani.webp",
    shortSubtitle: "Single & Family Buckets",
    Icon: UtensilsCrossed,
  },
  curries: {
    image: "/images/categories/curries.webp",
    shortSubtitle: "Veg, Chicken & Seafood",
    Icon: UtensilsCrossed,
  },
  "roti-naans": {
    image: "/images/categories/roti-naans.webp",
    shortSubtitle: "Roti, Naans & Kulchas",
    Icon: UtensilsCrossed,
  },
  kababs: {
    image: "/images/categories/kababs.webp",
    shortSubtitle: "Tandoori & Charcoal Grill",
    Icon: Flame,
  },
  starters: {
    image: "/images/categories/starters.webp",
    shortSubtitle: "MFC Special Starters",
    Icon: Flame,
  },
  "fried-chicken": {
    image: "/images/categories/fried-chicken.webp",
    shortSubtitle: "Buckets, Wings & Strips",
    Icon: Flame,
  },
  noodles: {
    image: "/images/categories/noodles.webp",
    shortSubtitle: "Mini & Big Portions",
    Icon: Flame,
  },
  "fried-rice": {
    image: "/images/categories/fried-rice.webp",
    shortSubtitle: "Mini & Big Wok Rice",
    Icon: UtensilsCrossed,
  },
  burgers: {
    image: "/images/categories/burgers.webp",
    shortSubtitle: "Veg & Chicken Burgers",
    Icon: UtensilsCrossed,
  },
  mocktails: {
    image: "/images/categories/beverages.webp",
    shortSubtitle: "Chilled Fruit Mocktails",
    Icon: Coffee,
  },
  milkshakes: {
    image: "/images/combo.webp",
    shortSubtitle: "Thin & Thick Shakes",
    Icon: Coffee,
  },
  beverages: {
    image: "/images/categories/beverages.webp",
    shortSubtitle: "Rose Milk & Cold Drinks",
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
      className="relative overflow-x-clip bg-[#FDF7F0] pb-20 pt-12 sm:pb-28 sm:pt-16"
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

        {/* Authoritative Catalogue Category Cards */}
        <div className="mt-10 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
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

      {/* Desktop & Tablet Clean Gold-Line & Ornamental Transition */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden overflow-hidden leading-none sm:block"
      >
        <svg
          viewBox="0 0 1440 130"
          preserveAspectRatio="none"
          className="block h-20 w-full md:h-24 lg:h-28"
        >
          <defs>
            <linearGradient id="mfc-cat-menu-blush" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FBE6D4" />
              <stop offset="100%" stopColor="#FBE5D3" />
            </linearGradient>
            <linearGradient id="mfc-gold-stroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#E6B98A" stopOpacity="0.45" />
              <stop offset="50%" stopColor="#DE9E65" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#E6B98A" stopOpacity="0.55" />
            </linearGradient>
          </defs>

          {/* Left Mandala Flourish */}
          <g
            opacity="0.32"
            stroke="#DDA36E"
            fill="none"
            strokeWidth="1.2"
          >
            <circle cx="14" cy="48" r="52" />
            <circle cx="14" cy="48" r="38" strokeDasharray="4 4" />
            <circle cx="14" cy="48" r="24" />
            <circle cx="14" cy="48" r="10" />
            <path d="M14,-4 L14,100 M-38,48 L66,48 M-22,12 L50,84 M50,12 L-22,84" />
          </g>

          {/* Lower Blush Surface */}
          <path
            d="M0,46 C340,98 760,34 1140,66 C1285,78 1380,62 1440,32 L1440,130 L0,130 Z"
            fill="url(#mfc-cat-menu-blush)"
          />

          {/* Graceful Warm-Gold Hairline Curve */}
          <path
            d="M0,46 C340,98 760,34 1140,66 C1285,78 1380,62 1440,32"
            fill="none"
            stroke="url(#mfc-gold-stroke)"
            strokeWidth="2.2"
          />

          {/* Minimal Cloche & Leaf Line Art on Right */}
          <g
            transform="translate(1196, 12)"
            stroke="#D99B62"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            opacity="0.82"
          >
            <path d="M22,12 C22,6 26,3 26,0 M30,11 C30,6 34,3 34,0 M38,12 C38,6 42,3 42,0" />
            <circle cx="32" cy="19" r="3" />
            <path d="M12,42 C12,28 21,22 32,22 C43,22 52,28 52,42 Z" />
            <line x1="6" y1="45" x2="58" y2="45" />
            {/* Botanical Sprig */}
            <path d="M74,47 C82,36 92,26 106,18" />
            <path d="M84,36 C80,30 82,24 88,24 C88,30 86,34 84,36 Z" />
            <path d="M93,28 C98,28 103,31 102,36 C97,36 94,32 93,28 Z" />
            <path d="M96,24 C93,18 96,13 102,14 C102,19 99,22 96,24 Z" />
          </g>
        </svg>
      </div>

      {/* Dedicated Compact Mobile Transition */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden leading-none sm:hidden"
      >
        <svg
          viewBox="0 0 390 48"
          preserveAspectRatio="none"
          className="block h-10 w-full"
        >
          <path
            d="M0,18 C100,40 215,10 310,24 C348,30 374,24 390,14 L390,48 L0,48 Z"
            fill="#FBE5D3"
          />
          <path
            d="M0,18 C100,40 215,10 310,24 C348,30 374,24 390,14"
            fill="none"
            stroke="#DE9E65"
            strokeWidth="1.8"
            strokeOpacity="0.75"
          />
        </svg>
      </div>
    </section>
  );
}
