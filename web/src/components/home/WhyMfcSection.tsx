import React from "react";
import Image from "next/image";
import { ChefHat, ConciergeBell, Leaf, Users } from "lucide-react";

const EXPERIENCE_CARDS = [
  {
    title: "Authentic Taste",
    description: "Rich, flavourful dishes prepared by skilled chefs.",
    Icon: ChefHat,
    highlighted: false,
  },
  {
    title: "Fresh Ingredients",
    description:
      "Quality ingredients sourced daily for great taste and hygiene.",
    Icon: Leaf,
    highlighted: true,
  },
  {
    title: "Dine-In, Pickup & Delivery",
    description:
      "Enjoy your favourites your way, with seamless ordering.",
    Icon: ConciergeBell,
    highlighted: false,
  },
  {
    title: "Family Friendly",
    description: "A comfortable and welcoming space for everyone.",
    Icon: Users,
    highlighted: false,
  },
] as const;

export function WhyMfcSection() {
  return (
    <section
      id="experience"
      aria-labelledby="why-choose-mfc-heading"
      className="relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_20%,#FFFDF9_0%,#FFF7EB_58%,#FBEBD5_100%)] pt-12 sm:pt-16 lg:pt-20"
    >
      {/* Subtle warm decorative side glow (desktop only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-16 hidden h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(234,88,12,0.09)_0%,rgba(234,88,12,0)_72%)] lg:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-12 hidden h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(234,88,12,0.12)_0%,rgba(234,88,12,0)_72%)] lg:block"
      />

      {/* Reference-matched flanking food assets (xl+ only, clipped cleanly by section overflow-hidden — zero page overflow) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-[22%] z-[5] hidden w-[320px] select-none xl:block min-[1400px]:-left-24 min-[1400px]:top-[18%] min-[1400px]:w-[365px] 2xl:-left-20 2xl:w-[395px]"
      >
        <Image
          src="/images/auth/verify-biryani.webp"
          alt=""
          width={790}
          height={528}
          loading="lazy"
          sizes="(max-width: 1279px) 0vw, 395px"
          className="h-auto w-full object-contain drop-shadow-[0_18px_28px_rgba(68,32,12,0.22)]"
        />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-10 top-5 z-[5] hidden w-[108px] select-none xl:block min-[1400px]:right-14 min-[1400px]:top-6 min-[1400px]:w-[128px]"
      >
        <Image
          src="/images/why-mfc-sauce-bowl.webp"
          alt=""
          width={256}
          height={223}
          loading="lazy"
          sizes="(max-width: 1279px) 0vw, 128px"
          className="h-auto w-full object-contain drop-shadow-[0_12px_20px_rgba(68,32,12,0.18)]"
        />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-[22%] z-[5] hidden w-[325px] select-none xl:block min-[1400px]:-right-28 min-[1400px]:top-[19%] min-[1400px]:w-[375px] 2xl:-right-24 2xl:w-[405px]"
      >
        <Image
          src="/images/auth/verify-kebabs.webp"
          alt=""
          width={810}
          height={439}
          loading="lazy"
          sizes="(max-width: 1279px) 0vw, 405px"
          className="h-auto w-full object-contain drop-shadow-[0_18px_28px_rgba(68,32,12,0.22)]"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-[1120px] px-4 sm:px-8 lg:px-10">
        {/* Eyebrow */}
        <div className="flex items-center justify-center gap-3.5 sm:gap-4">
          <span
            aria-hidden="true"
            className="h-[1.5px] w-10 rounded-full bg-[#D97236] sm:w-14"
          />
          <p className="font-serif text-sm font-bold tracking-[0.04em] text-[#5C3116] sm:text-[15px]">
            Why Choose MFC
          </p>
          <span
            aria-hidden="true"
            className="h-[1.5px] w-10 rounded-full bg-[#D97236] sm:w-14"
          />
        </div>

        {/* Centered Editorial Heading */}
        <h2
          id="why-choose-mfc-heading"
          className="mx-auto mt-3 max-w-3xl text-center font-serif text-[30px] font-bold leading-[1.12] tracking-[-0.015em] text-[#2B170A] sm:text-[42px] lg:text-[48px]"
        >
          More Than a Meal,
          <span className="mt-1 block text-saffron">
            A Trusted Dining Experience
          </span>
        </h2>

        {/* Supporting Copy */}
        <p className="mx-auto mt-3.5 max-w-xl text-center text-[14px] leading-relaxed text-[#3D2B1F] sm:text-[15.5px]">
          Here&apos;s what makes Manikanta Food Court (MFC) the preferred choice
          for food lovers in and around{" "}
          <strong className="font-bold text-[#2B170A]">Visakhapatnam</strong>.
        </p>

        {/* 4 Pillar Cards (2×2 on mobile/tablet, 4-across on desktop) */}
        <div className="mx-auto mt-8 grid max-w-[840px] grid-cols-2 gap-3 sm:mt-10 sm:gap-4 lg:grid-cols-4 lg:gap-4">
          {EXPERIENCE_CARDS.map(({ title, description, Icon, highlighted }) => (
            <article
              key={title}
              className={`flex flex-col items-center rounded-[20px] px-3.5 py-5 text-center transition-transform duration-300 motion-safe:hover:-translate-y-1 sm:rounded-[22px] sm:px-5 sm:py-7 ${
                highlighted
                  ? "bg-[linear-gradient(155deg,#D95B16_0%,#B8430D_100%)] text-white shadow-[0_14px_30px_rgba(184,67,13,0.28)]"
                  : "border border-[#F0E3D3] bg-[#FFFDF9]/95 text-[#2B170A] shadow-[0_10px_26px_rgba(43,23,10,0.06)]"
              }`}
            >
              <span
                className={`flex h-11 w-11 items-center justify-center sm:h-12 sm:w-12 ${
                  highlighted ? "text-white" : "text-[#C85A17]"
                }`}
              >
                <Icon
                  className="h-9 w-9 sm:h-10 sm:w-10"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </span>

              <h3
                className={`mt-3 font-serif text-[16px] font-bold leading-snug sm:mt-4 sm:text-[18px] ${
                  highlighted ? "text-white" : "text-[#2B170A]"
                }`}
              >
                {title}
              </h3>

              <p
                className={`mt-2 text-[12px] leading-relaxed sm:text-[13px] ${
                  highlighted ? "text-white/90" : "text-[#4D3B2E]"
                }`}
              >
                {description}
              </p>
            </article>
          ))}
        </div>

        {/* Existing MFC Storefront Sketch above Bottom Wave */}
        <div className="relative mx-auto mt-6 flex max-w-[460px] justify-center sm:mt-8 sm:max-w-[520px] lg:mt-9">
          <Image
            src="/images/auth/mfc-storefront-sketch.webp"
            alt=""
            width={600}
            height={200}
            loading="lazy"
            aria-hidden="true"
            sizes="(max-width: 640px) 84vw, 520px"
            className="h-auto w-full max-w-[360px] object-contain opacity-90 sm:max-w-[480px]"
          />
        </div>
      </div>

      {/* Layered Burnt-Orange Bottom Wave */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative -mt-8 w-full leading-none sm:-mt-12"
      >
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="block h-[54px] w-full sm:h-[78px] lg:h-[96px]"
        >
          {/* Upper soft orange wave highlight */}
          <path
            d="M0,18 C145,58 290,94 490,98 C720,104 980,82 1180,48 C1295,28 1378,22 1440,30 L1440,120 L0,120 Z"
            fill="#F38435"
            fillOpacity="0.9"
          />
          {/* Primary burnt-orange deep wave */}
          <path
            d="M0,34 C155,74 320,104 560,106 C800,108 1030,82 1220,44 C1320,24 1390,26 1440,38 L1440,120 L0,120 Z"
            fill="#C84E14"
          />
        </svg>
      </div>
    </section>
  );
}
