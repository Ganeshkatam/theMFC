"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bike,
  Crown,
  Drumstick,
  Flame,
  LayoutGrid,
  QrCode,
  ShoppingBag,
  Soup,
  Utensils,
  UtensilsCrossed,
} from "lucide-react";
import { filterV1RestaurantCategories } from "@/lib/v1Scope";
import type { MenuCategory } from "@/lib/types";

interface BentoCardConfig {
  id: string;
  href: string;
  titleLine1: string;
  titleLine2?: string;
  image: string;
  alt: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
}

const BENTO_TOP_CARDS: BentoCardConfig[] = [
  {
    id: "starters",
    href: "/menu/starters",
    titleLine1: "Special",
    titleLine2: "Starters",
    image: "/images/categories/starters.webp",
    alt: "MFC special chicken starters",
    Icon: Flame,
  },
  {
    id: "curries",
    href: "/menu/curries",
    titleLine1: "Main",
    titleLine2: "Course",
    image: "/images/categories/curries.webp",
    alt: "Rich Indian curries served in a bowl",
    Icon: Soup,
  },
  {
    id: "kababs",
    href: "/menu/kababs",
    titleLine1: "Tandoori",
    titleLine2: "Kababs",
    image: "/images/categories/kababs.webp",
    alt: "Charcoal-grilled tandoori kababs",
    Icon: Flame,
  },
  {
    id: "roti-naans",
    href: "/menu/roti-naans",
    titleLine1: "Roti &",
    titleLine2: "Naans",
    image: "/images/categories/roti-naans.webp",
    alt: "Warm butter naans and tandoori rotis",
    Icon: UtensilsCrossed,
  },
];

const BENTO_BOTTOM_CARDS: BentoCardConfig[] = [
  {
    id: "fried-chicken",
    href: "/menu/fried-chicken",
    titleLine1: "Fried",
    titleLine2: "Chicken",
    image: "/images/categories/fried-chicken.webp",
    alt: "Crispy fried chicken buckets and wings",
    Icon: Drumstick,
  },
  {
    id: "noodles",
    href: "/menu/noodles",
    titleLine1: "Rice &",
    titleLine2: "Noodles",
    image: "/images/categories/fried-rice.webp",
    alt: "Wok-tossed noodles and aromatic fried rice",
    Icon: Utensils,
  },
];

const QUICK_ORDER_PATHS = [
  { href: "/menu", label: "Delivery", Icon: Bike },
  { href: "/menu", label: "Pickup", Icon: ShoppingBag },
  { href: "/qr", label: "Dine-In QR", Icon: QrCode },
] as const;

function SmallBentoCard({ card }: { card: BentoCardConfig }) {
  const Icon = card.Icon;
  return (
    <Link
      href={card.href}
      className="group relative flex min-h-[158px] items-stretch justify-between overflow-hidden rounded-2xl border border-[#F3E2D0] bg-[#FDF1E4] shadow-[0_8px_22px_rgba(45,22,11,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D9480F]/45 hover:shadow-[0_14px_30px_rgba(45,22,11,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F]"
    >
      <div className="relative z-10 flex flex-col justify-between p-4 pr-2 sm:p-5 sm:pr-2">
        <div>
          <Icon className="h-6 w-6 text-[#D9480F]" strokeWidth={1.7} aria-hidden={true} />
          <h3 className="mt-2 font-serif text-[20px] font-bold leading-[1.12] text-[#2D160B] transition-colors group-hover:text-[#D9480F] sm:text-[22px]">
            {card.titleLine1}
            {card.titleLine2 && (
              <>
                <br />
                {card.titleLine2}
              </>
            )}
          </h3>
        </div>

        <span
          aria-hidden="true"
          className="mt-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#D9480F] text-white shadow-xs transition-transform group-hover:translate-x-0.5 group-hover:bg-[#BF3C08]"
        >
          <ArrowRight className="h-4 w-4" />
        </span>
      </div>

      <div className="relative w-[54%] shrink-0 overflow-hidden sm:w-[56%]">
        <img
          src={card.image}
          alt={card.alt}
          loading="lazy"
          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#FDF1E4] to-transparent"
        />
      </div>
    </Link>
  );
}

