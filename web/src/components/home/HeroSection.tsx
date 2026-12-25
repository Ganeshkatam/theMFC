import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChefHat, MapPin, TicketPercent, Users, Utensils } from "lucide-react";
import type { Branch, BrandInfo } from "@/lib/types";

interface HeroSectionProps {
  brand: BrandInfo;
  flagship: Branch;
}

const PILLARS = [
  {
    label: "Dine-In",
    sublabel: "Restaurant",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-7 w-7 text-[#F5B06C]"
        aria-hidden="true"
      >
        <path d="M12 4a1.5 1.5 0 0 1 1.5 1.5" />
        <path d="M12 4a1.5 1.5 0 0 0-1.5 1.5" />
        <path d="M4 16a8 8 0 0 1 16 0" />
        <line x1="2.5" y1="18.5" x2="21.5" y2="18.5" />
      </svg>
    ),
  },
  {
    label: "Multi-Cuisine",
    sublabel: "Menu",
    icon: <ChefHat className="h-7 w-7 text-[#F5B06C]" strokeWidth={1.75} aria-hidden="true" />,
  },
  {
    label: "Family Friendly",
    sublabel: "Dining",
    icon: <Users className="h-7 w-7 text-[#F5B06C]" strokeWidth={1.75} aria-hidden="true" />,
  },
];

export function HeroSection({ brand: _brand, flagship: _flagship }: HeroSectionProps) {
  return (
    <section
      aria-label="MFC Hero Banner"
      className="relative flex min-h-[100svh] w-full flex-col justify-center overflow-hidden bg-[#1A0D06] pt-[78px]"
    >
      {/* Full-Bleed Moody Wooden Table Background */}
      <Image
        src="/images/hero-bg.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        aria-hidden="true"
        className="object-cover object-center"
      />

      {/* Directional Warm Dark Scrim for effortless text contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(22,11,5,0.82)_0%,rgba(28,14,7,0.58)_42%,rgba(20,10,5,0.18)_78%,rgba(16,8,4,0.28)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/50 via-black/20 to-transparent"
      />

      <div className="relative z-10 grid w-full flex-1 grid-cols-1 items-center gap-6 px-4 pb-16 pt-4 sm:gap-8 sm:px-8 sm:pb-24 sm:pt-10 lg:grid-cols-12 lg:gap-4 lg:px-12 lg:pb-24 lg:pt-6 xl:px-16">
        {/* Left Editorial Column */}
        <div className="lg:col-span-5 xl:col-span-5">
          {/* Short Accent Rule */}
          <span
            className="block h-[2.5px] w-16 rounded-full bg-[#F97316]"
            aria-hidden="true"
          />

          {/* Headline */}
          <h1 className="mt-4 font-serif text-[32px] font-bold leading-[1.06] tracking-[-0.02em] text-white sm:mt-5 sm:text-[50px] md:text-[58px] lg:text-[42px] xl:text-[56px] 2xl:text-[66px]">
            Great Food.
            <br />
            <span className="text-[#FF8A4C] sm:whitespace-nowrap">Memorable Dining.</span>
          </h1>

          {/* Subtitle */}
          <p className="mt-3.5 max-w-lg text-[15px] leading-relaxed text-white/88 sm:mt-5 sm:text-[18px] xl:text-[19px]">
            Freshly prepared biryanis, curries, tandoori grills and Indo-Chinese favourites.
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8 sm:gap-3.5">
            <Link
              href="/menu"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#D9480F] px-6 py-3 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#BF3C08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316] sm:gap-2.5 sm:px-7 sm:py-3.5 sm:text-[15px]"
            >
              <Utensils className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Explore Menu</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <Link
              href="/branches"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-[1.5px] border-white/45 bg-white/10 px-6 py-3 text-sm font-bold text-white backdrop-blur-xs transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-7 sm:py-3.5 sm:text-[15px]"
            >
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Find a Branch</span>
            </Link>

            <Link
              href="/offers"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-[1.5px] border-[#F5B06C]/60 bg-[#D9480F]/20 px-5 py-3 text-sm font-bold text-[#FFE4C7] backdrop-blur-xs transition-colors hover:bg-[#D9480F]/35 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B06C] sm:px-6 sm:py-3.5 sm:text-[15px]"
            >
              <TicketPercent className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Offers</span>
            </Link>
          </div>

          {/* 3-Pillar Feature Strip */}
          <div className="mt-7 grid max-w-lg grid-cols-3 divide-x divide-white/25 sm:mt-11">
            {PILLARS.map((pillar, idx) => (
              <div
                key={pillar.label}
                className={`flex flex-col items-center px-3 text-center ${
                  idx === 0 ? "pl-0" : ""
                } ${idx === PILLARS.length - 1 ? "pr-0" : ""}`}
              >
                {pillar.icon}
                <span className="mt-2.5 text-xs font-bold leading-snug text-white/95 sm:text-[13px] xl:text-[14px]">
                  {pillar.label}
                  <br />
                  {pillar.sublabel}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Full-Width Isolated Restaurant Spread */}
        <div className="relative flex w-full items-center justify-end lg:col-span-7 xl:col-span-7">
          <div className="relative aspect-[16/9] w-full lg:scale-[1.06] lg:origin-right xl:scale-[1.1]">
            <Image
              src="/images/hero-spread.webp"
              alt="MFC restaurant spread featuring chicken dum biryani in a copper handi, butter chicken curry, butter naans, tandoori kababs, Indo-Chinese noodles, and crispy starters"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 62vw"
              className="object-contain object-right drop-shadow-[0_26px_42px_rgba(0,0,0,0.5)]"
            />
          </div>
        </div>
      </div>

      {/* Swooping Peach & Burnt-Orange Bottom Wave */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 overflow-hidden leading-none"
      >
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="block h-14 w-full sm:h-20 lg:h-24"
        >
          {/* Soft peach upper ribbon */}
          <path
            d="M0,78 C380,122 860,62 1280,18 C1360,10 1410,6 1440,6 L1440,120 L0,120 Z"
            fill="#F49A6E"
            fillOpacity="0.65"
          />
          {/* Bold burnt-orange wave */}
          <path
            d="M0,92 C400,130 920,66 1310,24 C1380,16 1420,14 1440,14 L1440,120 L0,120 Z"
            fill="#D9480F"
          />
          {/* Cream transition edge into RestaurantCategoriesSection (#FDF7F0) */}
          <path
            d="M0,114 C420,124 960,116 1440,94 L1440,120 L0,120 Z"
            fill="#FDF7F0"
          />
        </svg>
      </div>
    </section>
  );
}
