import React from "react";
import Link from "next/link";
import { ArrowRight, Award, Leaf, Users } from "lucide-react";
import type { BrandInfo } from "@/lib/types";

const HERITAGE_VALUES = [
  {
    label: "Authentic Taste",
    Icon: Award,
  },
  {
    label: "Quality First",
    Icon: Leaf,
  },
  {
    label: "People's Trust",
    Icon: Users,
  },
] as const;

function HeritageValues() {
  return (
    <div className="mt-8 grid max-w-md grid-cols-3 divide-x divide-[#D9C7B5] py-1">
      {HERITAGE_VALUES.map(({ label, Icon }, idx) => (
        <div
          key={label}
          className={`flex flex-col items-center px-2 text-center ${
            idx === 0 ? "pl-0" : ""
          } ${idx === HERITAGE_VALUES.length - 1 ? "pr-0" : ""}`}
        >
          <Icon
            className="h-6 w-6 text-[#D95B16]"
            strokeWidth={1.7}
            aria-hidden="true"
          />
          <span className="mt-2.5 text-xs font-bold leading-snug text-[#2A1810] sm:text-[13px]">
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}

function HeritageContent() {
  return (
    <div className="relative z-10 md:col-span-6 lg:col-span-5">
      {/* Eyebrow + thin orange rule */}
      <div className="flex items-center gap-3.5">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
          Our Heritage
        </span>
        <span
          className="h-[1px] w-16 bg-[#D99B62]/70 sm:w-20"
          aria-hidden="true"
        />
      </div>

      {/* Main Serif Heading */}
      <h2 className="mt-3.5 font-serif text-[34px] font-bold leading-[1.1] tracking-[-0.015em] text-charcoal sm:text-[42px] xl:text-[48px]">
        The Legacy of MFC
      </h2>

      {/* Description */}
      <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#3D2E27] sm:text-[16px]">
        A trusted name for authentic biryanis, charcoal grills and family
        dining, built on quality, tradition and people&apos;s love for decades.
      </p>

      {/* Three Value Propositions */}
      <HeritageValues />

      {/* Primary CTA */}
      <div className="mt-8">
        <Link
          href="/branches"
          className="inline-flex items-center gap-2.5 rounded-xl border border-[#D95B16]/75 bg-white/55 px-6 py-3 text-sm font-bold text-[#D95B16] transition-colors hover:bg-[#D95B16] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
        >
          <span>Our Story</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

function HeritageIllustration({ brandName }: { brandName: string }) {
  return (
    <div className="relative md:col-span-6 lg:col-span-7">
      <div className="relative overflow-hidden">
        <img
          src="/images/heritage-storefront.webp"
          alt={`Conceptual sepia architectural illustration of the ${brandName} storefront with tree and courtyard`}
          width={1029}
          height={710}
          loading="lazy"
          className="mx-auto h-auto max-h-[230px] w-auto object-contain mix-blend-multiply md:max-h-none md:w-full"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#FAF1E4] to-transparent sm:w-24"
        />
      </div>
    </div>
  );
}

export function HeritageSection({ brand }: { brand: BrandInfo }) {
  return (
    <section
      id="our-story"
      aria-label="Our Heritage — The Legacy of MFC"
      className="relative scroll-mt-[74px] overflow-hidden bg-[radial-gradient(circle_at_25%_30%,#FDF8F0_0%,#FAF1E4_62%,#F6E8D6_100%)] py-10 sm:py-14 lg:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-8">
          <HeritageContent />
          <HeritageIllustration brandName={brand.shortName} />
        </div>
      </div>
    </section>
  );
}
