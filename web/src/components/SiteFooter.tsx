import React from "react";
import Link from "next/link";
import {
  Bike,
  Cake,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import type { Branch, BrandInfo } from "@/lib/types";

const QUICK_LINKS = [
  { href: "/", label: "Home" },
  { href: "/menu", label: "Menu" },
  { href: "/catering", label: "Catering & Events" },
  { href: "/bakery", label: "Custom Cakes" },
  { href: "/branches", label: "Our Branches" },
  { href: "/#branches-panel", label: "Contact Us" },
] as const;

const SERVICES = [
  { href: "/food-court", label: "Dine-In", Icon: Utensils },
  { href: "/menu", label: "Takeaway", Icon: ShoppingBag },
  { href: "/menu", label: "Home Delivery", Icon: Bike },
  { href: "/catering", label: "Event Catering", Icon: Utensils },
  { href: "/bakery", label: "Custom Cakes", Icon: Cake },
] as const;

export function SiteFooter({
  brand,
  branches,
}: {
  brand: BrandInfo;
  branches: Branch[];
}) {
  const flagship = branches[0];
  const whatsappUrl = `https://wa.me/${flagship?.whatsappPhone || "918083444888"}`;

  return (
    <footer className="relative overflow-hidden bg-[radial-gradient(circle_at_50%_15%,#D9480F_0%,#C83D09_60%,#A62E04_100%)] pb-20 text-[#FFF5EB] lg:pb-0">
      {/* Top Warm-Gold Scalloped Edge & Corner Mandala Flourishes */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative w-full overflow-hidden leading-none"
      >
        <svg
          viewBox="0 0 1440 52"
          preserveAspectRatio="none"
          className="block h-8 w-full sm:h-11"
        >
          <path
            d="M0,0 L1440,0 L1440,10 C1280,46 1140,46 980,20 C840,-2 600,-2 460,20 C300,46 160,46 0,10 Z"
            fill="#F8E9D6"
          />
          <path
            d="M0,10 C160,46 300,46 460,20 C600,-2 840,-2 980,20 C1140,46 1280,46 1440,10"
            fill="none"
            stroke="#F6C87E"
            strokeWidth="2.5"
          />
        </svg>
      </div>

      {/* Subtle Top Corner Mandalas */}
      <svg
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-2 h-24 w-24 opacity-25 sm:h-28 sm:w-28"
      >
        <g stroke="#F8D292" strokeWidth="1.2">
          <circle cx="10" cy="10" r="64" />
          <circle cx="10" cy="10" r="46" strokeDasharray="4 4" />
          <circle cx="10" cy="10" r="28" />
        </g>
      </svg>
      <svg
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-2 h-24 w-24 opacity-25 sm:h-28 sm:w-28"
      >
        <g stroke="#F8D292" strokeWidth="1.2">
          <circle cx="110" cy="10" r="64" />
          <circle cx="110" cy="10" r="46" strokeDasharray="4 4" />
          <circle cx="110" cy="10" r="28" />
        </g>
      </svg>

      {/* Main 4-Column Content */}
      <div className="relative z-10 mx-auto max-w-[1440px] px-5 pt-8 pb-6 sm:px-8 lg:px-12">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Column 1: MFC Branding */}
          <div className="lg:col-span-4 lg:border-r lg:border-[#F8D292]/25 lg:pr-8">
            <div className="inline-flex flex-col items-start">
              <p className="font-serif text-4xl font-bold tracking-tight text-[#FFE7BA]">
                MFC
              </p>
              <p className="mt-1 text-xs font-semibold tracking-wide text-[#FFE9D0]">
                Sweets · Biryanis · Dining · Cakes
              </p>
            </div>

            <div className="my-4 h-[1px] w-44 bg-[#F8D292]/40" aria-hidden="true" />

            <p className="max-w-xs text-xs leading-relaxed text-[#FFE9D0]/90 sm:text-[13px]">
              A trusted name for authentic sweets, aromatic biryanis,
              delightful dining and custom cakes since {brand.foundedYear}.
            </p>

            {/* Cream & Gold Social Icons */}
            <div className="mt-5 flex items-center gap-3">
              <a
                href={brand.socials.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="MFC on Instagram"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F6C87E]/70 bg-white/10 text-[#FFE7BA] transition hover:bg-white/20"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                  <rect x="2" y="2" width="20" height="20" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" />
                </svg>
              </a>
              <a
                href={brand.socials.youtube}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="MFC on YouTube"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F6C87E]/70 bg-white/10 text-[#FFE7BA] transition hover:bg-white/20"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                  <rect x="2" y="5" width="20" height="14" rx="4" />
                  <polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none" />
                </svg>
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat with MFC on WhatsApp"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F6C87E]/70 bg-white/10 text-[#FFE7BA] transition hover:bg-white/20"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="lg:col-span-2 lg:border-r lg:border-[#F8D292]/25 lg:pr-6">
            <h3 className="font-serif text-lg font-bold text-[#FFE7BA]">
              Quick Links
            </h3>
            <div className="mb-4 mt-1.5 h-[1px] w-20 bg-[#F8D292]/45" aria-hidden="true" />
            <ul className="space-y-2 text-[13px] text-[#FFF5EB]/95">
              {QUICK_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="transition-colors hover:text-[#FFE7BA] hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Our Services */}
          <div className="lg:col-span-3 lg:border-r lg:border-[#F8D292]/25 lg:pr-6">
            <h3 className="font-serif text-lg font-bold text-[#FFE7BA]">
              Our Services
            </h3>
            <div className="mb-4 mt-1.5 h-[1px] w-24 bg-[#F8D292]/45" aria-hidden="true" />
            <ul className="space-y-2.5 text-[13px] text-[#FFF5EB]/95">
              {SERVICES.map(({ href, label, Icon }) => (
                <li key={label}>
                  <Link
                    href={href}
                    className="inline-flex items-center gap-2.5 transition-colors hover:text-[#FFE7BA]"
                  >
                    <Icon
                      className="h-4 w-4 shrink-0 text-[#FFE7BA]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Get in Touch (Authoritative MFC Records) */}
          <div className="lg:col-span-3">
            <h3 className="font-serif text-lg font-bold text-[#FFE7BA]">
              Get in Touch
            </h3>
            <div className="mb-4 mt-1.5 h-[1px] w-24 bg-[#F8D292]/45" aria-hidden="true" />
            <ul className="space-y-3 text-[13px] text-[#FFF5EB]/95">
              <li className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE7BA]"
                  aria-hidden="true"
                />
                <span>
                  {flagship?.shortName || "Thagarapuvalasa"}, Bheemunipatnam, AP{" "}
                  {flagship?.pin ? `· ${flagship.pin}` : ""}
                </span>
              </li>
              {flagship && (
                <li>
                  <a
                    href={`tel:${flagship.primaryPhone.replace(/\s+/g, "")}`}
                    className="inline-flex items-center gap-2.5 tabular-nums hover:text-[#FFE7BA] hover:underline"
                  >
                    <Phone
                      className="h-4 w-4 shrink-0 text-[#FFE7BA]"
                      aria-hidden="true"
                    />
                    <span>{flagship.primaryPhone}</span>
                  </a>
                </li>
              )}
              <li>
                <a
                  href={`mailto:${brand.email}`}
                  className="inline-flex items-center gap-2.5 hover:text-[#FFE7BA] hover:underline"
                >
                  <Mail
                    className="h-4 w-4 shrink-0 text-[#FFE7BA]"
                    aria-hidden="true"
                  />
                  <span>{brand.email}</span>
                </a>
              </li>
              {flagship && (
                <li className="flex items-start gap-2.5">
                  <Clock
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE7BA]"
                    aria-hidden="true"
                  />
                  <span>{flagship.hoursSummary}</span>
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>

      {/* Indian Architectural Skyline in Ivory Line Art */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative w-full overflow-hidden pt-4 leading-none"
      >
        <svg
          viewBox="0 0 1440 110"
          preserveAspectRatio="xMidYMax slice"
          className="block h-20 w-full sm:h-24 lg:h-28"
          fill="none"
        >
          <g stroke="#FCE2B8" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" opacity="0.72">
            {/* Horizon */}
            <path d="M0,96 Q360,84 720,96 T1440,94" />
            {/* Left Heritage Buildings & Trees */}
            <circle cx="110" cy="68" r="18" />
            <line x1="110" y1="86" x2="110" y2="96" />
            <rect x="165" y="60" width="90" height="35" />
            <path d="M158,60 L210,44 L262,60" />
            <rect x="180" y="72" width="12" height="16" rx="6" />
            <rect x="204" y="72" width="12" height="16" rx="6" />
            <rect x="228" y="72" width="12" height="16" rx="6" />
            <circle cx="320" cy="66" r="20" />
            <line x1="320" y1="86" x2="320" y2="96" />
            <rect x="380" y="64" width="76" height="31" />
            <rect x="394" y="74" width="12" height="14" rx="5" />
            <rect x="418" y="74" width="12" height="14" rx="5" />
            {/* Central South Indian Temple Gopuram */}
            <rect x="654" y="72" width="132" height="24" />
            <rect x="668" y="54" width="104" height="18" />
            <rect x="682" y="38" width="76" height="16" />
            <rect x="696" y="24" width="48" height="14" />
            <path d="M704,24 L720,10 L736,24" />
            <line x1="720" y1="4" x2="720" y2="10" />
            <rect x="708" y="76" width="24" height="20" rx="10" />
            <rect x="676" y="78" width="12" height="12" rx="4" />
            <rect x="752" y="78" width="12" height="12" rx="4" />
            {/* Right Heritage Buildings & Trees */}
            <rect x="960" y="62" width="84" height="33" />
            <path d="M954,62 L1002,46 L1050,62" />
            <rect x="976" y="72" width="12" height="15" rx="5" />
            <rect x="1000" y="72" width="12" height="15" rx="5" />
            <rect x="1024" y="72" width="12" height="15" rx="5" />
            <circle cx="1115" cy="66" r="19" />
            <line x1="1115" y1="85" x2="1115" y2="96" />
            <rect x="1175" y="60" width="96" height="35" />
            <rect x="1194" y="72" width="14" height="16" rx="6" />
            <rect x="1220" y="72" width="14" height="16" rx="6" />
            <circle cx="1335" cy="68" r="18" />
            <line x1="1335" y1="86" x2="1335" y2="96" />
          </g>
        </svg>
      </div>

      {/* Bottom Copyright & Legal Bar */}
      <div className="bg-[#9E2A02] px-5 py-4 text-center text-[11.5px] text-[#FFE9D0]/90 sm:px-8">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-1.5 sm:flex-row">
          <p>
            © {new Date().getFullYear()} {brand.legalName}. Founded{" "}
            {brand.foundedDate}.
          </p>
          <p>
            GSTIN: {brand.gstin} · Founders: {brand.founders.join(" & ")}
          </p>
        </div>
      </div>
    </footer>
  );
}
