"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, CakeSlice, Utensils } from "lucide-react";
import type { FloorShowcase } from "@/lib/types";

type FloorKey = "ground" | "first";

export function TwoFloorSection({
  floorShowcase,
}: {
  floorShowcase: FloorShowcase;
}) {
  const [activeFloor, setActiveFloor] = useState<FloorKey>("ground");
  const { ground, first } = floorShowcase;

  return (
    <section className="border-b border-espresso/10 bg-parchment/55 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-maroon">
              Thagarapuvalasa Flagship
            </p>
            <h2 className="mt-1 font-serif text-3xl font-semibold text-espresso sm:text-4xl">
              Two Floors, One Hospitality Tradition
            </h2>
          </div>
          <p className="max-w-md text-sm text-cocoa">
            Tap or hover either floor to explore how our ground-floor sweets &amp; bakery counter pairs with upstairs family dining.
          </p>
        </div>

        {/* Interactive Split Reveal */}
        <div className="flex flex-col gap-4 lg:flex-row">
          {/* Ground Floor */}
          <motion.div
            layout
            onMouseEnter={() => setActiveFloor("ground")}
            onClick={() => setActiveFloor("ground")}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className={`cursor-pointer rounded-2xl border p-6 sm:p-8 transition-colors ${
              activeFloor === "ground"
                ? "border-maroon/40 bg-ivory shadow-sm lg:flex-[1.35]"
                : "border-espresso/15 bg-parchment lg:flex-1"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full bg-maroon/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-maroon">
                <CakeSlice className="h-3.5 w-3.5" />
                {ground.badge}
              </span>
              <span className="text-xs font-medium text-cocoa">
                {ground.hours}
              </span>
            </div>

            <h3 className="mt-5 font-serif text-2xl font-semibold text-espresso sm:text-3xl">
              {ground.title}
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-cocoa">
              {ground.description}
            </p>

            <div className="mt-6 flex flex-wrap gap-2 text-xs font-medium text-espresso">
              {ground.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-espresso/15 bg-parchment px-3 py-1"
                >
                  {tag}
                </span>
              ))}
            </div>

            <div className="mt-6 border-t border-espresso/10 pt-4">
              <Link
                href="/bakery"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-maroon hover:underline"
              >
                Explore Sweets &amp; Bakery
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </motion.div>

          {/* First Floor */}
          <motion.div
            layout
            onMouseEnter={() => setActiveFloor("first")}
            onClick={() => setActiveFloor("first")}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className={`cursor-pointer rounded-2xl border p-6 sm:p-8 transition-colors ${
              activeFloor === "first"
                ? "border-turmeric/60 bg-espresso text-ivory shadow-sm lg:flex-[1.35]"
                : "border-espresso/20 bg-espresso/95 text-ivory/90 lg:flex-1"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full bg-turmeric/20 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-turmeric-soft">
                <Utensils className="h-3.5 w-3.5" />
                {first.badge}
              </span>
              <span className="text-xs font-medium text-ivory/70">
                {first.hours}
              </span>
            </div>

            <h3 className="mt-5 font-serif text-2xl font-semibold text-ivory sm:text-3xl">
              {first.title}
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-ivory/80">
              {first.description}
            </p>

            <div className="mt-6 flex flex-wrap gap-2 text-xs font-medium text-ivory">
              {first.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-ivory/20 bg-ivory/10 px-3 py-1"
                >
                  {tag}
                </span>
              ))}
            </div>

            <div className="mt-6 border-t border-ivory/15 pt-4">
              <Link
                href="/menu"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-turmeric-soft hover:underline"
              >
                Browse Dining Menu
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
