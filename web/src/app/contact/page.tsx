import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronRight,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Store,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { readStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Call, WhatsApp, or email Manikanta Food Court (MFC) for orders, reservations, feedback, and branch directions in Thagarapuvalasa and Sangivalasa.",
};

function digitsOnly(phone?: string | null): string {
  return String(phone || "").replace(/\D/g, "");
}

function formatWaPhone(rawDigits: string, fallback: string): string {
  if (!rawDigits) return fallback;
  if (rawDigits.length === 12 && rawDigits.startsWith("91")) {
    return `+91 ${rawDigits.slice(2, 7)} ${rawDigits.slice(7)}`;
  }
  return fallback || `+${rawDigits}`;
}

export default async function ContactPage() {
  const store = await readStore();
  const { brand, branches } = store;
  const flagship = branches[0];

  const primaryPhone = flagship?.primaryPhone || brand.representative?.phone || "";
  const primaryTelHref = primaryPhone ? `tel:${primaryPhone.replace(/\s+/g, "")}` : "";
  const flagshipWaDigits = digitsOnly(flagship?.whatsappPhone || primaryPhone);
  const flagshipWaHref = flagshipWaDigits ? `https://wa.me/${flagshipWaDigits}` : "";
  const flagshipWaLabel = formatWaPhone(flagshipWaDigits, primaryPhone);

  return (
    <div className="min-h-[80vh] overflow-x-clip bg-[#FCF6EA] text-[#241309]">
      {/* Full-bleed Hero Band */}
      <section
        aria-labelledby="contact-page-heading"
        className="relative overflow-hidden bg-[#FDEBD3]"
      >
        <Image
          src="/images/contact/contact-hero.webp"
          alt="MFC support channels featuring headphones, phone, chat bubble, envelope, and storefront sketch"
          fill
          priority
          sizes="100vw"
          className="pointer-events-none select-none object-cover object-right"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(253,239,220,0.92)_0%,rgba(253,239,220,0.72)_45%,rgba(253,239,220,0)_76%)] lg:bg-[linear-gradient(90deg,rgba(253,239,220,0.45)_0%,rgba(253,239,220,0.18)_36%,rgba(253,239,220,0)_60%)]"
        />
        <div className="relative z-10 mx-auto flex min-h-[170px] max-w-[1320px] flex-col justify-center px-4 py-7 sm:min-h-[205px] sm:px-6 lg:min-h-[236px] lg:px-10">
          <div className="max-w-lg">
            <h1
              id="contact-page-heading"
              className="text-balance font-serif text-[clamp(2rem,1.4rem+1.6vw,2.75rem)] font-bold leading-tight tracking-tight text-[#241309]"
            >
              Contact Us
            </h1>
            <p className="mt-2 max-w-md text-[14.5px] leading-relaxed text-[#4E433A] sm:text-[15.5px]">
              We&apos;re here to help you with orders, reservations, feedback or
              any queries.
            </p>
            <span
              aria-hidden="true"
              className="mt-3.5 block h-1 w-14 rounded-full bg-[#EA580C]"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1320px] px-4 pb-16 pt-6 sm:px-6 sm:pt-7 lg:px-10 lg:pb-20 lg:pt-8">
        {/* Main Two-Column Content */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Get in Touch */}
          <section
            aria-labelledby="get-in-touch-heading"
            className="rounded-[24px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_8px_28px_rgba(36,19,9,0.045)] sm:p-7 lg:col-span-5"
          >
            <h2
              id="get-in-touch-heading"
              className="font-serif text-[26px] font-bold leading-tight text-[#241309] sm:text-[30px]"
            >
              Get in Touch
            </h2>

            <div className="mt-5 divide-y divide-[#F0E2D3]">
              {/* Call Us */}
              {primaryPhone && (
                <a
                  href={primaryTelHref}
                  className="group flex items-start gap-4 py-5 first:pt-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#FDEADC] text-[#D94F04] transition group-hover:bg-[#EA580C] group-hover:text-white"
                  >
                    <Phone className="h-6 w-6" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] font-bold text-[#241309]">Call Us</p>
                    <p className="mt-0.5 text-xs text-[#574E45] sm:text-[13px]">
                      Talk to our team for orders or reservations.
                    </p>
                    <p className="mt-1.5 text-base font-bold text-[#C2410C] tabular-nums group-hover:underline sm:text-[17px]">
                      {primaryPhone}
                    </p>
                  </div>
                </a>
              )}

              {/* WhatsApp */}
              {flagshipWaHref && (
                <a
                  href={flagshipWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-4 py-5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#E7F6EA] text-[#1F8A3D] transition group-hover:bg-[#1F8A3D] group-hover:text-white"
                  >
                    <WhatsAppIcon className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] font-bold text-[#241309]">WhatsApp</p>
                    <p className="mt-0.5 text-xs text-[#574E45] sm:text-[13px]">
                      Message us for quick support and updates.
                    </p>
                    <p className="mt-1.5 text-base font-bold text-[#C2410C] tabular-nums group-hover:underline sm:text-[17px]">
                      {flagshipWaLabel}
                    </p>
                  </div>
                  <ExternalLink
                    className="mt-5 h-5 w-5 shrink-0 text-[#D94F04] transition group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </a>
              )}

              {/* Email Us */}
              {brand.email && (
                <a
                  href={`mailto:${brand.email}`}
                  className="group flex items-start gap-4 py-5 last:pb-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#FDEADC] text-[#D94F04] transition group-hover:bg-[#EA580C] group-hover:text-white"
                  >
                    <Mail className="h-6 w-6" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] font-bold text-[#241309]">Email Us</p>
                    <p className="mt-0.5 text-xs text-[#574E45] sm:text-[13px]">
                      Send your queries or feedback.
                    </p>
                    <p className="mt-1.5 break-all text-base font-bold text-[#C2410C] group-hover:underline sm:text-[17px]">
                      {brand.email}
                    </p>
                  </div>
                </a>
              )}
            </div>
          </section>

          {/* Right: Our Branches */}
          <section
            aria-labelledby="contact-branches-heading"
            className="rounded-[24px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_8px_28px_rgba(36,19,9,0.045)] sm:p-7 lg:col-span-7"
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDEADC] text-[#D94F04]"
              >
                <Store className="h-5 w-5" strokeWidth={2} />
              </span>
              <div>
                <h2
                  id="contact-branches-heading"
                  className="font-serif text-[24px] font-bold leading-tight text-[#241309] sm:text-[26px]"
                >
                  Our Branches
                </h2>
                <p className="mt-0.5 text-xs text-[#574E45] sm:text-[13.5px]">
                  Dine in, takeaway and delivery available.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              {branches.map((branch) => {
                const branchWaDigits = digitsOnly(
                  branch.whatsappPhone || branch.primaryPhone
                );
                const branchWaUrl = branchWaDigits
                  ? `https://wa.me/${branchWaDigits}`
                  : "";
                const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  branch.googleMapsQuery || `${branch.name} ${branch.address} ${branch.pin}`
                )}`;

                return (
                  <article
                    key={branch.id}
                    className="flex flex-col gap-4 rounded-2xl border border-[#EFE1D2] bg-white p-4 transition hover:border-[#DEC2A7] sm:flex-row sm:items-center sm:p-5"
                  >
                    {branch.imageUrl ? (
                      <Link
                        href={`/branches/${branch.slug}`}
                        aria-label={`View ${branch.shortName || branch.name} details`}
                        className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl border border-[#EFE1D2] bg-[#F6ECE1] sm:w-[168px]"
                      >
                        <img
                          src={branch.imageUrl}
                          alt={`${branch.shortName || branch.name} branch`}
                          loading="lazy"
                          className="h-full w-full object-cover object-center transition-transform duration-300 hover:scale-105"
                        />
                      </Link>
                    ) : null}

                    <div
                      className={`min-w-0 flex-1 ${
                        branch.imageUrl ? "sm:border-l sm:border-[#F2E5D6] sm:pl-5" : ""
                      }`}
                    >
                      <Link
                        href={`/branches/${branch.slug}`}
                        className="group flex items-start justify-between gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                      >
                        <div className="min-w-0">
                          <h3 className="flex items-center gap-1.5 text-[18px] font-bold text-[#241309] group-hover:text-[#C2410C]">
                            <MapPin
                              className="h-4 w-4 shrink-0 text-[#D94F04]"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {branch.shortName || branch.name}
                            </span>
                          </h3>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#574E45] sm:text-[13px]">
                            {branch.address}
                            {branch.pin ? ` · ${branch.pin}` : ""}
                          </p>
                          {branch.hoursSummary && (
                            <p className="mt-1 flex items-center gap-1.5 text-[11.5px] font-medium text-[#6E6055]">
                              <Clock className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                              {branch.hoursSummary}
                            </p>
                          )}
                        </div>
                        <ChevronRight
                          className="mt-1 h-5 w-5 shrink-0 text-[#D94F04] transition group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </Link>

                      <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                        {branchWaUrl && (
                          <a
                            href={branchWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#2C9A4C] bg-white px-4 text-xs font-bold text-[#1B7A37] transition hover:bg-[#ECF9F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C9A4C]"
                          >
                            <WhatsAppIcon className="h-4 w-4" />
                            WhatsApp
                          </a>
                        )}
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#D98249] bg-white px-4 text-xs font-bold text-[#C2410C] transition hover:bg-[#FFF1E1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                        >
                          <MapPin className="h-4 w-4" aria-hidden="true" />
                          View Location
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* Bottom Full-Width Map Banner */}
        <section
          aria-labelledby="find-us-heading"
          className="mt-6 flex flex-col items-start justify-between gap-4 rounded-[24px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_8px_28px_rgba(36,19,9,0.045)] sm:flex-row sm:items-center sm:px-7 sm:py-5"
        >
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
            <Image
              src="/images/empty/no-addresses.webp"
              alt=""
              width={1149}
              height={854}
              unoptimized
              aria-hidden="true"
              className="h-auto w-24 shrink-0 select-none object-contain sm:w-32"
            />
            <div className="sm:border-l sm:border-[#EFE1D2] sm:pl-6">
              <h2
                id="find-us-heading"
                className="font-serif text-[22px] font-bold leading-tight text-[#241309] sm:text-[26px]"
              >
                Find Us on Map
              </h2>
              <p className="mt-1 text-xs text-[#574E45] sm:text-sm">
                Get directions to our branches and visit us today.
              </p>
            </div>
          </div>

          <Link
            href="/branches"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full border-[1.5px] border-[#D98249] bg-white px-6 text-sm font-bold text-[#C2410C] transition hover:bg-[#FFF1E1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            <MapPin className="h-4 w-4 text-[#D94F04]" aria-hidden="true" />
            View All Locations
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
