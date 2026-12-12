"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform } from "framer-motion";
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
  const frameRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: frameRef,
    offset: ["start start", "end start"],
  });
  const frameY = useTransform(scrollYProgress, [0, 1], [0, 36]);

  return (
    <section
      ref={frameRef}
      className="relative overflow-hidden border-b border-espresso/10 bg-ivory"
    >
      {/* Subtle parchment radial warmth — no synthetic gradients */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(242,233,216,0.9),transparent_60%)]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
        {/* Left Editorial Column */}
        <div className="lg:col-span-7">
          {/* Heritage Crest + Live Branch Status */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="mb-6 flex flex-wrap items-center gap-3"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-turmeric/60 bg-parchment px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-maroon">
              <span className="h-1.5 w-1.5 rounded-full bg-turmeric" />
              Since {brand.foundedDate}
            </span>

            <span className="inline-flex items-center gap-2 rounded-full border border-espresso/15 bg-ivory px-3 py-1 text-xs font-medium text-espresso">
              <span
                className={`h-2 w-2 rounded-full ${
                  liveStatus.isOpen ? "bg-leaf" : "bg-maroon"
                }`}
              />
              <span>
                {flagship.shortName}:{" "}
                <strong className="font-semibold">{liveStatus.label}</strong>
              </span>
            </span>
          </motion.div>

          {/* Staggered Serif Headline */}
          <h1 className="font-serif text-4xl font-semibold leading-[1.06] tracking-tight text-espresso sm:text-5xl lg:text-6xl">
            <motion.span
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="block"
            >
              Traditional Andhra sweets,
            </motion.span>
            <motion.span
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.18 }}
              className="block text-maroon"
            >
              fresh bakery &amp; family dining
            </motion.span>
            <motion.span
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.28 }}
              className="block"
            >
              across Bheemunipatnam.
            </motion.span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.36 }}
            className="mt-5 max-w-xl text-base leading-relaxed text-cocoa sm:text-lg"
          >
            {brand.originStory}
          </motion.p>

          {/* Primary Actions */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.44 }}
            className="mt-8 flex flex-wrap items-center gap-3.5"
          >
            <Link
              href="#menu-ledger"
              className="inline-flex items-center gap-2 rounded-full bg-maroon px-6 py-3 text-sm font-semibold text-ivory shadow-xs transition-colors hover:bg-maroon-deep"
            >
              Explore Menu Ledger
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="#branches-panel"
              className="inline-flex items-center gap-2 rounded-full border border-espresso/20 bg-parchment px-5 py-3 text-sm font-semibold text-espresso transition-colors hover:border-maroon hover:text-maroon"
            >
              <MapPin className="h-4 w-4 text-maroon" />
              Visit Branches
            </Link>
          </motion.div>

          {/* Grounded Reputation Strip */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.55 }}
            className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-espresso/10 pt-5 text-xs text-cocoa"
          >
            {brand.reputationHighlights.map((highlight, idx) => (
              <span
                key={highlight}
                className={
                  idx === 0
                    ? "inline-flex items-center gap-1.5 font-medium text-espresso"
                    : undefined
                }
              >
                {idx === 0 && (
                  <Star className="h-3.5 w-3.5 fill-turmeric text-turmeric" />
                )}
                {highlight}
              </span>
            ))}
          </motion.div>
        </div>

        {/* Right Framed Visual Showcase Slot (Zero Fake Photos) */}
        <motion.div
          style={{ y: frameY }}
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" }}
          className="lg:col-span-5"
        >
          <div className="relative rounded-2xl border border-turmeric/45 bg-parchment p-3 shadow-sm">
            <div className="flex aspect-[4/5] flex-col justify-between rounded-xl border border-espresso/15 bg-ivory p-6 sm:p-8">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.16em] text-cocoa">
                <span>Thagarapuvalasa Flagship</span>
                <span className="font-semibold text-maroon">1996 — 2026</span>
              </div>

              <div className="my-auto flex flex-col items-center text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-turmeric/60 bg-parchment text-maroon">
                  <Camera className="h-6 w-6" />
                </div>
                <p className="font-serif text-2xl font-semibold text-espresso">
                  On-Site Photography Coming Soon
                </p>
                <p className="mt-2 max-w-xs text-xs leading-relaxed text-cocoa">
                  We never use generic stock food photos. Real kitchen, sweet counter, and two-story dining photography will appear here once captured on-site.
                </p>
              </div>

              <div className="border-t border-espresso/10 pt-4 text-xs text-cocoa">
                <p className="font-semibold text-espresso">
                  {flagship.address}
                </p>
                <p className="mt-0.5">{flagship.hoursSummary}</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
