"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Bike, Coffee, Flame, QrCode, ShoppingBag, UtensilsCrossed } from "lucide-react";
import {
  filterV1RestaurantCategories,
  type V1RestaurantCategoryId,
} from "@/lib/v1Scope";
import type { MenuCategory } from "@/lib/types";

const RESTAURANT_CATEGORY_VISUALS: Record<
  V1RestaurantCategoryId,
  {
    image: string;
    shortSubtitle: string;
    Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  }
> = {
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
    shortSubtitle: "Wok-Tossed Noodles",
    Icon: Flame,
  },
  "fried-rice": {
    image: "/images/categories/fried-rice.webp",
    shortSubtitle: "Aromatic Fried Rice",
    Icon: UtensilsCrossed,
  },
  burgers: {
    image: "/images/categories/burgers.webp",
    shortSubtitle: "Veg & Chicken Burgers",
    Icon: UtensilsCrossed,
  },
  beverages: {
    image: "/images/categories/beverages.webp",
    shortSubtitle: "Chilled Drinks & Coolers",
    Icon: Coffee,
  },
};

const QUICK_ORDER_PATHS = [
  {
    href: "/menu",
    label: "Order Delivery",
    detail: "Fresh to your doorstep",
    Icon: Bike,
  },
  {
    href: "/menu",
    label: "Quick Pickup",
    detail: "Skip the wait at the counter",
    Icon: ShoppingBag,
  },
  {
    href: "/qr",
    label: "Dine-In QR Menu",
    detail: "Scan & order from your table",
    Icon: QrCode,
  },
] as const;

export function RestaurantCategoriesSection({
  categories,
}: {
  categories: MenuCategory[];
}) {
  const restaurantCategories = filterV1RestaurantCategories(categories);

  return (
    <section
      id="categories"
      aria-label="Quick ordering and restaurant menu categories"
      className="relative overflow-x-clip bg-[#FDF7F0] pb-20 pt-12 sm:pb-28 sm:pt-16"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Quick Ordering Entry Points (NO branch selector) */}
        <div className="mb-12 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {QUICK_ORDER_PATHS.map(({ href, label, detail, Icon }) => (
            <Link
              key={label}
              href={href}
              className="group flex items-center justify-between gap-4 rounded-2xl border border-[#EBDCCB] bg-[#FFFBF7] px-5 py-4 shadow-[0_6px_20px_rgba(42,24,16,0.04)] transition hover:-translate-y-0.5 hover:border-[#D95B16]/50 hover:shadow-[0_10px_28px_rgba(42,24,16,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FBE7D6] text-[#D95B16] transition-colors group-hover:bg-[#D95B16] group-hover:text-white">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-serif text-base font-bold text-[#2A1810]">
                    {label}
                  </p>
                  <p className="text-xs text-[#5C4940]">{detail}</p>
                </div>
              </div>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-[#D95B16] transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>

        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-3">
            <span className="h-[1px] w-8 bg-[#D95B16]/60 sm:w-12" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
              Explore Our Menu
            </span>
            <span className="h-[1px] w-8 bg-[#D95B16]/60 sm:w-12" aria-hidden="true" />
          </div>

          <h2 className="mt-3 font-serif text-3xl font-bold tracking-tight text-[#2A1810] sm:text-4xl lg:text-[42px]">
            What Would You Like Today?
          </h2>
          <p className="mt-2.5 text-sm text-[#4B3A32] sm:text-base">
            Freshly prepared biryanis, curries, tandoori grills, Indo-Chinese favourites, burgers and chilled beverages.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {restaurantCategories.map((cat) => {
            const visual = RESTAURANT_CATEGORY_VISUALS[cat.id as V1RestaurantCategoryId];
            const Icon = visual?.Icon ?? UtensilsCrossed;
            const imageSrc = visual?.image ?? "/images/categories/biryani.webp";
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
                    className="mt-auto inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#FBE7D6] text-[#D95B16] transition-colors group-hover:bg-[#D95B16] group-hover:text-white"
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

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden overflow-hidden leading-none sm:block"
      >
        <svg
          viewBox="0 0 1440 130"
          preserveAspectRatio="none"
          className="block h-20 w-full md:h-24 lg:h-28"
        >
          <path
            d="M0,46 C340,98 760,34 1140,66 C1285,78 1380,62 1440,32 L1440,130 L0,130 Z"
            fill="#FBE5D3"
          />
          <path
            d="M0,46 C340,98 760,34 1140,66 C1285,78 1380,62 1440,32"
            fill="none"
            stroke="#DE9E65"
            strokeWidth="2.2"
          />
        </svg>
      </div>
    </section>
  );
}
