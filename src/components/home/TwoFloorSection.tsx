"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, CakeSlice, Utensils } from "lucide-react";
import { gsap, useGSAP } from "@/lib/gsap";
import type { FloorShowcase } from "@/lib/types";

export function TwoFloorSection({
  floorShowcase,
}: {
  floorShowcase: FloorShowcase;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const { ground, first } = floorShowcase;

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".floor-card", {
          opacity: 0,
          y: 16,
          duration: 0.4,
          stagger: 0.1,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 85%",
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
      className="border-b border-border-warm bg-parchment py-12 sm:py-16"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              Thagarapuvalasa Flagship
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-charcoal sm:text-3xl">
              Two Floors, One Experience
            </h2>
          </div>
          <p className="max-w-md text-sm text-grey">
            Ground-floor sweets &amp; bakery counter paired with upstairs family dining.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Ground Floor */}
          <div className="floor-card mfc-card-shadow flex flex-col justify-between rounded-[16px] border border-border-warm bg-white p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                  <CakeSlice className="h-3.5 w-3.5" />
                  {ground.badge}
                </span>
                <span className="text-xs font-medium text-grey">{ground.hours}</span>
              </div>

              <h3 className="mt-4 font-serif text-xl font-bold text-charcoal sm:text-2xl">
                {ground.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-grey">
                {ground.description}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {ground.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-gray-100 px-2.5 py-1 text-xs font-medium text-charcoal"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-5 border-t border-gray-100 pt-4">
              <Link
                href="/bakery"
                className="inline-flex items-center gap-1 text-sm font-semibold text-maroon hover:underline"
              >
                Explore Sweets &amp; Bakery
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* First Floor */}
          <div className="floor-card mfc-card-shadow flex flex-col justify-between rounded-[16px] border border-maroon/20 bg-white p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-maroon">
                  <Utensils className="h-3.5 w-3.5" />
                  {first.badge}
                </span>
                <span className="text-xs font-medium text-grey">{first.hours}</span>
              </div>

              <h3 className="mt-4 font-serif text-xl font-bold text-charcoal sm:text-2xl">
                {first.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-grey">
                {first.description}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {first.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-gray-100 px-2.5 py-1 text-xs font-medium text-charcoal"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-5 border-t border-gray-100 pt-4">
              <Link
                href="/food-court"
                className="inline-flex items-center gap-1 text-sm font-semibold text-maroon hover:underline"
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
