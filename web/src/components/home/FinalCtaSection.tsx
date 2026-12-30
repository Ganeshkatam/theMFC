import React from "react";
import Link from "next/link";
import { ArrowRight, Phone, Utensils } from "lucide-react";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import type { Branch, BrandInfo } from "@/lib/types";

export function FinalCtaSection({
  brand,
  flagship,
}: {
  brand: BrandInfo;
  flagship?: Branch;
}) {
  const phone = flagship?.primaryPhone?.trim() || "";
  const whatsappDigits = flagship?.whatsappPhone?.replace(/\D/g, "") || "";
  const whatsappUrl = whatsappDigits ? `https://wa.me/${whatsappDigits}` : "";

  return (
    <section
      aria-label="Start your order"
      className="bg-[#FDF7F0] py-14 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="overflow-hidden rounded-3xl bg-[linear-gradient(135deg,#460D0B_0%,#6A1812_55%,#8E2511_100%)] px-5 py-9 text-center text-white shadow-[0_20px_50px_rgba(70,13,11,0.22)] sm:px-12 sm:py-16">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#F5B06C] sm:text-xs">
            Ready to Order?
          </p>
          <h2 className="mx-auto mt-3 max-w-2xl font-serif text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
            Freshly Prepared, Ready When You Are
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
            Browse our full restaurant menu and place an order for delivery, pickup, or table dining. Branch availability and pricing are confirmed inside checkout.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 rounded-xl bg-[#D95B16] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#BF4B0E]"
            >
              <Utensils className="h-4 w-4" aria-hidden="true" />
              <span>Order Online</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/20"
            >
              <span>Explore Menu</span>
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-white/15 pt-6 text-xs font-medium text-white/85 sm:text-sm">
            {phone && (
              <a
                href={`tel:${phone.replace(/\s+/g, "")}`}
                className="inline-flex items-center gap-1.5 hover:text-[#F5B06C]"
              >
                <Phone className="h-3.5 w-3.5 text-[#F5B06C]" aria-hidden="true" />
                {phone}
              </a>
            )}
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#F5B06C]"
              >
                <WhatsAppIcon className="h-3.5 w-3.5 text-[#F5B06C]" />
                WhatsApp Us
              </a>
            )}
            {brand.email && <span>{brand.email}</span>}
          </div>
        </div>
      </div>
    </section>
  );
}
