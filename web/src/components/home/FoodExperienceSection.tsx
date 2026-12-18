import React from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Users, Utensils } from "lucide-react";

const EXPERIENCE_PILLARS = [
  {
    label: "Comfortable Dining",
    Icon: Utensils,
  },
  {
    label: "Family Friendly",
    Icon: Users,
  },
  {
    label: "Ideal for Gatherings",
    Icon: CalendarDays,
  },
];

export function FoodExperienceSection() {
  return (
    <section
      id="experience"
      aria-label="The MFC Food Experience"
      className="relative overflow-hidden bg-[#460D0B] text-white"
    >
      <div className="grid w-full grid-cols-1 lg:min-h-[540px] lg:grid-cols-12">
        {/* Left Burgundy Editorial Panel */}
        <div className="relative z-10 flex flex-col justify-center bg-[#460D0B] px-6 pb-12 pt-12 sm:px-10 lg:col-span-5 lg:py-16 lg:pl-14 lg:pr-6 xl:pl-20 2xl:pl-28">
          {/* Eyebrow */}
          <div className="flex items-center gap-3.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F5B06C] sm:text-xs">
              The MFC Experience
            </span>
            <span
              className="h-[1px] w-14 bg-[#F5B06C]/55 sm:w-20"
              aria-hidden="true"
            />
          </div>

          {/* Editorial Serif Headline */}
          <h2 className="mt-4 font-serif text-[36px] font-bold leading-[1.08] tracking-[-0.015em] text-white sm:text-[44px] xl:text-[50px]">
            Dine, Celebrate
            <br />
            and Share
            <br />
            Special Moments
          </h2>

          {/* Supporting Copy */}
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/85 sm:text-[16.5px]">
            A welcoming space for family dining, small gatherings and special
            celebrations, with the authentic taste of MFC.
          </p>

          {/* 3-Pillar Icon Strip */}
          <div className="mt-8 grid max-w-md grid-cols-3 divide-x divide-white/20 border-y border-white/10 py-4">
            {EXPERIENCE_PILLARS.map(({ label, Icon }, idx) => (
              <div
                key={label}
                className={`flex flex-col items-center px-2 text-center ${
                  idx === 0 ? "pl-0" : ""
                } ${idx === EXPERIENCE_PILLARS.length - 1 ? "pr-0" : ""}`}
              >
                <Icon
                  className="h-5 w-5 text-[#F5B06C]"
                  aria-hidden="true"
                />
                <span className="mt-2 text-[11.5px] font-medium leading-snug text-white/90 sm:text-xs">
                  {label}
                </span>
              </div>
            ))}
          </div>

          {/* Primary & Secondary CTAs */}
          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              href="/branches"
              className="inline-flex items-center gap-2 rounded-xl bg-[#D95B16] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <span>Reserve a Table</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <Link
              href="/food-court"
              className="inline-flex items-center gap-2 rounded-xl border border-white/35 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span>Explore Dining</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Right Full-Bleed Dining Hall Photo */}
        <div className="relative min-h-[300px] sm:min-h-[380px] lg:col-span-7 lg:min-h-full">
          <img
            src="/images/experience-dining.webp"
            alt="MFC Restaurant Dining hall with warm lighting, booth seating, and family tables"
            loading="lazy"
            className="h-full w-full object-cover object-center"
          />

          {/* Curved Burgundy S-Wave Divider (Desktop) */}
          <svg
            viewBox="0 0 160 600"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-px z-10 hidden h-full w-32 lg:block xl:w-40"
          >
            <path
              d="M0,0 L48,0 C118,160 12,380 128,600 L0,600 Z"
              fill="#460D0B"
            />
            <path
              d="M48,0 C118,160 12,380 128,600"
              fill="none"
              stroke="#C98952"
              strokeOpacity="0.45"
              strokeWidth="4"
            />
          </svg>
        </div>
      </div>

      {/* Bottom Organic Wave Transition into Catering & Celebrations (White) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 overflow-hidden leading-none"
      >
        <svg
          viewBox="0 0 1440 84"
          preserveAspectRatio="none"
          className="block h-10 w-full sm:h-14"
        >
          <path
            d="M0,26 C380,82 880,68 1440,14 L1440,84 L0,84 Z"
            fill="#8D3B2B"
            fillOpacity="0.35"
          />
          <path
            d="M0,44 C420,86 960,74 1440,28 L1440,84 L0,84 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    </section>
  );
}
