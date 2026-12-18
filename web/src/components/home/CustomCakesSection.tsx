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
  { label: "Birthdays", Icon: Cake, desktopPos: "md:left-[6%] md:top-[40%] lg:left-[12%] lg:top-[36%]" },
  { label: "Anniversaries", Icon: Gem, desktopPos: "md:left-[20%] md:top-[10%] lg:left-[25%] lg:top-[8%]" },
  { label: "Milestones", Icon: GraduationCap, desktopPos: "md:right-[20%] md:top-[10%] lg:right-[25%] lg:top-[8%]" },
  { label: "Special Occasions", Icon: Gift, desktopPos: "md:right-[6%] md:top-[40%] lg:right-[12%] lg:top-[36%]" },
] as const;

export function CustomCakesSection({ branches }: { branches: Branch[] }) {
  const activeBranch = branches[0];
  const whatsappPhone = activeBranch?.whatsappPhone || "918083444888";
  const inquiryText = encodeURIComponent(
    `Namaskaram Sri Manikanta Bakery! I would like to order a Custom Celebration Cake from ${
      activeBranch?.shortName || "Thagarapuvalasa"
    }.`
  );
  const whatsappUrl = `https://wa.me/${whatsappPhone}?text=${inquiryText}`;

  return (
    <section
      id="custom-cakes"
      aria-label="Custom Cakes for Every Celebration"
      className="relative overflow-hidden bg-[linear-gradient(180deg,#FDF2EA_0%,#FDECE2_60%,#F9E7DB_100%)] pt-12 sm:pt-16"
    >
      {/* Centered Header */}
      <div className="relative z-20 mx-auto max-w-3xl px-5 text-center sm:px-8">
        <div className="inline-flex flex-col items-center">
          <Cake
            className="h-6 w-6 text-[#D95B16]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="mt-1.5 flex items-center gap-3">
            <span className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
              Custom Cakes
            </span>
            <span className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14" aria-hidden="true" />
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

      {/* Centerpiece Stage + Orbiting Medallions */}
      <div className="relative mx-auto mt-6 max-w-[1440px]">
        {/* Mobile 2x2 Medallion Grid */}
        <div className="grid grid-cols-2 gap-3 px-5 pb-4 md:hidden">
          {CAKE_OCCASIONS.map(({ label, Icon }) => (
            <div
              key={label}
              className="flex items-center gap-2.5 rounded-2xl border border-[#EAD3B8] bg-[#FFF8EE]/95 px-3.5 py-2.5 shadow-xs"
            >
              <Icon
                className="h-5 w-5 shrink-0 text-[#D95B16]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="text-xs font-bold text-[#2A1810]">{label}</span>
            </div>
          ))}
        </div>

        <div className="relative">
          {/* Desktop/Tablet Subtle Orbit Arc */}
          <svg
            viewBox="0 0 1200 320"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 hidden h-full w-full md:block"
          >
            <path
              d="M120,250 C260,30 940,30 1080,250"
              stroke="#D99B62"
              strokeWidth="1.5"
              strokeOpacity="0.65"
            />
          </svg>

          {/* Desktop/Tablet Orbiting Medallions */}
          {CAKE_OCCASIONS.map(({ label, Icon, desktopPos }) => (
            <div
              key={label}
              className={`absolute z-20 hidden h-28 w-28 flex-col items-center justify-center rounded-full border border-[#E6C7A3] bg-[#FFF9F0]/95 p-3 text-center shadow-[0_8px_22px_rgba(74,14,20,0.08)] md:flex lg:h-32 lg:w-32 ${desktopPos}`}
            >
              <Icon
                className="h-6 w-6 text-[#D95B16]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="mt-1.5 text-xs font-bold leading-tight text-[#2A1810]">
                {label}
              </span>
            </div>
          ))}

          {/* Centerpiece Cake Stage Image */}
          <img
            src="/images/custom-cake-stage.webp"
            alt="MFC chocolate celebration cake on a marble pedestal with strawberries and chocolate curls"
            width={1600}
            height={580}
            loading="lazy"
            className="mx-auto h-[280px] w-full object-cover object-center sm:h-[360px] lg:h-[430px]"
          />

          {/* Top Feather Blend into Section Background */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#FDECE2] to-transparent"
          />

          {/* Bottom Pill CTAs */}
          <div className="relative z-20 -mt-12 flex flex-wrap items-center justify-center gap-3.5 px-5 pb-8 sm:pb-10">
            <Link
              href="/bakery"
              className="inline-flex items-center gap-2 rounded-full bg-[#D95B16] px-6 py-3 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <span>Order a Custom Cake</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[#D95B16]/80 bg-white/95 px-6 py-3 text-sm font-semibold text-[#D95B16] shadow-sm transition-colors hover:bg-[#D95B16] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Enquire on WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
