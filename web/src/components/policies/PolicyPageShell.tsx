import React from "react";
import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import type { Branch, BrandInfo } from "@/lib/types";

export const POLICY_NAV_LINKS = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-and-conditions", label: "Terms & Conditions" },
  { href: "/refund-and-cancellation-policy", label: "Refund & Cancellation" },
  { href: "/delivery-policy", label: "Delivery Policy" },
  { href: "/cookie-policy", label: "Cookie Policy" },
  { href: "/faq", label: "FAQs" },
] as const;

export interface PolicySectionLink {
  id: string;
  label: string;
}

interface PolicyPageShellProps {
  currentPath: (typeof POLICY_NAV_LINKS)[number]["href"];
  eyebrow: string;
  title: string;
  description: string;
  lastUpdated: string;
  effectiveDate?: string;
  version?: string;
  brand: BrandInfo;
  flagship?: Branch;
  sectionLinks?: PolicySectionLink[];
  children: React.ReactNode;
}

export function PolicyPageShell({
  currentPath,
  eyebrow,
  title,
  description,
  lastUpdated,
  effectiveDate,
  version,
  brand,
  flagship,
  sectionLinks = [],
  children,
}: PolicyPageShellProps) {
  const primaryPhone = flagship?.primaryPhone || "";
  const telHref = primaryPhone ? `tel:${primaryPhone.replace(/\s+/g, "")}` : "";
  const waDigits = (flagship?.whatsappPhone || primaryPhone).replace(/\D/g, "");
  const waUrl = waDigits ? `https://wa.me/${waDigits}` : "";
  const hasVerifiedFssai =
    Boolean(brand.fssai) && !/pending/i.test(brand.fssai);
  const displayName = brand.shortName?.trim() || "Manikanta Food Court";

  return (
    <div className="min-h-[80vh] overflow-x-clip bg-[#FCF6EA] text-[#241309]">
      {/* Compact Hero Band */}
      <section
        aria-labelledby="policy-page-heading"
        className="border-b border-[#EFE1D2] bg-[linear-gradient(180deg,#FFF5E8_0%,#FCF6EA_100%)]"
      >
        <div className="mx-auto w-full max-w-[1920px] px-3 py-6 sm:px-5 sm:py-8 lg:px-6 lg:py-9 xl:px-7">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D94F04]">
            {eyebrow}
          </p>
          <h1
            id="policy-page-heading"
            className="mt-1.5 text-balance font-serif text-[30px] font-bold leading-tight tracking-tight text-[#241309] sm:text-[40px] lg:text-[46px]"
          >
            {title}
          </h1>
          <p className="mt-2 max-w-3xl text-[14.5px] leading-relaxed text-[#4E433A] sm:text-[15.5px]">
            {description}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-[#6E5C4E]">
            {version && (
              <span className="inline-flex items-center rounded-full border border-[#E5D4C3] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#9A3412] tabular-nums">
                Version {version}
              </span>
            )}
            {effectiveDate && <span>Effective Date: {effectiveDate}</span>}
            <span>Last Updated: {lastUpdated}</span>
            <span>{displayName}</span>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1920px] px-3 py-6 sm:px-5 sm:py-8 lg:px-6 lg:py-9 xl:px-7">
        {/* Mobile / Tablet horizontal policy switcher */}
        <nav
          aria-label="Help and policy pages"
          className="no-scrollbar mb-5 flex gap-2 overflow-x-auto overscroll-x-contain pb-1 lg:hidden"
        >
          {POLICY_NAV_LINKS.map((item) => {
            const active = item.href === currentPath;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-full px-4 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
                  active
                    ? "bg-[#EA580C] text-white shadow-[0_4px_12px_rgba(234,88,12,0.25)]"
                    : "border border-[#E5D4C3] bg-[#FFFCF8] text-[#3D2E25] hover:border-[#D98249] hover:text-[#C2410C]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start xl:grid-cols-[280px_minmax(0,1fr)]">
          {/* Desktop sticky sidebar */}
          <aside className="hidden space-y-4 lg:sticky lg:top-24 lg:block">
            <nav
              aria-label="Help and policy pages"
              className="rounded-[20px] border border-[#EEDEC9] bg-[#FFFCF8] p-3 shadow-[0_6px_20px_rgba(36,19,9,0.04)]"
            >
              <p className="px-3 pb-2 pt-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#7A6A5C]">
                Help &amp; Policies
              </p>
              <ul className="space-y-1">
                {POLICY_NAV_LINKS.map((item) => {
                  const active = item.href === currentPath;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-[40px] items-center rounded-xl px-3 text-[13.5px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
                          active
                            ? "bg-[#EA580C] text-white shadow-[0_4px_12px_rgba(234,88,12,0.24)]"
                            : "text-[#3D2E25] hover:bg-[#FFF5E8] hover:text-[#C2410C]"
                        }`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {sectionLinks.length > 0 && (
              <nav
                aria-label="On this page"
                className="rounded-[20px] border border-[#EEDEC9] bg-[#FFF4E6] p-4"
              >
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7A6A5C]">
                  On This Page
                </p>
                <ul className="mt-2.5 space-y-1.5 text-[13px]">
                  {sectionLinks.map((sec) => (
                    <li key={sec.id}>
                      <a
                        href={`#${sec.id}`}
                        className="block rounded-lg px-2 py-1 text-[#4E433A] transition hover:bg-white/70 hover:text-[#C2410C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                      >
                        {sec.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </aside>

          {/* Main Reading Column */}
          <div className="min-w-0 space-y-6">
            <article className="rounded-[24px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_8px_28px_rgba(36,19,9,0.04)] sm:p-7 lg:p-9">
              <div className="max-w-[1040px] space-y-8 text-[14.5px] leading-relaxed text-[#3D2E25] sm:text-[15.5px]">
                {children}
              </div>
            </article>

            {/* Real Business Support Strip */}
            <section
              aria-labelledby="policy-support-heading"
              className="rounded-[22px] border border-[#EEDEC9] bg-[#FFF4E6] p-5 sm:p-6"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <h2
                    id="policy-support-heading"
                    className="font-serif text-[22px] font-bold text-[#241309]"
                  >
                    Need Help With an Order or Policy?
                  </h2>
                  <p className="mt-1 text-sm text-[#574E45]">
                    Contact {displayName} directly regarding our Thagarapuvalasa or Sangivalasa
                    branches.
                    {brand.gstin ? ` GSTIN: ${brand.gstin}.` : ""}
                    {hasVerifiedFssai ? ` FSSAI: ${brand.fssai}.` : ""}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5 lg:flex-nowrap">
                  {telHref && (
                    <a
                      href={telHref}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-full border-[1.5px] border-[#D98249] bg-white px-4 text-xs font-bold text-[#C2410C] transition hover:bg-[#FFF1E1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="tabular-nums">{primaryPhone}</span>
                    </a>
                  )}
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-full border-[1.5px] border-[#2C9A4C] bg-white px-4 text-xs font-bold text-[#1B7A37] transition hover:bg-[#ECF9F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C9A4C]"
                    >
                      <WhatsAppIcon className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  )}
                  {brand.email && (
                    <a
                      href={`mailto:${brand.email}`}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-4 text-xs font-bold text-white transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      Email Support
                    </a>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
