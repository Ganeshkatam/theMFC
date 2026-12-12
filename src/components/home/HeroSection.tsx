"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Camera, MapPin, Star } from "lucide-react";
import type { Branch, BrandInfo } from "@/lib/types";

export function HeroSection({
  brand,
  flagship,
}: {
  brand: BrandInfo;
  flagship: Branch;
}) {
  const liveStatus = flagship.liveStatus ?? {
    isOpen: false,
    label: "Call to confirm",
  };

  return (
    <section className="border-b border-border-warm bg-cream">
      <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-12 lg:px-8 lg:py-20">
        {/* Left Editorial Column */}
        <div className="lg:col-span-7">
          <div className="mb-5 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-[4px] border border-gold/60 bg-ivory px-3 py-1 text-xs font-semibold text-maroon">
              Since {brand.foundedDate}
            </span>

            <span className="inline-flex items-center gap-2 rounded-[4px] border border-border-warm bg-surface px-3 py-1 text-xs font-medium text-charcoal">
              <span
                className={`h-2 w-2 rounded-full ${
                  liveStatus.isOpen ? "bg-deep-green" : "bg-maroon"
                }`}
              />
              {flagship.shortName}:{" "}
              <strong className="font-semibold">{liveStatus.label}</strong>
            </span>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="font-serif text-[36px] font-bold leading-[1.12] tracking-tight text-charcoal sm:text-[48px] lg:text-[54px]"
          >
            Traditional Andhra sweets,{" "}
            <span className="text-maroon">fresh bakery &amp; family dining</span>{" "}
            across Bheemunipatnam.
          </motion.h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-grey sm:text-[18px]">
            {brand.originStory}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="#menu-ledger"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-maroon px-6 py-3 text-sm font-semibold text-cream transition-all duration-200 hover:-translate-y-0.5 hover:bg-maroon-deep"
            >
              Order Online / Menu
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="#branches-panel"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-maroon/30 bg-surface px-5 py-3 text-sm font-semibold text-maroon transition-all duration-200 hover:-translate-y-0.5 hover:border-maroon"
            >
              <MapPin className="h-4 w-4" />
              Visit Branches
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border-warm pt-5 text-xs text-grey">
            {brand.reputationHighlights.map((highlight, idx) => (
              <span
                key={highlight}
                className={
                  idx === 0
                    ? "inline-flex items-center gap-1.5 font-semibold text-charcoal"
                    : undefined
                }
              >
                {idx === 0 && (
                  <Star className="h-3.5 w-3.5 fill-gold text-gold" />
                )}
                {highlight}
              </span>
            ))}
          </div>
        </div>

        {/* Right Hero Card (16px radius, subtle shadow) */}
        <div className="lg:col-span-5">
          <div className="mfc-card-shadow flex aspect-[4/4.3] flex-col justify-between rounded-[16px] bg-ivory p-7">
            <div className="flex items-center justify-between text-xs font-medium text-grey">
              <span>{flagship.shortName} Flagship</span>
              <span className="font-semibold text-maroon">
                Est. {brand.foundedYear}
              </span>
            </div>

            <div className="my-auto flex flex-col items-center text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-surface text-maroon shadow-xs">
                <Camera className="h-6 w-6" />
              </div>
              <p className="font-serif text-2xl font-semibold text-charcoal">
                On-Site Photography Coming Soon
              </p>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-grey">
                We never use generic stock food photos. Real kitchen, sweet counter, and two-story dining photography will be added after our on-site shoot.
              </p>
            </div>

            <div className="border-t border-border-warm pt-4 text-xs text-grey">
              <p className="font-semibold text-charcoal">{flagship.address}</p>
              <p className="mt-1">{flagship.hoursSummary}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
