import React from "react";
import Link from "next/link";
import {
  Bike,
  Clock,
  Mail,
  MapPin,
  Phone,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import type { Branch, BrandInfo } from "@/lib/types";

const QUICK_LINKS = [
  { href: "/", label: "Home" },
  { href: "/menu", label: "Menu" },
  { href: "/offers", label: "Offers" },
  { href: "/orders", label: "Orders" },
  { href: "/reservations", label: "Reservations" },
  { href: "/our-legacy", label: "Our Legacy" },
  { href: "/gallery", label: "Gallery" },
  { href: "/branches", label: "Our Branches" },
  { href: "/account", label: "My Account" },
  { href: "/contact", label: "Contact Us" },
] as const;

const SERVICES = [
  { href: "/reservations", label: "Dine-In", Icon: Utensils },
  { href: "/menu", label: "Takeaway", Icon: ShoppingBag },
  { href: "/menu", label: "Home Delivery", Icon: Bike },
] as const;

const POLICY_LINKS = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-and-conditions", label: "Terms & Conditions" },
  { href: "/refund-and-cancellation-policy", label: "Refund & Cancellation" },
  { href: "/delivery-policy", label: "Delivery Policy" },
  { href: "/cookie-policy", label: "Cookie Policy" },
  { href: "/faq", label: "FAQs" },
] as const;

export function SiteFooter({
  brand,
  branches,
}: {
  brand: BrandInfo;
  branches: Branch[];
}) {
  const flagship = branches[0];
  const whatsappDigits = (flagship?.whatsappPhone || flagship?.primaryPhone || "").replace(/\D/g, "");
  const whatsappUrl = whatsappDigits ? `https://wa.me/${whatsappDigits}` : "";

  return (
    <footer
      id="contact"
      className="relative scroll-mt-[74px] overflow-hidden bg-[radial-gradient(circle_at_50%_15%,#D9480F_0%,#C83D09_60%,#A62E04_100%)] pb-28 text-[#FFF5EB] lg:pb-0"
    >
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
              <Link
                href="/"
                className="inline-block transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFE7BA]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/mfc-logo-light.webp"
                  alt="MFC — Manikanta Food Court"
                  width={156}
                  height={105}
                  loading="lazy"
                  className="h-[74px] w-auto object-contain sm:h-[82px]"
                />
              </Link>
              <p className="mt-2 text-xs font-semibold tracking-wide text-[#FFE9D0]">
                Biryanis · Curries · Grill · Burgers
              </p>
            </div>

            <div className="my-4 h-[1px] w-44 bg-[#F8D292]/40" aria-hidden="true" />

            <p className="max-w-xs text-xs leading-relaxed text-[#FFE9D0]/90 sm:text-[13px]">
              A trusted name for authentic biryanis, charcoal grills, curries,
              and family dining.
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
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Chat with MFC on WhatsApp"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F6C87E]/70 bg-white/10 text-[#FFE7BA] transition hover:bg-white/20"
                >
                  <WhatsAppIcon className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="lg:col-span-3 lg:border-r lg:border-[#F8D292]/25 lg:pr-6">
            <h3 className="font-serif text-lg font-bold text-[#FFE7BA]">
              Quick Links
            </h3>
            <div className="mb-4 mt-1.5 h-[1px] w-20 bg-[#F8D292]/45" aria-hidden="true" />
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px] text-[#FFF5EB]/95">
              {QUICK_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="whitespace-nowrap transition-colors hover:text-[#FFE7BA] hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Our Services */}
          <div className="lg:col-span-2 lg:border-r lg:border-[#F8D292]/25 lg:pr-6">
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
              {flagship && (
                <li className="flex items-start gap-2.5">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE7BA]"
                    aria-hidden="true"
                  />
                  <span>
                    {flagship.shortName || flagship.name}
                    {flagship.pin ? ` · ${flagship.pin}` : ""}
                  </span>
                </li>
              )}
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
        className="pointer-events-none relative w-full overflow-hidden pt-2 leading-none"
      >
        <img
          src="/images/footervillage.webp"
          alt=""
          width={1600}
          height={235}
          loading="lazy"
          className="mx-auto block h-auto w-full max-w-[1600px] select-none object-contain object-bottom"
        />
      </div>

      {/* Bottom Copyright & Legal Bar */}
      <div className="bg-[#9E2A02] px-4 py-4 text-center text-[11.5px] text-[#FFE9D0]/90 sm:px-6 lg:px-7">
        <div className="mx-auto flex w-full max-w-[1920px] flex-col items-center justify-between gap-2.5 xl:flex-row xl:gap-4">
          <p className="xl:shrink-0">
            © {new Date().getFullYear()}{" "}
            {brand.shortName?.trim() || "Manikanta Food Court"}. All rights
            reserved.
          </p>
          <nav
            aria-label="Help and legal policies"
            className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11.5px]"
          >
            {POLICY_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="whitespace-nowrap text-[#FFE9D0]/95 underline-offset-2 transition-colors hover:text-[#FFE7BA] hover:underline"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <p className="xl:shrink-0">
            GSTIN: {brand.gstin} · Founders: {brand.founders.join(" & ")}
          </p>
        </div>
      </div>
    </footer>
  );
}
