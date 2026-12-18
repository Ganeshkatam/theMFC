"use client";

import React, { useRef } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import type { BrandInfo } from "@/lib/types";

export function HeritageStrip({ brand }: { brand: BrandInfo }) {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".pillar-card", {
          opacity: 0,
          y: 14,
          duration: 0.35,
          stagger: 0.08,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 88%",
            once: true,
          },
        });
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      id="our-story"
      ref={sectionRef}
      aria-label="Heritage and verified trust strip"
      className="relative overflow-hidden bg-parchment pb-20 pt-10 sm:pb-24 sm:pt-12"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {brand.heritagePillars.slice(0, 4).map((pillar) => (
            <div
              key={pillar}
              className="pillar-card rounded-[12px] border border-border-warm bg-surface px-4 py-3.5 text-xs font-medium leading-relaxed text-charcoal"
            >
              {pillar}
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border-warm pt-5 text-xs text-grey">
          <span>
            Founders:{" "}
            <strong className="font-semibold text-charcoal">
              {brand.founders.join(" & ")}
            </strong>{" "}
            · GSTIN: {brand.gstin}
          </span>
          <div className="flex flex-wrap items-center gap-5 font-semibold text-maroon">
            <a
              href={brand.socials.youtube}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              YouTube
            </a>
            <a
              href={brand.socials.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              Instagram
            </a>
            <a
              href={brand.socials.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              Facebook
            </a>
            <a
              href={brand.socials.indiamart}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              IndiaMART
            </a>
          </div>
        </div>
      </div>

      {/* Organic Wave Transition into Branches Switcher */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden leading-none text-ivory"
      >
        <svg
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
          className="block h-12 w-full sm:h-16"
        >
          <path
            d="M0,30 C320,76 760,10 1120,48 C1280,64 1380,42 1440,34 L1440,80 L0,80 Z"
            fill="currentColor"
          />
        </svg>
      </div>
    </section>
  );
}
