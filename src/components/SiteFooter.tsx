import React from "react";
import Link from "next/link";
import type { Branch, BrandInfo } from "@/lib/types";

export function SiteFooter({
  brand,
  branches,
}: {
  brand: BrandInfo;
  branches: Branch[];
}) {
  return (
    <footer className="border-t border-turmeric/25 bg-espresso pb-24 text-ivory/90 lg:pb-12">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand Column */}
          <div className="space-y-3">
            <p className="font-serif text-2xl font-semibold text-ivory">
              Manikanta Food Court
            </p>
            <p className="text-xs uppercase tracking-[0.16em] text-turmeric-soft">
              Sri Manikanta Sweets &amp; Bakery · Since 1996
            </p>
            <p className="text-sm leading-relaxed text-ivory/70">
              {brand.originStory}
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-turmeric-soft">
              Explore
            </h3>
            <ul className="space-y-2 text-sm text-ivory/80">
              <li>
                <Link href="/menu" className="hover:text-turmeric-soft">
                  Digital Menu Ledger
                </Link>
              </li>
              <li>
                <Link href="/qr" className="hover:text-turmeric-soft">
                  QR Table View
                </Link>
              </li>
              <li>
                <Link href="/bakery" className="hover:text-turmeric-soft">
                  Sweets, Namkeen &amp; Custom Cakes
                </Link>
              </li>
              <li>
                <Link href="/catering" className="hover:text-turmeric-soft">
                  Bulk &amp; Event Catering
                </Link>
              </li>
              <li>
                <Link href="/branches" className="hover:text-turmeric-soft">
                  Branches &amp; Timings
                </Link>
              </li>
              <li>
                <Link href="/manager" className="text-ivory/60 hover:text-turmeric-soft">
                  Manager Rate &amp; Stock View
                </Link>
              </li>
            </ul>
          </div>

          {/* Branches */}
          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-turmeric-soft">
              Verified Branches
            </h3>
            <ul className="space-y-3 text-sm text-ivory/80">
              {branches.map((branch) => (
                <li key={branch.id}>
                  <p className="font-semibold text-ivory">{branch.shortName}</p>
                  <p className="text-xs text-ivory/65">{branch.hoursSummary}</p>
                  <a
                    href={`tel:${branch.primaryPhone.replace(/\s+/g, "")}`}
                    className="text-xs font-medium text-turmeric-soft hover:underline"
                  >
                    {branch.primaryPhone}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal & Channels */}
          <div className="space-y-3 text-sm">
            <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-turmeric-soft">
              Legal &amp; Official Channels
            </h3>
            <div className="space-y-1 text-xs text-ivory/75">
              <p className="font-semibold text-ivory">{brand.legalName}</p>
              <p>GSTIN: {brand.gstin}</p>
              <p>FSSAI License: {brand.fssai}</p>
              <p>
                Email:{" "}
                <a
                  href={`mailto:${brand.email}`}
                  className="text-turmeric-soft hover:underline"
                >
                  {brand.email}
                </a>
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-2 text-xs font-medium text-turmeric-soft">
              <a
                href={brand.socials.youtube}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                YouTube
              </a>
              <a
                href={brand.socials.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                Instagram
              </a>
              <a
                href={brand.socials.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                Facebook
              </a>
              <a
                href={brand.socials.indiamart}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                IndiaMART
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-ivory/10 pt-6 text-xs text-ivory/55 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {brand.legalName}. Founded{" "}
            {brand.foundedDate}.
          </p>
          <p>
            Founders: {brand.founders.join(" & ")} · Bheemunipatnam, Andhra Pradesh
          </p>
        </div>
      </div>
    </footer>
  );
}
