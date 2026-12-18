import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Gem,
  MessageCircle,
  PartyPopper,
  Users,
} from "lucide-react";
import type { Branch } from "@/lib/types";

const OCCASIONS = [
  { label: "Weddings", Icon: Gem },
  { label: "Family Functions", Icon: Users },
  { label: "Corporate Events", Icon: Briefcase },
  { label: "Special Celebrations", Icon: PartyPopper },
] as const;

export function CateringCakesBand({ branches }: { branches: Branch[] }) {
  const activeBranch = branches[0];
  const whatsappPhone = activeBranch?.whatsappPhone || "918083444888";
  const quoteText = encodeURIComponent(
    `Namaskaram Sri Manikanta Sweets Bakery & Catering LLP! I would like a catering & event quote via ${
      activeBranch?.shortName || "Thagarapuvalasa"
    }.`
  );
  const quoteUrl = `https://wa.me/${whatsappPhone}?text=${quoteText}`;

  return (
    <section
      id="catering-band"
      aria-label="Catering and Events"
      className="relative overflow-hidden bg-[radial-gradient(circle_at_20%_25%,#FFFDF9_0%,#FDF5EA_60%,#F8EAD8_100%)] py-14 sm:py-16 lg:py-20"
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

      {/* Bottom-Left Subtle Mandala Watermark */}
      <svg
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-24 w-24 opacity-25 sm:h-32 sm:w-32"
      >
        <g stroke="#D99B62" strokeWidth="1.2">
          <circle cx="10" cy="110" r="64" />
          <circle cx="10" cy="110" r="48" strokeDasharray="4 4" />
          <circle cx="10" cy="110" r="32" />
          <circle cx="10" cy="110" r="16" />
          <path d="M10,46 L10,120 M0,110 L74,110 M10,110 L56,64" />
        </g>
      </svg>

      <div className="relative z-10 mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
          {/* Left Content Panel */}
          <div className="lg:col-span-6">
            {/* Cloche Icon + Centered Eyebrow */}
            <div className="inline-flex flex-col items-center">
              <svg
                viewBox="0 0 40 28"
                fill="none"
                className="h-6 w-9 text-[#D95B16]"
                aria-hidden="true"
              >
                <circle cx="20" cy="4" r="2.2" stroke="currentColor" strokeWidth="1.8" />
                <path
                  d="M6,22 C6,13 12,8 20,8 C28,8 34,13 34,22 Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <line x1="3" y1="25" x2="37" y2="25" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <div className="mt-1.5 flex items-center gap-3">
                <span className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14" aria-hidden="true" />
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
                  Catering &amp; Events
                </span>
                <span className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14" aria-hidden="true" />
              </div>
            </div>

            {/* Serif Heading with Italic Accent */}
            <h2 className="mt-4 font-serif text-[36px] font-bold leading-[1.08] tracking-[-0.015em] text-[#4A0E14] sm:text-[46px] xl:text-[52px]">
              Make Every
              <br />
              Occasion{" "}
              <span className="italic text-[#D95B16]">Special</span>
            </h2>

            {/* Description */}
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-[#3D2E27] sm:text-[16px]">
              From intimate gatherings to grand celebrations, MFC brings
              exceptional food, seamless service and a memorable dining
              experience to your events.
            </p>

            {/* 4 Rounded-Square Occasion Cards */}
            <div className="mt-8 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
              {OCCASIONS.map(({ label, Icon }) => (
                <div
                  key={label}
                  className="flex flex-col items-center justify-center rounded-2xl border border-[#E6CEB4] bg-[#FFFBF5]/90 px-3 py-4 text-center shadow-[0_4px_14px_rgba(74,14,20,0.03)]"
                >
                  <Icon
                    className="h-6 w-6 text-[#D95B16]"
                    strokeWidth={1.7}
                    aria-hidden="true"
                  />
                  <span className="mt-2.5 text-xs font-bold leading-snug text-[#2A1810]">
                    {label}
                  </span>
                </div>
              ))}
            </div>

            {/* Primary & Secondary Pill CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href="/catering"
                className="inline-flex items-center gap-2 rounded-full bg-[#D95B16] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <span>Plan Your Event</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>

              <a
                href={quoteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[#D95B16]/75 bg-white/80 px-6 py-3 text-sm font-semibold text-[#D95B16] transition-colors hover:bg-[#D95B16] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Get a Quote</span>
              </a>
            </div>
          </div>

          {/* Right Triptych Pill-Masked Catering Collage */}
          <div className="relative lg:col-span-6">
            <div className="relative mx-auto max-w-[600px]">
              {/* Desktop/Tablet 3-Panel Staggered Pill Mask */}
              <svg
                viewBox="0 0 600 440"
                className="hidden h-auto w-full sm:block"
                role="img"
                aria-label="MFC event catering buffet spread with brass chafing dishes, biryani, sweets, and floral decor"
              >
                <defs>
                  <clipPath id="mfc-catering-triptych">
                    <rect x="20" y="68" width="166" height="328" rx="83" />
                    <rect x="204" y="14" width="184" height="412" rx="92" />
                    <rect x="406" y="42" width="174" height="346" rx="87" />
                  </clipPath>
                </defs>

                {/* Thin Architectural Accent Outlines */}
                <rect
                  x="6"
                  y="112"
                  width="64"
                  height="112"
                  rx="22"
                  fill="none"
                  stroke="#D99B62"
                  strokeWidth="1.2"
                  opacity="0.7"
                />
                <rect
                  x="530"
                  y="246"
                  width="64"
                  height="112"
                  rx="22"
                  fill="none"
                  stroke="#D99B62"
                  strokeWidth="1.2"
                  opacity="0.7"
                />

                <image
                  href="/images/catering-events.webp"
                  x="0"
                  y="0"
                  width="600"
                  height="440"
                  preserveAspectRatio="xMidYMid slice"
                  clipPath="url(#mfc-catering-triptych)"
                />
              </svg>

              {/* Mobile Clean Rounded Photo */}
              <div className="overflow-hidden rounded-3xl border border-[#E6CEB4] bg-white shadow-sm sm:hidden">
                <img
                  src="/images/catering-events.webp"
                  alt="MFC event catering buffet spread with brass chafing dishes, biryani, sweets, and floral decor"
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
