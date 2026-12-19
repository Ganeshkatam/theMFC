import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Cake,
  Gem,
  Gift,
  GraduationCap,
  MessageCircle,
} from "lucide-react";
import type { Branch } from "@/lib/types";

const CAKE_OCCASIONS = [
  {
    label: "Birthdays",
    Icon: Cake,
    desktopPos: "md:left-[4%] md:top-[42%] lg:left-[11%] lg:top-[38%]",
  },
  {
    label: "Anniversaries",
    Icon: Gem,
    desktopPos: "md:left-[18%] md:top-[4%] lg:left-[23%] lg:top-[2%]",
  },
  {
    label: "Milestones",
    Icon: GraduationCap,
    desktopPos: "md:right-[18%] md:top-[4%] lg:right-[23%] lg:top-[2%]",
  },
  {
    label: "Special Occasions",
    Icon: Gift,
    desktopPos: "md:right-[4%] md:top-[42%] lg:right-[11%] lg:top-[38%]",
  },
] as const;

function ScallopedBadgeBg() {
  return (
    <svg
      viewBox="0 0 140 140"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_8px_18px_rgba(74,14,20,0.08)]"
    >
      <path
        d="M70,4
           C76,4 80,10 86,11 C92,12 98,8 103,12 C108,16 109,23 114,27
           C119,31 126,30 129,36 C132,42 129,48 131,54 C133,60 138,64 136,70
           C136,76 131,80 130,86 C129,92 132,98 128,103 C124,108 117,109 113,114
           C109,119 110,126 104,129 C98,132 92,129 86,131 C80,133 76,138 70,136
           C64,136 60,131 54,130 C48,129 42,132 37,128 C32,124 31,117 26,113
           C21,109 14,110 11,104 C8,98 11,92 9,86 C7,80 2,76 4,70
           C4,64 9,60 10,54 C11,48 8,42 12,37 C16,32 23,31 27,26
           C31,21 30,14 36,11 C42,8 48,11 54,9 C60,7 64,2 70,4 Z"
        fill="#FFF8EE"
        stroke="#E4B484"
        strokeWidth="1.6"
      />
    </svg>
  );
}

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
      {/* Layer 1: Subtle Right-Side Fluted Blush Arch with Gold Rim (Desktop) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 top-0 z-0 hidden h-[82%] w-[210px] rounded-tl-[160px] rounded-tr-[160px] border-l-[3px] border-t-[3px] border-[#D9A45A] bg-[repeating-linear-gradient(90deg,#FBE2D7_0px,#FBE2D7_10px,#F3CEBF_10px,#F3CEBF_18px)] opacity-75 lg:block xl:-right-8 xl:w-[250px]"
      />

      {/* Layer 1: Top-Left Standalone Blush Floral Branch */}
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

      {/* Layer 2: Bottom-Left Standalone Cake Slice Plate (Desktop/Tablet) */}
      <img
        src="/images/cakes-slice-plate.webp"
        alt=""
        aria-hidden="true"
        width={420}
        height={317}
        loading="lazy"
        className="pointer-events-none absolute bottom-3 left-3 z-10 hidden w-40 select-none object-contain drop-shadow-[0_12px_20px_rgba(74,14,20,0.14)] md:block lg:left-[4%] lg:w-48 xl:left-[7%] xl:w-52"
      />

      {/* Layer 2: Bottom-Right Standalone Gold Whisk & Rose Napkin (Desktop/Tablet) */}
      <img
        src="/images/cakes-whisk-cloth.webp"
        alt=""
        aria-hidden="true"
        width={460}
        height={379}
        loading="lazy"
        className="pointer-events-none absolute bottom-2 right-2 z-10 hidden w-44 select-none object-contain drop-shadow-[0_10px_18px_rgba(74,14,20,0.1)] md:block lg:right-[3%] lg:w-52 xl:right-[5%] xl:w-60"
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
        <div className="relative flex min-h-[280px] flex-col items-center justify-end md:min-h-[360px] lg:min-h-[410px]">
          {/* Layer 2: Triple-Lobed Layered Blush Backdrop Behind Cake */}
          <svg
            viewBox="0 0 760 320"
            preserveAspectRatio="xMidYMax meet"
            aria-hidden="true"
            className="pointer-events-none absolute bottom-10 left-1/2 z-0 h-[220px] w-[320px] -translate-x-1/2 sm:h-[270px] sm:w-[540px] md:h-[300px] md:w-[680px] lg:h-[340px] lg:w-[780px]"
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

          {/* Layer 2: Gold Connecting Arc with Orange Dot Nodes */}
          <svg
            viewBox="0 0 1240 340"
            preserveAspectRatio="none"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-2 z-10 hidden h-[300px] w-full md:block lg:h-[340px]"
          >
            <path
              d="M110,295 C250,-42 990,-42 1130,295"
              stroke="#E29B63"
              strokeWidth="1.75"
              strokeOpacity="0.82"
            />
            <circle cx="218" cy="159" r="4.5" fill="#E67A35" />
            <circle cx="414" cy="68" r="4.5" fill="#E67A35" />
            <circle cx="826" cy="68" r="4.5" fill="#E67A35" />
            <circle cx="1022" cy="159" r="4.5" fill="#E67A35" />
          </svg>

          {/* Layer 3: Substantial Luminous Marble Oval Pedestal Plinth */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 left-1/2 z-10 h-14 w-[310px] -translate-x-1/2 rounded-[50%] border border-[#EAD6C3] bg-[linear-gradient(180deg,#FFFFFF_0%,#F6EAE0_75%,#E8D4C2_100%)] shadow-[0_14px_26px_rgba(74,14,20,0.12)] sm:h-16 sm:w-[440px] lg:h-[72px] lg:w-[540px]"
          />

          {/* Layer 4: Dominant High-Res Isolated Cake Image */}
          <img
            src="/images/fullcake.webp"
            alt="MFC chocolate drip celebration cake on a burgundy and gold pedestal"
            width={960}
            height={960}
            loading="lazy"
            className="relative z-20 mb-4 h-auto w-[280px] max-w-full object-contain drop-shadow-[0_16px_24px_rgba(52,18,14,0.22)] sm:mb-5 sm:w-[330px] md:w-[355px] lg:mb-6 lg:w-[410px]"
          />

          {/* Layer 5: Desktop/Tablet 4 Scalloped Category Medallions */}
          {CAKE_OCCASIONS.map(({ label, Icon, desktopPos }) => (
            <Link
              key={label}
              href="/bakery"
              className={`group absolute z-30 hidden h-[112px] w-[112px] flex-col items-center justify-center p-3 text-center transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron md:flex lg:h-[132px] lg:w-[132px] ${desktopPos}`}
            >
              <ScallopedBadgeBg />
              <Icon
                className="relative z-10 h-6 w-6 text-[#D95B16] lg:h-7 lg:w-7"
                strokeWidth={1.7}
                aria-hidden="true"
              />
              <span className="relative z-10 mt-1.5 text-[11px] font-bold leading-tight text-[#2A1810] group-hover:text-[#D95B16] lg:text-[12.5px]">
                {label}
              </span>
            </Link>
          ))}
        </div>

        {/* Layer 5: Mobile 2-Column Category Grid */}
        <div className="relative z-30 mt-5 grid grid-cols-2 gap-3 md:hidden">
          {CAKE_OCCASIONS.map(({ label, Icon }) => (
            <Link
              key={label}
              href="/bakery"
              className="flex items-center gap-2.5 rounded-2xl border border-[#E4B484]/80 bg-[#FFF8EE]/95 px-3.5 py-2.5 shadow-xs transition hover:border-[#D95B16]"
            >
              <Icon
                className="h-5 w-5 shrink-0 text-[#D95B16]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="text-xs font-bold text-[#2A1810]">{label}</span>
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
