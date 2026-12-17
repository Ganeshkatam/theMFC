"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, MapPin } from "lucide-react";
import type { Branch, BrandInfo } from "@/lib/types";

interface HeroSectionProps {
  brand: BrandInfo;
  flagship: Branch;
}

const TRUST_INDICATORS = [
  "30 Years of Trust",
  "Fresh Daily Preparation",
  "Three Vizag Branches",
  "Weddings & Custom Cakes",
];

export function HeroSection({ flagship }: HeroSectionProps) {
  return (
    <section className="border-b border-border-warm bg-white">
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10 lg:py-16">
        {/* Left Column: Heritage & Primary Conversion */}
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-3.5 py-1 text-xs font-bold tracking-[0.12em] text-saffron-deep">
            EST. DEC 2, 1996
          </div>

          <h1 className="mt-4 text-3xl font-extrabold leading-[1.12] tracking-tight text-charcoal sm:text-5xl lg:text-[54px]">
            30 Years of Vizag&apos;s Favourite Food, Sweets &amp; Cakes
          </h1>

          <p className="mt-4 max-w-2xl text-base leading-relaxed text-grey sm:text-lg">
            From a 2-foot sweet counter at Tagarapuvalasa Circle to three
            branches across Bheemunipatnam—serving traditional Andhra sweets,
            fresh bakery &amp; celebration cakes, and family food court dining.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/#menu"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-saffron px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-saffron-deep"
            >
              Order Online Now
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              href="/#catering"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-border-warm bg-white px-6 py-3 text-sm font-bold text-charcoal transition hover:bg-surface"
            >
              Book Catering &amp; Cakes
            </Link>
          </div>

          {/* Trust Indicators */}
          <div className="mt-8 grid grid-cols-2 gap-3 border-t border-border-warm pt-6 sm:grid-cols-4">
            {TRUST_INDICATORS.map((label) => (
              <div key={label} className="flex items-center gap-2 text-xs font-semibold text-charcoal">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span>{label}</span>
              </div>
            ))}
          </div>

          {flagship && (
            <div className="mt-4 inline-flex items-center gap-2 text-xs text-grey">
              <MapPin className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
              <span>
                Flagship: <strong className="text-charcoal">{flagship.shortName}</strong> ·{" "}
                {flagship.hoursSummary}
              </span>
            </div>
          )}
        </div>

        {/* Right Column: Curved Arch Food Collage */}
        <div className="lg:col-span-5">
          <div className="relative mx-auto max-w-md overflow-hidden rounded-t-[200px] rounded-b-[28px] border border-border-warm bg-surface p-6 pt-10 shadow-sm">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 flex justify-center">
                <img
                  src="/images/biryaniplate.webp"
                  alt="MFC Chicken Biryani"
                  width={320}
                  height={210}
                  fetchPriority="high"
                  className="h-44 w-auto object-contain drop-shadow-md sm:h-52"
                />
              </div>
              <div className="flex items-center justify-center rounded-2xl bg-white p-3 shadow-xs">
                <img
                  src="/images/fullcake.webp"
                  alt="Celebration Chocolate Cake"
                  width={150}
                  height={120}
                  className="h-24 w-auto object-contain"
                />
              </div>
              <div className="flex items-center justify-center rounded-2xl bg-white p-3 shadow-xs">
                <img
                  src="/images/gulab-jamun.webp"
                  alt="Traditional Gulab Jamun"
                  width={150}
                  height={120}
                  className="h-24 w-auto object-contain"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