export function RestaurantCategoriesSection({
  categories,
}: {
  categories: MenuCategory[];
}) {
  const allowedIds = new Set<string>(filterV1RestaurantCategories(categories).map((c) => c.id));
  const topCards = BENTO_TOP_CARDS.filter((c) => allowedIds.size === 0 || allowedIds.has(c.id));
  const bottomCards = BENTO_BOTTOM_CARDS.filter((c) => allowedIds.size === 0 || allowedIds.has(c.id));

  return (
    <section
      id="categories"
      aria-label="Quick ordering and restaurant menu categories"
      className="relative overflow-hidden bg-[#FFF9F3] py-14 sm:py-16 lg:py-20"
    >
      <div className="relative z-10 mx-auto w-full px-5 sm:px-8 lg:px-12 xl:px-16">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-8">
          {/* Left Editorial Column */}
          <div className="flex flex-col justify-between lg:col-span-4">
            <div className="lg:pt-6">
              <div className="flex items-center gap-3">
                <span className="h-[1.5px] w-8 bg-[#D9480F]/65" aria-hidden="true" />
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D9480F] sm:text-xs">
                  Pick Your Mood
                </span>
                <span className="h-[1.5px] w-8 bg-[#D9480F]/65" aria-hidden="true" />
              </div>

              <h2 className="mt-4 font-serif text-[40px] font-bold leading-[1.06] tracking-[-0.02em] text-[#2D160B] sm:text-[48px] xl:text-[54px]">
                What Are You
                <br />
                <span className="text-[#D9480F]">Craving Today?</span>
              </h2>

              <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#4B3A32] sm:text-[16px]">
                Explore our restaurant menu — biryanis, starter specials, main course favourites and more, prepared fresh at MFC.
              </p>

              <div className="mt-7">
                <Link
                  href="/menu"
                  className="inline-flex items-center gap-2.5 rounded-full bg-[#D9480F] px-7 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#BF3C08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] sm:text-[15px]"
                >
                  <span>Explore Menu</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              </div>

              {/* Subtle Quick Ordering links (no branch selector) */}
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[#5C4940]">
                {QUICK_ORDER_PATHS.map(({ href, label, Icon }) => (
                  <Link
                    key={label}
                    href={href}
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-[#D9480F]"
                  >
                    <Icon className="h-3.5 w-3.5 text-[#D9480F]" aria-hidden="true" />
                    {label}
                  </Link>
                ))}
              </div>
            </div>

            {/* Subtle Sepia Storefront Sketch Accent */}
            <div className="mt-8 hidden max-w-[320px] opacity-85 lg:block" aria-hidden="true">
              <img
                src="/images/heritage-storefront.webp"
                alt=""
                loading="lazy"
                className="h-auto w-full object-contain mix-blend-multiply"
              />
            </div>
          </div>

          {/* Right Bento Grid */}
          <div className="flex flex-col gap-4 lg:col-span-8">
            {/* Upper 3-col Bento: Tall Biryani Spotlight + 2x2 Category Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Featured Biryani Hero Card */}
              <Link
                href="/menu/biryani"
                className="group relative flex min-h-[332px] flex-col justify-between overflow-hidden rounded-3xl bg-[#2A1409] p-6 text-white shadow-[0_14px_34px_rgba(42,20,9,0.2)] transition duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] md:row-span-2"
              >
                <img
                  src="/images/categories/biryani.webp"
                  alt="Signature aromatic chicken dum biryani in a copper handi"
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover object-bottom transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(28,12,5,0.92)_0%,rgba(28,12,5,0.72)_44%,rgba(28,12,5,0.16)_78%,rgba(28,12,5,0.3)_100%)]"
                />

                <div className="relative z-10">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBE09B] px-3 py-1 text-[11px] font-bold text-[#3D2206] shadow-xs">
                    <Crown className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                    Most Loved at MFC
                  </span>

                  <h3 className="mt-4 font-serif text-[38px] font-bold leading-none text-white sm:text-[42px]">
                    Biryani
                  </h3>
                  <p className="mt-2.5 max-w-[210px] text-[13.5px] leading-relaxed text-white/88">
                    Our signature biryanis, rich in aroma and taste.
                  </p>

                  <span
                    aria-hidden="true"
                    className="mt-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/60 bg-white/10 text-white backdrop-blur-xs transition-colors group-hover:border-[#D9480F] group-hover:bg-[#D9480F]"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>

              {/* 2×2 Right Category Cards */}
              {topCards.map((card) => (
                <SmallBentoCard key={card.id} card={card} />
              ))}
            </div>

            {/* Bottom 3-col Row: Fried Chicken, Rice & Noodles, View Full Menu */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {bottomCards.map((card) => (
                <SmallBentoCard key={card.id} card={card} />
              ))}

              {/* View Full Menu Dashed Card */}
              <Link
                href="/menu"
                className="group flex min-h-[158px] flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed border-[#DF9E72] bg-[#FFF8F1] p-5 text-center transition duration-200 hover:-translate-y-0.5 hover:border-[#D9480F] hover:bg-[#FDF0E3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F]"
              >
                <LayoutGrid
                  className="h-7 w-7 text-[#D9480F]"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <span className="mt-2.5 font-serif text-[21px] font-bold leading-tight text-[#2D160B]">
                  View Full
                  <br />
                  Menu
                </span>
                <span
                  aria-hidden="true"
                  className="mt-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D9480F]/65 text-[#D9480F] transition-colors group-hover:bg-[#D9480F] group-hover:text-white"
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
