import React from "react";
import Link from "next/link";
import { ArrowRight, Cake, MessageCircle } from "lucide-react";
import type { Branch } from "@/lib/types";

const CAKE_STONES = [
  {
    label: "Birthdays",
    src: "/images/customcake/stone1.webp",
    desktopPos: "md:left-[2%] md:top-[46%] lg:left-[8%] lg:top-[42%]",
  },
  {
    label: "Anniversaries",
    src: "/images/customcake/stone2.webp",
    desktopPos: "md:left-[17%] md:top-[8%] lg:left-[22%] lg:top-[4%]",
  },
  {
    label: "Milestones",
    src: "/images/customcake/stone3.webp",
    desktopPos: "md:right-[17%] md:top-[8%] lg:right-[22%] lg:top-[4%]",
  },
  {
    label: "Special Occasions",
    src: "/images/customcake/stone4.webp",
    desktopPos: "md:right-[2%] md:top-[46%] lg:right-[8%] lg:top-[42%]",
  },
] as const;

export function CustomCakesSection({ branches }: { branches: Branch[] }) {
  const activeBranch = branches[0];
  const whatsappUrl = activeBranch?.whatsappPhone
    ? `https://wa.me/${activeBranch.whatsappPhone}?text=${encodeURIComponent(
        `Namaskaram Sri Manikanta Bakery! I would like to order a Custom Celebration Cake from ${activeBranch.shortName}.`
      )}`
    : null;

  return (
    <section
      id="custom-cakes"
      aria-label="Custom Cakes for Every Celebration"
      className="relative overflow-hidden bg-[linear-gradient(180deg,#FDF2EA_0%,#FDECE3_62%,#F9E7DB_100%)] pt-10 sm:pt-12 lg:pt-14"
    >
      {/* Layer 1: Right-Side Fluted Blush Arch with Gold Rim (Desktop) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 top-0 z-0 hidden h-[82%] w-[210px] rounded-tl-[160px] rounded-tr-[160px] border-l-[3px] border-t-[3px] border-[#D9A45A] bg-[repeating-linear-gradient(90deg,#FBE2D7_0px,#FBE2D7_10px,#F3CEBF_10px,#F3CEBF_18px)] opacity-75 lg:block xl:-right-8 xl:w-[250px]"
      />

      {/* Layer 1: Top-Left Blush Floral Branch */}
      <img
        src="/images/cakes-floral-branch.webp"
        alt=""
        aria-hidden="true"
        width={460}
        height={460}
        loading="lazy"
        className="pointer-events-none absolute -left-4 -top-4 z-0 w-36 select-none object-contain opacity-90 sm:w-48 lg:w-56"
      />

      {/* Layer 2: Wide Marble Counter Surface Band at Base */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[132px] border-t border-[#F0D9C8] bg-[linear-gradient(180deg,#FFFBF6_0%,#F6E6D9_58%,#EFE0D3_100%)] sm:h-[144px]"
      />

      {/* Layer 2: Bottom-Left Cake Slice Prop (Desktop/Tablet) */}
      <img
        src="/images/customcake/cakeslice.webp"
        alt=""
        aria-hidden="true"
        width={480}
        height={246}
        loading="lazy"
        className="pointer-events-none absolute bottom-3 left-3 z-10 hidden w-44 select-none object-contain drop-shadow-[0_12px_20px_rgba(74,14,20,0.14)] md:block lg:left-[4%] lg:w-56 xl:left-[6%] xl:w-60"
      />

      {/* Layer 2: Bottom-Right Gold Whisk / Mixer Prop (Desktop/Tablet) */}
      <img
        src="/images/customcake/mixer.webp"
        alt=""
        aria-hidden="true"
        width={520}
        height={291}
        loading="lazy"
        className="pointer-events-none absolute bottom-2 right-2 z-10 hidden w-48 select-none object-contain drop-shadow-[0_10px_18px_rgba(74,14,20,0.1)] md:block lg:right-[3%] lg:w-56 xl:right-[5%] xl:w-64"
      />

      {/* Layer 3: Centered Heading & Description */}
      <div className="relative z-20 mx-auto max-w-3xl px-5 text-center sm:px-8">
        <div className="inline-flex flex-col items-center">
          <Cake
            className="h-6 w-6 text-[#D95B16] sm:h-7 sm:w-7"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="mt-1 flex items-center gap-3">
            <span
              className="h-[1px] w-12 bg-[#D99B62]/70 sm:w-16"
              aria-hidden="true"
            />
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D95B16] sm:text-xs">
              Custom Cakes
            </span>
            <span
              className="h-[1px] w-12 bg-[#D99B62]/70 sm:w-16"
              aria-hidden="true"
            />
          </div>
        </div>

        <h2 className="mt-2.5 font-serif text-[32px] font-bold leading-[1.08] tracking-[-0.015em] text-[#4A0E14] sm:text-[44px] lg:text-[52px]">
          Cakes for Every{" "}
          <span className="relative inline-block italic text-[#D95B16]">
            Celebration
            <svg
              viewBox="0 0 180 14"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1.5 left-0 h-3 w-full"
            >
              <path
                d="M2,10 C55,3 125,3 178,8"
                stroke="#D95B16"
                strokeWidth="2.1"
                strokeLinecap="round"
                opacity="0.75"
              />
            </svg>
          </span>
        </h2>

        <p className="mx-auto mt-2.5 max-w-xl text-[14px] leading-relaxed text-[#3D2E27] sm:text-[15.5px]">
          From birthdays and anniversaries to special milestones, get freshly
          baked, beautifully designed cakes made the MFC way.
        </p>
      </div>

      {/* Main Showcase Stage */}
      <div className="relative mx-auto mt-4 max-w-[1240px] px-4 sm:mt-5 sm:px-8">
        <div className="relative flex min-h-[260px] flex-col items-center justify-end md:min-h-[360px] lg:min-h-[410px]">
          {/* Layer 2: Triple-Lobed Layered Blush Backdrop Behind Cake */}
          <svg
            viewBox="0 0 760 320"
            preserveAspectRatio="xMidYMax meet"
            aria-hidden="true"
            className="pointer-events-none absolute bottom-10 left-1/2 z-0 h-[210px] w-[320px] -translate-x-1/2 sm:h-[270px] sm:w-[540px] md:h-[300px] md:w-[680px] lg:h-[340px] lg:w-[780px]"
          >
            <path
              d="M20,320 C40,245 120,215 190,235 C220,105 315,28 380,28 C445,28 540,105 570,235 C640,215 720,245 740,320 Z"
              fill="#F3C3B7"
              fillOpacity="0.62"
            />
            <path
              d="M110,320 C130,260 185,240 230,250 C255,140 325,68 380,68 C435,68 505,140 530,250 C575,240 630,260 650,320 Z"
              fill="#F6CFC4"
              fillOpacity="0.55"
            />
          </svg>

          {/* Layer 2: User-Supplied Arc with Nodes */}
          <img
            src="/images/customcake/arc-with-nodes.webp"
            alt=""
            aria-hidden="true"
            width={1200}
            height={400}
            loading="lazy"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto hidden h-auto w-full max-w-[1120px] select-none object-contain md:block"
          />

          {/* Layer 3: Luminous Marble Oval Pedestal Plinth */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 left-1/2 z-10 h-14 w-[310px] -translate-x-1/2 rounded-[50%] border border-[#EAD6C3] bg-[linear-gradient(180deg,#FFFFFF_0%,#F6EAE0_75%,#E8D4C2_100%)] shadow-[0_14px_26px_rgba(74,14,20,0.12)] sm:h-16 sm:w-[440px] lg:h-[72px] lg:w-[540px]"
          />

          {/* Layer 4: Dominant User-Supplied Cake Image */}
          <img
            src="/images/customcake/cake.webp"
            alt="MFC chocolate drip celebration cake on a marble pedestal"
            width={960}
            height={515}
            loading="lazy"
            className="relative z-20 mb-4 h-auto w-[310px] max-w-full object-contain drop-shadow-[0_16px_26px_rgba(52,18,14,0.2)] sm:mb-5 sm:w-[400px] md:w-[440px] lg:mb-6 lg:w-[520px]"
          />

          {/* Layer 5: Desktop/Tablet 4 User-Supplied Stone Medallions */}
          {CAKE_STONES.map((stone) => (
            <Link
              key={stone.label}
              href="/bakery"
              aria-label={stone.label}
              className={`absolute z-30 hidden h-[116px] w-[116px] transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron md:block lg:h-[138px] lg:w-[138px] ${stone.desktopPos}`}
            >
              <img
                src={stone.src}
                alt={stone.label}
                width={360}
                height={360}
                loading="lazy"
                className="h-full w-full object-contain drop-shadow-[0_8px_18px_rgba(74,14,20,0.08)]"
              />
            </Link>
          ))}
        </div>

        {/* Layer 5: Mobile 2x2 Stone Grid */}
        <div className="relative z-30 mt-5 grid grid-cols-2 place-items-center gap-3 md:hidden">
          {CAKE_STONES.map((stone) => (
            <Link
              key={stone.label}
              href="/bakery"
              aria-label={stone.label}
              className="w-28 transition hover:-translate-y-0.5"
            >
              <img
                src={stone.src}
                alt={stone.label}
                width={360}
                height={360}
                loading="lazy"
                className="h-auto w-full object-contain drop-shadow-[0_6px_14px_rgba(74,14,20,0.08)]"
              />
            </Link>
          ))}
        </div>

        {/* Layer 6: Both CTA Buttons Positioned Directly Beneath Main Composition */}
        <div className="relative z-30 flex flex-col items-center justify-center gap-3 pb-8 pt-6 sm:flex-row sm:gap-4 sm:pb-10 sm:pt-7">
          <Link
            href="/bakery"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#E04F0D] px-7 py-3 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(224,79,13,0.28)] transition-colors hover:bg-[#BF4109] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:w-auto"
          >
            <span>Order a Custom Cake</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>

          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#D95B16]/80 bg-white/95 px-7 py-3 text-sm font-semibold text-[#D95B16] shadow-xs transition-colors hover:bg-[#D95B16] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:w-auto"
            >
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Enquire on WhatsApp</span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
