"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CakeSlice, Utensils } from "lucide-react";
import { gsap, useGSAP } from "@/lib/gsap";
import type { FloorShowcase } from "@/lib/types";

type FloorKey = "ground" | "first";

export function TwoFloorSection({
  floorShowcase,
}: {
  floorShowcase: FloorShowcase;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [activeFloor, setActiveFloor] = useState<FloorKey>("ground");
  const { ground, first } = floorShowcase;

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".floor-card", {
          opacity: 0,
          y: 20,
          duration: 0.45,
          stagger: 0.12,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 82%",
            once: true,
          },
        });
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      className="border-b border-border-warm bg-parchment py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-maroon">
              Thagarapuvalasa Flagship
            </p>
            <h2 className="mt-1.5 font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
              Two Floors, One Hospitality Tradition
            </h2>
          </div>
          <p className="max-w-md text-sm text-grey">
            Ground-floor sweets and bakery counter paired with upstairs casual family dining.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Ground Floor */}
          <div
            onMouseEnter={() => setActiveFloor("ground")}
            className={`floor-card mfc-card-shadow flex flex-col justify-between rounded-[16px] border bg-surface p-7 transition-all duration-200 ${
              activeFloor === "ground"
                ? "border-maroon/40 -translate-y-0.5"
                : "border-border-warm"
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-parchment px-3 py-1 text-xs font-semibold text-maroon">
                  <CakeSlice className="h-3.5 w-3.5" />
                  {ground.badge}
                </span>
                <span className="text-xs font-medium text-grey">
                  {ground.hours}
                </span>
              </div>

              <h3 className="mt-5 font-serif text-2xl font-semibold text-charcoal">
                {ground.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-grey">
                {ground.description}
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {ground.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-[4px] border border-border-warm bg-cream px-2.5 py-1 text-xs font-medium text-charcoal"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-7 border-t border-border-warm pt-4">
              <Link
                href="/bakery"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-maroon hover:underline"
              >
                Explore Sweets &amp; Bakery
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* First Floor */}
          <div
            onMouseEnter={() => setActiveFloor("first")}
            className={`floor-card mfc-card-shadow flex flex-col justify-between rounded-[16px] border bg-maroon p-7 text-cream transition-all duration-200 ${
              activeFloor === "first"
                ? "border-gold/70 -translate-y-0.5"
                : "border-maroon"
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-maroon-deep px-3 py-1 text-xs font-semibold text-gold">
                  <Utensils className="h-3.5 w-3.5" />
                  {first.badge}
                </span>
                <span className="text-xs font-medium text-cream/80">
                  {first.hours}
                </span>
              </div>

              <h3 className="mt-5 font-serif text-2xl font-semibold text-cream">
                {first.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-cream/85">
                {first.description}
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {first.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-[4px] border border-gold/30 bg-maroon-deep/70 px-2.5 py-1 text-xs font-medium text-cream"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-7 border-t border-cream/15 pt-4">
              <Link
                href="/menu"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-gold hover:underline"
              >
                Explore Food Court
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
