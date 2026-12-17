import Link from "next/link";
import Image from "next/image";
import { ArrowRight, MapPin, Utensils } from "lucide-react";
import type { Branch, BrandInfo } from "@/lib/types";

interface HeroSectionProps {
  brand: BrandInfo;
  flagship: Branch;
}

const PILLARS = [
  {
    label: "Sweets & Bakery",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-6 w-6 text-[#D95B16]"
        aria-hidden="true"
      >
        <path d="M6 13.87A4 4 0 0 1 7.41 6a5.11 5.11 0 0 1 1.05-1.54 5 5 0 0 1 7.08 0A5.11 5.11 0 0 1 16.59 6 4 4 0 0 1 18 13.87V21H6Z" />
        <line x1="6" y1="17" x2="18" y2="17" />
      </svg>
    ),
  },
  {
    label: "Restaurant Dining",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-6 w-6 text-[#D95B16]"
        aria-hidden="true"
      >
        <path d="M12 4a2 2 0 0 1 2 2" />
        <path d="M12 4a2 2 0 0 0-2 2" />
        <path d="M4 17a8 8 0 0 1 16 0" />
        <line x1="2" y1="19" x2="22" y2="19" />
      </svg>
    ),
  },
  {
    label: "Custom Cakes",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-6 w-6 text-[#D95B16]"
        aria-hidden="true"
      >
        <path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8" />
        <path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1" />
        <path d="M2 21h20" />
        <path d="M7 8v3" />
        <path d="M12 8v3" />
        <path d="M17 8v3" />
        <path d="M7 4h.01" />
        <path d="M12 4h.01" />
        <path d="M17 4h.01" />
      </svg>
    ),
  },
  {
    label: "Catering & Events",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-6 w-6 text-[#D95B16]"
        aria-hidden="true"
      >
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
];

export function HeroSection({ brand: _brand, flagship: _flagship }: HeroSectionProps) {
  return (
    <section
      aria-label="MFC Hero Banner"
      className="relative w-full overflow-hidden bg-[#FDF7F0] border-b border-[#EFE3D7]"
    >
      <div className="mx-auto max-w-[1440px]">
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:min-h-[540px]">
          {/* Left Content Panel */}
          <div className="relative z-10 flex flex-col justify-center bg-[#FDF7F0] px-5 py-10 sm:px-8 sm:py-12 lg:col-span-6 lg:py-14 lg:pl-12 lg:pr-6 xl:pl-16">
            {/* Eyebrow */}
            <div className="flex items-center gap-3.5">
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.12em] text-[#D95B16]">
                Sri Manikanta Sweets &amp; Bakery
              </span>
              <span className="h-[1px] w-12 sm:w-16 bg-[#D95B16]/55" aria-hidden="true" />
            </div>

            {/* Editorial Serif Headline */}
            <h1 className="mt-4 font-serif text-[38px] font-bold leading-[1.08] tracking-[-0.015em] text-[#2A1810] sm:text-[48px] xl:text-[56px]">
              A Complete
              <br />
              Food Destination,
              <br />
              <span className="text-[#D95B16]">Since 1996</span>
            </h1>

            {/* Supporting Copy */}
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#3F2E26] sm:text-[17px]">
              Sweets, bakery delights, restaurant dining and catering for every occasion.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <Link
                href="/menu"
                className="inline-flex items-center gap-2.5 rounded-lg bg-[#D95B16] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BF4B0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D95B16] focus-visible:ring-offset-2 sm:text-[15px]"
              >
                <Utensils className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Explore Menu</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>

              <Link
                href="/branches"
                className="inline-flex items-center gap-2 rounded-lg border border-[#D95B16]/75 bg-white/85 px-5 py-3 text-sm font-semibold text-[#2A1810] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D95B16] focus-visible:ring-offset-2 sm:text-[15px]"
              >
                <MapPin className="h-4 w-4 shrink-0 fill-[#D95B16] text-[#D95B16]" aria-hidden="true" />
                <span>Find a Branch</span>
              </Link>
            </div>

            {/* 4-Pillar Strip */}
            <div className="mt-9 grid grid-cols-2 gap-y-4 border-t border-[#EFE3D7] pt-6 sm:grid-cols-4 sm:gap-y-0 sm:divide-x sm:divide-[#E5D5C5]">
              {PILLARS.map((pillar, idx) => (
                <div
                  key={pillar.label}
                  className={`flex flex-col items-center text-center px-2 ${
                    idx === 0 ? "sm:pl-0" : ""
                  } ${idx === PILLARS.length - 1 ? "sm:pr-0" : ""}`}
                >
                  {pillar.icon}
                  <span className="mt-2 text-xs font-medium text-[#2A1810] sm:text-[12.5px]">
                    {pillar.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Food Spread Panel */}
          <div className="relative min-h-[280px] sm:min-h-[360px] lg:col-span-6 lg:min-h-full">
            <Image
              src="/images/hero-spread.webp"
              alt="MFC signature spread featuring masala dosa, biryani, chocolate cake, croissants, burger, milkshake, and laddoos"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover object-center"
            />

            {/* Curved Cream-to-Orange Wave Divider (Desktop) */}
            <svg
              viewBox="0 0 120 600"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-px z-10 hidden h-full w-24 lg:block xl:w-28"
            >
              <path
                d="M0,0 L72,0 C18,160 12,380 96,600 L0,600 Z"
                fill="#FDF7F0"
              />
              <path
                d="M72,0 C18,160 12,380 96,600"
                fill="none"
                stroke="#F27B21"
                strokeWidth="10"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
