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
        className="h-6 w-6 text-white"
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
        className="h-6 w-6 text-white"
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
        className="h-6 w-6 text-white"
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
        className="h-6 w-6 text-white"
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
      className="relative flex min-h-[100svh] w-full items-center overflow-hidden bg-[#24160D] pb-10 sm:pb-14"
    >
      {/* Full-Bleed Background Food Spread */}
      <Image
        src="/images/hero-spread.webp"
        alt="MFC signature spread featuring masala dosa, biryani, chocolate cake, croissants, burger, milkshake, and laddoos"
        fill
        priority
        sizes="100vw"
        className="object-cover object-right lg:object-[72%_center]"
      />

      {/* Directional Warm-Espresso Scrim: strong left behind text, natural bright food on right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(36,22,13,0.92)_0%,rgba(42,26,15,0.78)_32%,rgba(42,26,15,0.22)_52%,rgba(36,22,13,0)_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/45 via-black/15 to-transparent"
      />

      {/* Foreground Content */}
      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-5 pb-14 pt-28 sm:px-8 lg:px-10 lg:pb-16 lg:pt-32">
        <div className="max-w-xl">
          {/* Eyebrow */}
          <div className="flex items-center gap-3.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#F5B06C] sm:text-xs">
              Sri Manikanta Sweets &amp; Bakery
            </span>
            <span className="h-[1px] w-12 bg-[#F97316]/65 sm:w-16" aria-hidden="true" />
          </div>

          {/* Editorial Serif Headline */}
          <h1 className="mt-5 font-serif text-[42px] font-bold leading-[1.06] tracking-[-0.02em] text-white sm:text-[52px] lg:text-[62px] xl:text-[68px]">
            A Complete
            <br />
            Food Destination,
            <br />
            <span className="text-[#F97316]">Since 1996</span>
          </h1>

          {/* Supporting Copy */}
          <p className="mt-5 max-w-md text-[15.5px] leading-relaxed text-white/90 sm:text-[17.5px]">
            Sweets, bakery delights, restaurant dining and catering for every occasion.
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              href="/menu"
              className="inline-flex items-center gap-2.5 rounded-xl bg-saffron px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-saffron-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron focus-visible:ring-offset-2 focus-visible:ring-offset-[#24160D] sm:text-[15px]"
            >
              <Utensils className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Explore Menu</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <Link
              href="/branches"
              className="inline-flex items-center gap-2 rounded-xl border border-white/45 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#24160D] sm:text-[15px]"
            >
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Find a Branch</span>
            </Link>
          </div>

          {/* 4-Pillar Strip */}
          <div className="mt-12 grid grid-cols-2 gap-y-5 border-t border-white/15 pt-7 sm:grid-cols-4 sm:gap-y-0 sm:divide-x sm:divide-white/20">
            {PILLARS.map((pillar, idx) => (
              <div
                key={pillar.label}
                className={`flex flex-col items-center px-2 text-center ${
                  idx === 0 ? "sm:pl-0" : ""
                } ${idx === PILLARS.length - 1 ? "sm:pr-0" : ""}`}
              >
                {pillar.icon}
                <span className="mt-2 text-xs font-medium text-white/95 sm:text-[12.5px]">
                  {pillar.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Swooping Multi-Layered Orange & Peach Wave Emerging into Categories (#FDF7F0) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 overflow-hidden leading-none"
      >
        <svg
          viewBox="0 0 1440 150"
          preserveAspectRatio="none"
          className="block h-16 w-full sm:h-24 lg:h-28"
        >
          {/* Outer warm orange ribbon */}
          <path
            d="M0,36 C360,126 780,108 1180,26 C1300,2 1385,-2 1440,6 L1440,150 L0,150 Z"
            fill="#F39A52"
            fillOpacity="0.88"
          />
          {/* Middle soft peach ribbon */}
          <path
            d="M0,54 C360,136 785,118 1195,42 C1310,20 1390,14 1440,22 L1440,150 L0,150 Z"
            fill="#FBD7B8"
          />
          {/* Foreground cream wave matching TwoFloorSection (#FDF7F0) */}
          <path
            d="M0,74 C365,146 800,130 1215,58 C1325,38 1395,32 1440,38 L1440,150 L0,150 Z"
            fill="#FDF7F0"
          />
        </svg>
      </div>
    </section>
  );
}
