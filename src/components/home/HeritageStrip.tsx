"use client";

import React, { useState } from "react";
import { Pause, Play } from "lucide-react";
import type { BrandInfo } from "@/lib/types";

export function HeritageStrip({ brand }: { brand: BrandInfo }) {
  const [paused, setPaused] = useState(false);
  const pillars = brand.heritagePillars;

  return (
    <section
      aria-label="Heritage and verified trust strip"
      className="border-b border-espresso/10 bg-parchment py-6"
    >
      {/* Marquee Row with WCAG Pause Control */}
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? "Play heritage strip" : "Pause heritage strip"}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-espresso/20 bg-ivory text-espresso transition-colors hover:border-maroon hover:text-maroon"
        >
          {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
        </button>

        <div className="relative flex-1 overflow-hidden">
          <div
            className="mfc-marquee-track gap-8 text-xs font-semibold uppercase tracking-[0.14em] text-cocoa"
            data-paused={paused ? "true" : "false"}
          >
            {[...pillars, ...pillars].map((pillar, i) => (
              <span key={i} className="flex shrink-0 items-center gap-8 whitespace-nowrap">
                <span>{pillar}</span>
                <span aria-hidden="true" className="text-turmeric">
                  ◆
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Official Channels Row */}
      <div className="mx-auto mt-5 flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-espresso/10 px-4 pt-4 text-xs text-cocoa sm:px-6 lg:px-8">
        <span>
          Founders:{" "}
          <strong className="font-semibold text-espresso">
            {brand.founders.join(" & ")}
          </strong>
        </span>
        <div className="flex flex-wrap items-center gap-4 font-semibold text-maroon">
          <a
            href={brand.socials.youtube}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            Official YouTube (Factory &amp; Sweets)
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
            IndiaMART B2B Catalog
          </a>
        </div>
      </div>
    </section>
  );
}
