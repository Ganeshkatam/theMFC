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
  { label: "Birthdays", Icon: Cake },
  { label: "Anniversaries", Icon: Gem },
  { label: "Milestones", Icon: GraduationCap },
  { label: "Special Occasions", Icon: Gift },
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
      className="relative overflow-hidden bg-[linear-gradient(120deg,#FBECE2_0%,#FDEFE5_55%,#FAF0E6_100%)]"
    >
      {/* Top-Left Subtle Botanical Line Art */}
      <svg
        viewBox="0 0 120 90"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-20 w-28 opacity-40 sm:h-24 sm:w-32"
      >
        <g stroke="#D99B62" strokeWidth="1.4" strokeLinecap="round">
          <path d="M4,6 C26,18 46,34 68,54" />
          <path d="M22,18 C14,24 14,34 24,36 C28,28 26,22 22,18 Z" />
          <path d="M36,28 C44,20 54,22 54,32 C46,34 40,32 36,28 Z" />
          <path d="M46,38 C38,44 38,54 48,56 C52,48 50,42 46,38 Z" />
        </g>
      </svg>

      <div className="grid w-full grid-cols-1 lg:min-h-[520px] lg:grid-cols-12">
        {/* Left Editorial Content */}
        <div className="relative z-10 flex flex-col justify-center px-6 py-12 sm:px-10 lg:col-span-6 lg:py-16 lg:pl-14 lg:pr-6 xl:pl-20 2xl:pl-28">
          {/* Cake Icon + Eyebrow */}
          <div className="inline-flex flex-col items-center self-start">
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

          {/* Serif Heading */}
          <h2 className="mt-4 font-serif text-[36px] font-bold leading-[1.08] tracking-[-0.015em] text-[#4A0E14] sm:text-[46px] xl:text-[52px]">
            Cakes for
            <br />
            Every{" "}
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

          {/* Description */}
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#3D2E27] sm:text-[16px]">
            From birthdays and anniversaries to special milestones, get freshly
            baked, beautifully designed cakes made the MFC way.
          </p>

          {/* 4 Circular Occasion Badges */}
          <div className="mt-8 grid max-w-lg grid-cols-2 gap-3.5 sm:grid-cols-4">
            {CAKE_OCCASIONS.map(({ label, Icon }) => (
              <div
                key={label}
                className="flex aspect-square flex-col items-center justify-center rounded-full border border-[#EAD3B8] bg-[#FFF8EE]/95 p-3 text-center shadow-[0_4px_14px_rgba(74,14,20,0.04)]"
              >
                <Icon
                  className="h-5 w-5 text-[#D95B16]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="mt-1.5 text-[11px] font-bold leading-tight text-[#2A1810]">
                  {label}
                </span>
              </div>
            ))}
          </div>

          {/* Pill CTAs */}
          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              href="/bakery"
              className="inline-flex items-center gap-2 rounded-full bg-[#D95B16] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <span>Order a Custom Cake</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[#D95B16]/75 bg-white/80 px-6 py-3 text-sm font-semibold text-[#D95B16] transition-colors hover:bg-[#D95B16] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Enquire on WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Right Arched Custom Cake Photo */}
        <div className="relative min-h-[300px] sm:min-h-[380px] lg:col-span-6 lg:min-h-full">
          <img
            src="/images/custom-cake-hero.webp"
            alt="MFC chocolate drip celebration cake topped with strawberries, chocolate curls, and MFC plaque"
            loading="lazy"
            className="h-full w-full object-cover object-center"
          />

          {/* Smooth Arch Overlay with Warm Gold Rim (Desktop) */}
          <svg
            viewBox="0 0 180 600"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-px z-10 hidden h-full w-36 lg:block xl:w-44"
          >
            <path
              d="M0,0 L165,0 C30,120 4,380 4,600 L0,600 Z"
              fill="#FDEFE5"
            />
            <path
              d="M165,0 C30,120 4,380 4,600"
              fill="none"
              stroke="#D49B54"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </section>
  );
}
