import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChefHat, MapPin, Users, Utensils } from "lucide-react";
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
        className="h-7 w-7 text-[#D9480F]"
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
    icon: <ChefHat className="h-7 w-7 text-[#D9480F]" strokeWidth={1.75} aria-hidden="true" />,
  },
  {
    label: "Family Friendly",
    sublabel: "Dining",
    icon: <Users className="h-7 w-7 text-[#D9480F]" strokeWidth={1.75} aria-hidden="true" />,
  },
];

export function HeroSection({ brand: _brand, flagship: _flagship }: HeroSectionProps) {
  return (
    <section
      aria-label="MFC Hero Banner"
      className="relative w-full overflow-hidden bg-white pt-[78px]"
    >
      <div className="relative z-10 mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-10 px-5 pb-20 pt-10 sm:px-8 sm:pb-24 sm:pt-14 lg:min-h-[600px] lg:grid-cols-12 lg:gap-6 lg:px-10 lg:pb-28 lg:pt-12">
        {/* Left Editorial Column */}
        <div className="lg:col-span-5">
          {/* Short Accent Rule */}
          <span
            className="block h-[2.5px] w-14 rounded-full bg-[#D9480F]"
            aria-hidden="true"
          />

          {/* Headline */}
          <h1 className="mt-5 font-serif text-[46px] font-bold leading-[1.05] tracking-[-0.02em] text-[#2D160B] sm:text-[56px] lg:text-[64px] xl:text-[70px]">
            Great Food.
            <br />
            <span className="text-[#D9480F]">Memorable Dining.</span>
          </h1>

          {/* Subtitle */}
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-[#4B3A32] sm:text-[18px]">
            Freshly prepared biryanis, curries, tandoori grills and Indo-Chinese favourites.
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              href="/menu"
              className="inline-flex items-center gap-2.5 rounded-full bg-[#D9480F] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#BF3C08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] sm:text-[15px]"
            >
              <Utensils className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Explore Menu</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <Link
              href="/branches"
              className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#D9480F]/65 bg-white px-6 py-3.5 text-sm font-bold text-[#D9480F] transition-colors hover:bg-[#FDF2E9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] sm:text-[15px]"
            >
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Find a Branch</span>
            </Link>
          </div>

          {/* 3-Pillar Feature Strip */}
          <div className="mt-10 grid max-w-md grid-cols-3 divide-x divide-[#E6D5C5]">
            {PILLARS.map((pillar, idx) => (
              <div
                key={pillar.label}
                className={`flex flex-col items-center px-3 text-center ${
                  idx === 0 ? "pl-0" : ""
                } ${idx === PILLARS.length - 1 ? "pr-0" : ""}`}
              >
                {pillar.icon}
                <span className="mt-2.5 text-xs font-bold leading-snug text-[#2D160B] sm:text-[13px]">
                  {pillar.label}
                  <br />
                  {pillar.sublabel}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Isolated Restaurant Spread */}
        <div className="relative lg:col-span-7">
          <div className="relative mx-auto aspect-[16/9] w-full max-w-[820px] lg:-mr-6">
            <Image
              src="/images/hero-spread.webp"
              alt="MFC restaurant spread featuring chicken dum biryani in a copper handi, butter chicken curry, butter naans, tandoori kababs, Indo-Chinese noodles, and crispy starters"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 58vw"
              className="object-contain object-center"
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
