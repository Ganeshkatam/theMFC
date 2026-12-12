"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { ArrowRight, MapPin, Star, UtensilsCrossed } from "lucide-react";
import { gsap, useGSAP } from "@/lib/gsap";
import type { Branch, BrandInfo } from "@/lib/types";

const QUICK_CATEGORIES = [
  { href: "/sweets", label: "Sweets", sub: "Pootharekulu, Halwa, Laddu" },
  { href: "/namkeen", label: "Namkeen", sub: "Murukku, Bhakarwadi, Janthikalu" },
  { href: "/bakery", label: "Bakery & Cakes", sub: "Custom Cakes, Rose Milk" },
  { href: "/food-court", label: "Food Court", sub: "Biryani, Tandoori, Chinese" },
];

export function HeroSection({
  brand,
  flagship,
}: {
  brand: BrandInfo;
  flagship: Branch;
}) {
  const containerRef = useRef<HTMLElement>(null);
  const liveStatus = flagship.liveStatus ?? {
    isOpen: false,
    label: "Call to confirm",
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({
          defaults: { ease: "power3.out", duration: 0.4 },
        });
        tl.from(".hero-stagger", {
          opacity: 0,
          y: 12,
          stagger: 0.06,
          clearProps: "transform,opacity",
        });
      });
    },
    { scope: containerRef }
  );

  return (
    <section
      ref={containerRef}
      className="border-b border-border-warm bg-gradient-to-b from-parchment to-white"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10 lg:px-10 lg:py-12">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          {/* Left Compact Storefront Intro */}
          <div className="lg:col-span-7">
            <div className="hero-stagger mb-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                Since {brand.foundedDate}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border-warm bg-white px-3 py-1 text-xs font-medium text-charcoal">
                <span
                  className={`h-2 w-2 rounded-full ${
                    liveStatus.isOpen ? "bg-deep-green" : "bg-maroon"
                  }`}
                />
                {flagship.shortName}: <strong>{liveStatus.label}</strong>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-border-warm bg-white px-3 py-1 text-xs font-semibold text-charcoal">
                <Star className="h-3.5 w-3.5 fill-gold text-gold" />
                4.0★ (3.9K Google)
              </span>
            </div>

            <h1 className="hero-stagger font-serif text-3xl font-bold leading-tight tracking-tight text-charcoal sm:text-4xl lg:text-[2.75rem]">
              Fresh Andhra sweets, bakery &amp; family dining—ready to order.
            </h1>

            <p className="hero-stagger mt-3 max-w-xl text-sm leading-relaxed text-grey sm:text-base">
              Serving <strong className="text-charcoal">Thagarapuvalasa, Sangivalasa, and Pydibhimavaram</strong> with locally crafted sweets, custom celebration cakes, and two-story family dining.
            </p>

            <div className="hero-stagger mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="#menu-ledger"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-maroon px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-maroon-deep"
              >
                <UtensilsCrossed className="h-4 w-4" />
                Order Now
              </Link>
              <Link
                href="#branches-panel"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-border-warm bg-white px-4 py-2.5 text-sm font-semibold text-charcoal transition-colors hover:border-maroon hover:text-maroon"
              >
                <MapPin className="h-4 w-4 text-maroon" />
                Find a Branch
              </Link>
            </div>
          </div>

          {/* Right Quick-Order Category Grid (replaces empty placeholder box) */}
          <div className="hero-stagger grid grid-cols-2 gap-3 lg:col-span-5">
            {QUICK_CATEGORIES.map((cat) => (
              <Link
                key={cat.href}
                href={cat.href}
                className="group mfc-card-shadow flex flex-col justify-between rounded-[14px] border border-border-warm bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-gold"
              >
                <div>
                  <span className="text-sm font-bold text-charcoal group-hover:text-maroon">
                    {cat.label}
                  </span>
                  <p className="mt-1 text-xs text-grey">{cat.sub}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold">
                  Browse
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
