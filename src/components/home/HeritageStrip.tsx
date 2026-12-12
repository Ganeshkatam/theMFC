import React from "react";
import type { BrandInfo } from "@/lib/types";

export function HeritageStrip({ brand }: { brand: BrandInfo }) {
  return (
    <section
      aria-label="Heritage and verified trust strip"
      className="border-b border-border-warm bg-parchment py-12"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {brand.heritagePillars.slice(0, 4).map((pillar) => (
            <div
              key={pillar}
              className="rounded-xl border border-border-warm bg-surface px-4 py-3.5 text-xs font-medium leading-relaxed text-espresso"
            >
              {pillar}
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border-warm pt-5 text-xs text-cocoa">
          <span>
            Founders:{" "}
            <strong className="font-semibold text-espresso">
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
    </section>
  );
}
