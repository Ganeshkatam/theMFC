"use client";

import React from "react";
import Link from "next/link";
import type { FloorShowcase } from "@/lib/types";

const DISCOVERY_CATEGORIES = [
  {
    id: "food-court",
    title: "Food Court",
    subtitle: "Biryanis & family meals",
    image: "/images/biryani.webp",
    href: "/food-court",
  },
  {
    id: "bakery",
    title: "Bakery & Cakes",
    subtitle: "Celebration cakes & bakes",
    image: "/images/fullcake.webp",
    href: "/bakery",
  },
  {
    id: "sweets",
    title: "Sweets",
    subtitle: "Traditional Andhra sweets",
    image: "/images/gulab-jamun.webp",
    href: "/sweets",
  },
  {
    id: "namkeen",
    title: "Namkeen",
    subtitle: "Crispy savoury snacks",
    image: "/images/snacks.webp",
    href: "/namkeen",
  },
  {
    id: "combos",
    title: "Combos & Thali",
    subtitle: "Meals & party boxes",
    image: "/images/combo.webp",
    href: "/menu",
  },
  {
    id: "catering",
    title: "Catering",
    subtitle: "Weddings & bulk orders",
    image: "/images/dish.webp",
    href: "/catering",
  },
];

export function TwoFloorSection({
  floorShowcase,
}: {
  floorShowcase: FloorShowcase;
}) {
  return (
    <section
      id="floors"
      aria-label="Category Discovery"
      className="border-b border-border-warm bg-surface py-10 sm:py-12"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-charcoal sm:text-3xl">
              Explore by Category
            </h2>
            <p className="mt-1 text-sm text-grey">
              {floorShowcase.ground.title} (Ground Floor) &amp;{" "}
              {floorShowcase.first.title} (First Floor)
            </p>
          </div>
          <Link
            href="/menu"
            className="text-sm font-bold text-saffron hover:text-saffron-deep"
          >
            View Full Menu →
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {DISCOVERY_CATEGORIES.map((cat) => (
            <Link
              key={cat.id}
              href={cat.href}
              className="group flex flex-col items-center rounded-2xl border border-border-warm bg-white p-4 text-center transition hover:border-saffron/40 hover:shadow-sm"
            >
              <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-surface p-2">
                <img
                  src={cat.image}
                  alt={cat.title}
                  width={96}
                  height={96}
                  className="h-20 w-20 object-contain transition-transform group-hover:scale-105"
                />
              </div>
              <h3 className="mt-3 text-sm font-bold text-charcoal">{cat.title}</h3>
              <p className="mt-0.5 text-xs text-grey">{cat.subtitle}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
