import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CalendarDays, ChefHat, Users, Utensils } from "lucide-react";
import type { Branch, BrandInfo } from "@/lib/types";

interface HeroSectionProps {
  brand: BrandInfo;
  flagship?: Branch | null;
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
        className="h-6 w-6 text-[#3B1E10] sm:h-7 sm:w-7"
        aria-hidden="true"
      >
        <path d="M12 5a1.5 1.5 0 0 1 1.5 1.5" />
        <path d="M12 5a1.5 1.5 0 0 0-1.5 1.5" />
        <path d="M4 16a8 8 0 0 1 16 0" />
        <line x1="2.5" y1="18.5" x2="21.5" y2="18.5" />
      </svg>
    ),
  },
  {
    label: "Multi-Cuisine",
    sublabel: "Menu",
    icon: (
      <ChefHat
        className="h-6 w-6 text-[#3B1E10] sm:h-7 sm:w-7"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    ),
  },
  {
    label: "Family Friendly",
    sublabel: "Dining",
    icon: (
      <Users
        className="h-6 w-6 text-[#3B1E10] sm:h-7 sm:w-7"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    ),
  },
];

export function HeroSection({ brand: _brand, flagship: _flagship }: HeroSectionProps) {
  return (
    <section
      aria-label="MFC Hero Banner"
      className="relative flex w-full flex-col justify-center overflow-hidden bg-[#FDF2E5] pt-[84px] lg:min-h-[680px] xl:min-h-[760px] 2xl:min-h-[820px]"
    >
      {/* Cream-to-Burnt-Orange Split Curve Background with subtle heritage sketch */}
      <Image
        src="/images/hero-bg.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        aria-hidden="true"
        className="pointer-events-none select-none object-cover object-center lg:object-right"
      />

      {/* Mobile top cream wash so headline, CTAs & pillars stay sharp on small screens */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(253,242,229,0.92)_0%,rgba(253,242,229,0.82)_42%,rgba(253,242,229,0.18)_74%,rgba(194,65,12,0.08)_100%)] lg:hidden"
      />

      <div className="relative z-10 mx-auto grid w-full max-w-[1560px] flex-1 grid-cols-1 items-center gap-6 px-4 pb-10 pt-5 sm:gap-8 sm:px-8 sm:pb-12 sm:pt-8 lg:grid-cols-12 lg:gap-2 lg:px-10 lg:pb-12 lg:pt-6 xl:px-14">
        {/* Left Editorial Column */}
        <div className="lg:col-span-5">
          <h1 className="font-serif text-[44px] font-bold leading-[1.0] tracking-[-0.025em] text-[#351608] sm:text-[60px] md:text-[68px] lg:text-[64px] xl:text-[78px] 2xl:text-[86px]">
            <span className="relative inline-block">
              Authentic
              {/* Subtle playful accent burst strokes matching reference */}
              <svg
                viewBox="0 0 36 36"
                aria-hidden="true"
                className="pointer-events-none absolute -right-7 -top-2 h-7 w-7 text-[#EA580C] sm:-right-10 sm:-top-3 sm:h-9 sm:w-9 xl:h-10 xl:w-10"
              >
                <path
                  d="M6 20 L14 6"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d="M14 24 L27 14"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d="M17 30 L28 28"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <br />
            <span>Flavours.</span>
            <br />
            <span className="relative inline-block whitespace-nowrap italic text-[#D9520A]">
              Every Time.
              <svg
                viewBox="0 0 260 18"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2 left-0 h-3.5 w-full text-[#EA580C] sm:-bottom-2.5 sm:h-4"
              >
                <path
                  d="M3 13 C68 4, 178 3, 257 9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h1>

          {/* Subtitle */}
          <p className="mt-5 max-w-md text-[15px] font-medium leading-relaxed text-[#4B2B18] sm:mt-6 sm:text-[17px] xl:text-[18px]">
            From signature biryanis to smoky tandoori grills, experience the true taste of MFC.
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-7 sm:gap-3.5">
            <Link
              href="/menu"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#D94F04] px-6 py-3 text-sm font-bold text-white shadow-[0_10px_24px_rgba(217,79,4,0.28)] transition hover:bg-[#B83B0B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] sm:gap-2.5 sm:px-7 sm:text-[15px]"
            >
              <Utensils className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Explore Menu</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <Link
              href="/reservations"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full border-[1.5px] border-[#351608]/55 bg-[#FFF8EE]/85 px-6 py-3 text-sm font-bold text-[#351608] backdrop-blur-xs transition hover:border-[#351608] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#351608] sm:px-7 sm:text-[15px]"
            >
              <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Reserve a Table</span>
            </Link>
          </div>

          {/* 3-Pillar Feature Strip */}
          <div className="mt-7 grid max-w-[460px] grid-cols-3 divide-x divide-[#C9AE97]/75 sm:mt-9">
            {PILLARS.map((pillar, idx) => (
              <div
                key={pillar.label}
                className={`flex flex-col items-center px-2.5 text-center sm:px-3 ${
                  idx === 0 ? "pl-0" : ""
                } ${idx === PILLARS.length - 1 ? "pr-0" : ""}`}
              >
                {pillar.icon}
                <span className="mt-2 text-[11.5px] font-bold leading-snug text-[#351608] sm:text-[13px]">
                  {pillar.label}
                  <br />
                  {pillar.sublabel}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Full Extracted Food Spread (transparent RGBA WebP, never cropped) */}
        <div className="relative flex w-full items-center justify-center lg:col-span-7 lg:-ml-4 lg:justify-end xl:-ml-8">
          <div className="relative aspect-[1522/1009] w-full max-w-[620px] lg:max-w-none lg:translate-y-2">
            <Image
              src="/images/hero-spread.webp"
              alt="Signature MFC spread featuring chicken dum biryani in a copper handi, butter chicken curry, tandoori wings, butter naans in a basket, and paneer tikka"
              fill
              priority
              sizes="(max-width: 1024px) 96vw, 64vw"
              className="object-contain object-center drop-shadow-[0_24px_34px_rgba(38,14,4,0.34)] lg:object-bottom"
            />
          </div>
        </div>
      </div>

      {/* Subtle cream transition edge into RestaurantCategoriesSection (#FFF9F3) */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-20 -mt-px h-5 w-full overflow-hidden leading-none sm:h-7"
      >
        <svg
          viewBox="0 0 1440 28"
          preserveAspectRatio="none"
          className="block h-full w-full"
        >
          <path
            d="M0,18 C460,28 980,2 1440,14 L1440,28 L0,28 Z"
            fill="#FFF9F3"
          />
        </svg>
      </div>
    </section>
  );
}
