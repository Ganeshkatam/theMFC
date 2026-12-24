import React from "react";
import Link from "next/link";
import { ArrowRight, MapPin, ShoppingBag, Store, Utensils } from "lucide-react";
import type { Branch } from "@/lib/types";

export function BranchesSwitcherSection({
  branches,
}: {
  branches: Branch[];
}) {
  if (!branches || branches.length === 0) return null;

  return (
    <section
      id="branches-panel"
      aria-label="Our Branches"
      className="relative scroll-mt-[74px] overflow-hidden bg-[radial-gradient(circle_at_50%_20%,#FFFDF9_0%,#FDF5EA_62%,#F8E9D6_100%)] py-14 sm:py-16 lg:py-20"
    >
      {/* Top-Left Subtle Botanical Line Art */}
      <svg
        viewBox="0 0 120 90"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-20 w-28 opacity-40 sm:h-24 sm:w-32"
      >
        <g stroke="#D99B62" strokeWidth="1.4" strokeLinecap="round">
          <path d="M4,6 C26,18 46,34 68,54" />
          <path d="M22,18 C14,24 14,34 24,36 C28,28 26,22 22,18 Z" />
          <path d="M36,28 C44,20 54,22 54,32 C46,34 40,32 36,28 Z" />
          <path d="M46,38 C38,44 38,54 48,56 C52,48 50,42 46,38 Z" />
        </g>
      </svg>

      <div className="relative z-10 mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        {/* Centered Header */}
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex flex-col items-center">
            <Store
              className="h-6 w-6 text-[#D95B16]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="mt-1.5 flex items-center gap-3">
              <span
                className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14"
                aria-hidden="true"
              />
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
                Our Branches
              </span>
              <span
                className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14"
                aria-hidden="true"
              />
            </div>
          </div>

          <h2 className="mt-3.5 font-serif text-[34px] font-bold leading-[1.1] tracking-[-0.015em] text-[#4A0E14] sm:text-[44px] lg:text-[50px]">
            Our Outlets Across{" "}
            <span className="italic text-[#D95B16]">the City</span>
          </h2>

          <p className="mx-auto mt-3.5 max-w-xl text-[14.5px] leading-relaxed text-[#3D2E27] sm:text-[16px]">
            Visit either of our MFC restaurant outlets for freshly prepared
            biryanis, curries, grills and family dining.
          </p>
        </div>

        {/* 3-Column Branch Cards from Authoritative Database Records */}
        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {branches.map((branch) => {
            const hasDineIn = branch.floors.some((f) =>
              /restaurant|food court|dining/i.test(f)
            );
            const photoSrc = branch.imageUrl || "/images/experience-dining.webp";

            return (
              <Link
                key={branch.id}
                href={`/branches/${branch.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6CEB4] bg-[#FFFBF5] shadow-[0_8px_24px_rgba(74,14,20,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D95B16]/55 hover:shadow-[0_12px_30px_rgba(74,14,20,0.09)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F2E4D5]">
                  <img
                    src={photoSrc}
                    alt={`${branch.name} outlet`}
                    loading="lazy"
                    className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                  />
                  {branch.liveStatus && (
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#2A1810] shadow-xs">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          branch.liveStatus.isOpen ? "bg-leaf" : "bg-[#D95B16]"
                        }`}
                      />
                      {branch.liveStatus.label}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 items-start justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <div className="flex items-start gap-2">
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#D95B16]"
                        aria-hidden="true"
                      />
                      <h3 className="font-serif text-lg font-bold leading-snug text-[#2A1810]">
                        {branch.shortName}
                      </h3>
                    </div>
                    <p className="mt-1 line-clamp-2 pl-6 text-xs leading-relaxed text-[#5C4940]">
                      {branch.address} — PIN {branch.pin}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col gap-1.5">
                    {hasDineIn && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FCE7D2]/85 px-2.5 py-1 text-[11px] font-semibold text-[#4A0E14]">
                        <Utensils
                          className="h-3 w-3 text-[#D95B16]"
                          aria-hidden="true"
                        />
                        Dine-In
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FCE7D2]/85 px-2.5 py-1 text-[11px] font-semibold text-[#4A0E14]">
                      <ShoppingBag
                        className="h-3 w-3 text-[#D95B16]"
                        aria-hidden="true"
                      />
                      Takeaway
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Bottom CTA */}
        <div className="mt-9 flex justify-center">
          <Link
            href="/branches"
            className="inline-flex items-center gap-2 rounded-full bg-[#D95B16] px-7 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            <span>View All Branches</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
