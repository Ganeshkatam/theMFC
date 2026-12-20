"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CakeSlice,
  Cookie,
  Flame,
  Sparkles,
  Utensils,
  UtensilsCrossed,
} from "lucide-react";
import type { MenuCategory, MenuItem } from "@/lib/types";

interface MegaColumn {
  key: string;
  title: string;
  viewAllHref: string;
  Icon: React.ComponentType<{
    className?: string;
    "aria-hidden"?: React.AriaAttributes["aria-hidden"];
  }>;
  links: { label: string; href: string }[];
}

const RESTAURANT_CAT_IDS = new Set([
  "curries",
  "roti-naans",
  "kababs",
  "starters",
  "fried-chicken",
  "noodles",
  "fried-rice",
  "burgers",
  "mocktails",
  "milkshakes",
  "beverages",
]);

function pickTopItems(items: MenuItem[], categoryIds: string[], limit = 5) {
  const pool = items.filter((i) => i.available && categoryIds.includes(i.category));
  const featured = pool.filter((i) => i.featured);
  const rest = pool.filter((i) => !i.featured);
  return [...featured, ...rest].slice(0, limit).map((item) => ({
    label: item.name,
    href: `/menu/${item.category}?q=${encodeURIComponent(item.name)}`,
  }));
}

export function buildMegaColumns(
  categories: MenuCategory[],
  menuItems: MenuItem[]
): MegaColumn[] {
  const restaurantCats = categories
    .filter((c) => RESTAURANT_CAT_IDS.has(c.id))
    .slice(0, 6)
    .map((c) => ({
      label: c.label,
      href: `/menu/${c.id}`,
    }));

  const cols: MegaColumn[] = [
    {
      key: "sweets",
      title: "Sweets",
      viewAllHref: "/menu/sweets",
      Icon: Sparkles,
      links: pickTopItems(menuItems, ["sweets"], 5),
    },
    {
      key: "namkeen",
      title: "Namkeen",
      viewAllHref: "/menu/namkeen",
      Icon: Flame,
      links: pickTopItems(menuItems, ["namkeen"], 5),
    },
    {
      key: "bakery",
      title: "Bakery",
      viewAllHref: "/menu/bakery",
      Icon: Cookie,
      links: pickTopItems(menuItems, ["bakery"], 5),
    },
    {
      key: "cakes",
      title: "Cakes & Pastries",
      viewAllHref: "/menu/cakes",
      Icon: CakeSlice,
      links: pickTopItems(menuItems, ["cakes", "pastries"], 5),
    },
    {
      key: "biryani",
      title: "Biryanis",
      viewAllHref: "/menu/biryani",
      Icon: UtensilsCrossed,
      links: pickTopItems(menuItems, ["biryani"], 5),
    },
    {
      key: "restaurant",
      title: "Restaurant",
      viewAllHref: "/food-court",
      Icon: Utensils,
      links:
        restaurantCats.length > 0
          ? restaurantCats
          : [{ label: "View Food Court", href: "/food-court" }],
    },
  ];

  return cols.filter((c) => c.links.length > 0);
}

export function MenuMegaDropdown({
  categories,
  menuItems,
  onNavigate,
}: {
  categories: MenuCategory[];
  menuItems: MenuItem[];
  onNavigate: () => void;
}) {
  const columns = buildMegaColumns(categories, menuItems);

  return (
    <div
      role="region"
      aria-label="Menu categories"
      className="absolute left-1/2 top-full z-50 mt-2 w-[min(94vw,1120px)] -translate-x-1/2 pt-1"
    >
      {/* Subtle pointer notch */}
      <div
        aria-hidden="true"
        className="mx-auto mb-[-7px] h-3.5 w-3.5 rotate-45 border-l border-t border-[#EBDCCB] bg-[#FFFDF9]"
        style={{ marginLeft: "calc(34% - 7px)" }}
      />

      <div className="overflow-hidden rounded-2xl border border-[#EBDCCB] bg-[#FFFDF9] p-4 shadow-[0_24px_60px_rgba(42,24,16,0.22)]">
        <div className="grid grid-cols-12 gap-4">
          {/* Left Promo Card */}
          <div className="relative col-span-12 flex min-h-[225px] flex-col justify-between overflow-hidden rounded-xl bg-[#3A1B0C] p-5 text-[#FFF8F0] xl:col-span-3 lg:col-span-3">
            <img
              src="/images/gulab-jamun.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-44 w-full object-cover opacity-85"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#3A1B0C] via-[#3A1B0C]/80 to-[#3A1B0C]/35"
            />

            <div className="relative z-10">
              <p className="font-serif text-[26px] font-bold leading-tight text-white">
                Our Menu
              </p>
              <p className="mt-2 max-w-[180px] text-xs leading-relaxed text-[#F7DFC7]">
                Sweets, Namkeen, Bakery, Cakes, Biryani &amp; More
              </p>
            </div>

            <Link
              href="/menu"
              onClick={onNavigate}
              className="relative z-10 inline-flex h-10 w-fit items-center gap-2 rounded-full bg-saffron px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Explore Full Menu
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Right Columns */}
          <div className="col-span-12 grid grid-cols-6 divide-x divide-[#EFE3D7] lg:col-span-9">
            {columns.map((col) => {
              const Icon = col.Icon;
              return (
                <div
                  key={col.key}
                  className="flex min-w-0 flex-col justify-between px-3 first:pl-1 last:pr-1"
                >
                  <div>
                    <Link
                      href={col.viewAllHref}
                      onClick={onNavigate}
                      className="group flex items-center gap-1.5 text-[13px] font-bold text-[#2A1810] transition-colors hover:text-saffron"
                    >
                      <Icon
                        className="h-4 w-4 shrink-0 text-saffron"
                        aria-hidden="true"
                      />
                      <span className="truncate">{col.title}</span>
                    </Link>

                    <ul className="mt-3 space-y-2">
                      {col.links.map((link) => (
                        <li key={link.label}>
                          <Link
                            href={link.href}
                            onClick={onNavigate}
                            className="block truncate text-[12.5px] font-medium text-[#4B3A32] transition-colors hover:text-saffron"
                            title={link.label}
                          >
                            {link.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={col.viewAllHref}
                    onClick={onNavigate}
                    className="mt-4 inline-flex items-center gap-1 text-[12px] font-bold text-saffron transition-colors hover:text-saffron-deep"
                  >
                    View All
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
