import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, MapPin, Users, Utensils } from "lucide-react";
import type { BrandInfo } from "@/lib/types";

const LEGACY_PILLARS = [
  {
    title: "Quality Food",
    description: "Fresh ingredients and careful preparation",
    Icon: Utensils,
  },
  {
    title: "For Everyone",
    description: "A comfortable space for families and friends",
    Icon: Users,
  },
  {
    title: "Our Roots",
    description: "Proudly serving Visakhapatnam",
    Icon: MapPin,
  },
] as const;

export function HeritageSection({ brand }: { brand: BrandInfo }) {
  return (
    <section
      id="our-story"
      aria-label={`Our Legacy — ${brand.shortName}`}
      className="relative scroll-mt-[74px] overflow-x-clip bg-[#FDF7EE] py-12 sm:py-16 lg:py-20"
    >
      {/* Subtle diagonal flowing warm-peach sweep matching reference */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 620"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full select-none"
      >
        <path
          d="M920,0 L1440,0 L1440,460 C1260,515 1040,560 760,575 C540,586 380,520 350,480 C520,445 730,305 835,140 C875,78 900,32 920,0 Z"
          fill="#FCEAD6"
          opacity="0.72"
        />
        <path
          d="M1440,455 C1320,485 1190,545 1060,620 L1440,620 Z"
          fill="#F8DEC0"
          opacity="0.8"
        />
      </svg>

      <div className="relative z-10 mx-auto max-w-[1360px] px-5 sm:px-8 lg:px-12">
        {/* Top 2-Column Editorial Composition */}
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12 md:gap-10 lg:gap-12">
          {/* Left Copy Column */}
          <div className="md:col-span-6 lg:col-span-5">
            <div className="flex items-center gap-3.5">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#D94F04] sm:text-xs">
                Our Legacy
              </span>
              <span
                className="h-[2px] w-14 rounded-full bg-[#D96A2C] sm:w-16"
                aria-hidden="true"
              />
            </div>

            <h2 className="mt-4 font-serif text-[clamp(2.1rem,1.2rem+2.9vw,3.45rem)] font-bold leading-[1.07] tracking-[-0.02em] text-[#241309]">
              A Part of
              <br />
              Visakhapatnam&apos;s
              <br />
              <span className="text-[#D94F04]">Food Culture</span>
            </h2>

            <p className="mt-4 max-w-[440px] text-[15px] leading-relaxed text-[#3F352E] sm:text-[16px]">
              Manikanta Food Court (MFC) has grown with a simple goal — to serve
              great food, consistent quality and a welcoming dining experience.
            </p>

            <div className="mt-7">
              <Link
                href="/our-legacy"
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[linear-gradient(90deg,#E06019_0%,#C6470E_100%)] px-7 text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(198,71,14,0.28)] transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <span>Our Legacy</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right Curved-Arch Biryani Photograph */}
          <div className="md:col-span-6 lg:col-span-7">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-bl-[24px] rounded-br-[24px] rounded-tl-[110px] rounded-tr-[24px] shadow-[0_18px_42px_rgba(36,19,9,0.14)] sm:rounded-tl-[148px] lg:aspect-[16/9] lg:rounded-bl-[28px] lg:rounded-br-[28px] lg:rounded-tl-[176px] lg:rounded-tr-[28px]">
              <Image
                src="/images/legacy/home-biryani.webp"
                alt={`Aromatic chicken dum biryani with raita, red onion rings, and lemon at ${brand.shortName}`}
                fill
                sizes="(max-width: 767px) 92vw, (max-width: 1200px) 48vw, 720px"
                className="object-cover object-center"
              />
            </div>
          </div>
        </div>

        {/* Bottom 3-Pillar Strip */}
        <div className="mt-10 border-t border-[#EEDBC6]/90 pt-8 sm:mt-12 sm:pt-9 lg:mt-14">
          <div className="grid grid-cols-1 divide-y divide-[#EBD9C6] md:grid-cols-3 md:divide-x md:divide-y-0">
            {LEGACY_PILLARS.map(({ title, description, Icon }, idx) => (
              <div
                key={title}
                className={`flex items-center gap-4 py-4 md:px-6 md:py-1 lg:gap-5 lg:px-8 ${
                  idx === 0 ? "pt-0 md:pl-0" : ""
                } ${idx === LEGACY_PILLARS.length - 1 ? "pb-0 md:pr-0" : ""}`}
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FCEBD8] text-[#D94F04] sm:h-14 sm:w-14">
                  <Icon
                    className="h-6 w-6 sm:h-[26px] sm:w-[26px]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0">
                  <h3 className="font-serif text-[19px] font-bold leading-snug text-[#241309] lg:text-[21px]">
                    {title}
                  </h3>
                  <p className="mt-0.5 text-[14px] leading-snug text-[#4E433A]">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
