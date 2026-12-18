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
    desktopPos: "md:left-[2%] md:top-[44%] lg:left-[10%] lg:top-[42%]",
  },
  {
    label: "Anniversaries",
    Icon: Gem,
    desktopPos: "md:left-[16%] md:top-[4%] lg:left-[23%] lg:top-[4%]",
  },
  {
    label: "Milestones",
    Icon: GraduationCap,
    desktopPos: "md:right-[16%] md:top-[4%] lg:right-[23%] lg:top-[4%]",
  },
  {
    label: "Special Occasions",
    Icon: Gift,
    desktopPos: "md:right-[2%] md:top-[44%] lg:right-[10%] lg:top-[42%]",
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
      className="relative overflow-hidden bg-[linear-gradient(180deg,#FDF2EA_0%,#FDECE2_65%,#F8E7DA_100%)] py-14 sm:py-16 lg:py-20"
    >
      {/* Layer 2: Subtle Tabletop Band at Base */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-28 border-t border-[#EED9C4]/70 bg-[#FFF9F3]/85 sm:h-32"
      />

      {/* Layer 3: Centered Heading & Description */}
      <div className="relative z-20 mx-auto max-w-3xl px-5 text-center sm:px-8">
        <div className="inline-flex flex-col items-center">
          <Cake
            className="h-6 w-6 text-[#D95B16]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="mt-1.5 flex items-center gap-3">
            <span
              className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14"
              aria-hidden="true"
            />
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
              Custom Cakes
            </span>
            <span
              className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14"
              aria-hidden="true"
            />
          </div>
        </div>

        <h2 className="mt-3.5 font-serif text-[34px] font-bold leading-[1.1] tracking-[-0.015em] text-[#4A0E14] sm:text-[46px] lg:text-[52px]">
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
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.7"
              />
            </svg>
          </span>
        </h2>

        <p className="mx-auto mt-4 max-w-xl text-[14.5px] leading-relaxed text-[#3D2E27] sm:text-[16px]">
          From birthdays and anniversaries to special milestones, get freshly
          baked, beautifully designed cakes made the MFC way.
        </p>
      </div>

      {/* Stage Container: Backdrop Arch + Isolated Cake + Category Arc */}
      <div className="relative mx-auto mt-10 max-w-[1200px] px-5 sm:mt-12 sm:px-8">
        <div className="relative flex min-h-[260px] flex-col items-center justify-end md:min-h-[340px] lg:min-h-[370px]">
          {/* Layer 2: Soft Blush Arch Backdrop Behind Cake */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 z-0 h-[230px] w-[260px] -translate-x-1/2 rounded-t-full border border-b-0 border-[#EBCBB2]/80 bg-[#F8D8C6]/55 sm:h-[270px] sm:w-[320px] lg:h-[310px] lg:w-[360px]"
          />

          {/* Layer 2: Desktop/Tablet Gold Arc Connecting Category Medallions (Behind Medallions & Cake) */}
          <svg
            viewBox="0 0 1200 320"
            preserveAspectRatio="none"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-6 z-10 hidden h-[250px] w-full md:block"
          >
            <path
              d="M95,210 C275,18 925,18 1105,210"
              stroke="#D99B62"
              strokeWidth="1.5"
              strokeOpacity="0.65"
            />
          </svg>

          {/* Layer 4: Isolated Cake Image */}
          <img
            src="/images/fullcake.webp"
            alt="MFC chocolate drip celebration cake on a burgundy and gold pedestal"
            width={640}
            height={640}
            loading="lazy"
            className="relative z-20 h-56 w-56 object-contain drop-shadow-[0_18px_28px_rgba(74,14,20,0.16)] sm:h-64 sm:w-64 lg:h-72 lg:w-72"
          />

          {/* Layer 5: Desktop/Tablet Orbiting Category Controls */}
          {CAKE_OCCASIONS.map(({ label, Icon, desktopPos }) => (
            <Link
              key={label}
              href="/bakery"
              className={`group absolute z-30 hidden h-28 w-28 flex-col items-center justify-center rounded-full border border-[#E6C7A3] bg-[#FFF9F0]/95 p-3 text-center shadow-[0_8px_22px_rgba(74,14,20,0.08)] transition hover:-translate-y-0.5 hover:border-[#D95B16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron md:flex lg:h-30 lg:w-30 ${desktopPos}`}
            >
              <Icon
                className="h-6 w-6 text-[#D95B16]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="mt-1.5 text-xs font-bold leading-tight text-[#2A1810] group-hover:text-[#D95B16]">
                {label}
              </span>
            </Link>
          ))}
        </div>

        {/* Layer 5: Mobile 2-Column Category Grid */}
        <div className="relative z-30 mt-6 grid grid-cols-2 gap-3 md:hidden">
          {CAKE_OCCASIONS.map(({ label, Icon }) => (
            <Link
              key={label}
              href="/bakery"
              className="flex items-center gap-2.5 rounded-2xl border border-[#EAD3B8] bg-[#FFF8EE]/95 px-3.5 py-3 shadow-xs transition hover:border-[#D95B16]"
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

        {/* Layer 6: CTA Controls (Cleanly Below Stage, No Overlap) */}
        <div className="relative z-30 mt-8 flex flex-col items-center justify-center gap-3.5 sm:mt-10 sm:flex-row">
          <Link
            href="/bakery"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#D95B16] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:w-auto"
          >
            <span>Order a Custom Cake</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>

          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#D95B16]/80 bg-white/95 px-6 py-3 text-sm font-semibold text-[#D95B16] shadow-xs transition-colors hover:bg-[#D95B16] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:w-auto"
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
