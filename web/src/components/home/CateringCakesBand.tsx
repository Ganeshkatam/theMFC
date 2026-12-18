import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Gem,
  MessageCircle,
  PartyPopper,
  Users,
} from "lucide-react";
import type { Branch } from "@/lib/types";

const OCCASIONS = [
  { label: "Weddings", Icon: Gem },
  { label: "Family Functions", Icon: Users },
  { label: "Corporate Events", Icon: Building2 },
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
      className="relative overflow-hidden bg-[#FDF5EA]"
    >
      <div className="grid w-full grid-cols-1 lg:min-h-[520px] lg:grid-cols-12">
        {/* Left Content Panel */}
        <div className="relative z-10 flex flex-col justify-center bg-[#FDF5EA] px-6 py-12 sm:px-10 lg:col-span-5 lg:py-16 lg:pl-14 lg:pr-6 xl:pl-20 2xl:pl-28">
          {/* Subtle Bottom-Left Mandala Watermark */}
          <svg
            viewBox="0 0 120 120"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 opacity-25 sm:h-32 sm:w-32"
          >
            <g stroke="#D99B62" strokeWidth="1.2">
              <circle cx="10" cy="110" r="64" />
              <circle cx="10" cy="110" r="48" strokeDasharray="4 4" />
              <circle cx="10" cy="110" r="32" />
              <circle cx="10" cy="110" r="16" />
              <path d="M10,46 L10,120 M0,110 L74,110 M10,110 L56,64" />
            </g>
          </svg>

          {/* Eyebrow */}
          <div className="relative flex items-center gap-3.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
              Catering &amp; Events
            </span>
            <span
              className="h-[1px] w-16 bg-[#D99B62]/65 sm:w-20"
              aria-hidden="true"
            />
          </div>

          {/* Serif Heading */}
          <h2 className="relative mt-3.5 font-serif text-[34px] font-bold leading-[1.08] tracking-[-0.015em] text-[#4A0E14] sm:text-[42px] xl:text-[48px]">
            Make Every
            <br />
            Occasion Special
          </h2>

          {/* Description */}
          <p className="relative mt-4 max-w-md text-[15px] leading-relaxed text-[#3D2E27] sm:text-[16px]">
            From intimate gatherings to grand celebrations, MFC brings
            exceptional food, seamless service and a memorable dining experience
            to your events.
          </p>

          {/* 4 Occasion Pillars */}
          <div className="relative mt-8 grid max-w-lg grid-cols-2 gap-y-4 sm:grid-cols-4 sm:gap-y-0 sm:divide-x sm:divide-[#E5D3BE]">
            {OCCASIONS.map(({ label, Icon }, idx) => (
              <div
                key={label}
                className={`flex flex-col items-center px-2 text-center ${
                  idx === 0 ? "sm:pl-0" : ""
                } ${idx === OCCASIONS.length - 1 ? "sm:pr-0" : ""}`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FCE7D2] text-[#D95B16]">
                  <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="mt-2 text-xs font-bold leading-snug text-[#2A1810]">
                  {label}
                </span>
              </div>
            ))}
          </div>

          {/* Primary & Secondary CTAs */}
          <div className="relative mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              href="/catering"
              className="inline-flex items-center gap-2 rounded-xl bg-[#D95B16] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <span>Plan Your Event</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <a
              href={quoteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[#D95B16]/75 bg-white/75 px-5 py-3 text-sm font-semibold text-[#D95B16] transition-colors hover:bg-[#D95B16] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Get a Quote</span>
            </a>
          </div>
        </div>

        {/* Right Full-Bleed Catering Buffet Photo */}
        <div className="relative min-h-[280px] sm:min-h-[360px] lg:col-span-7 lg:min-h-full">
          <img
            src="/images/catering-events.webp"
            alt="MFC event catering buffet spread with brass chafing dishes, biryani, sweets, and celebration decor"
            loading="lazy"
            className="h-full w-full object-cover object-center"
          />

          {/* Curved Parchment-to-Gold Edge Divider (Desktop) */}
          <svg
            viewBox="0 0 140 600"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-px z-10 hidden h-full w-28 lg:block xl:w-36"
          >
            <path
              d="M0,0 L120,0 C18,160 44,410 18,600 L0,600 Z"
              fill="#FDF5EA"
            />
            <path
              d="M120,0 C18,160 44,410 18,600"
              fill="none"
              stroke="#C98A4B"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </section>
  );
}
