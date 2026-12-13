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
    <footer className="border-t border-border-warm bg-gray-900 pb-20 text-gray-200 lg:pb-8">
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="space-y-1.5 lg:col-span-4">
            <p className="font-serif text-xl font-semibold text-white">
              {brand.shortName}
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-turmeric-soft">
              Sri Manikanta Sweets &amp; Bakery · Since {brand.foundedYear}
            </p>
            <p className="text-xs leading-relaxed text-gray-400">
              {brand.originStory}
            </p>
          </div>

          {/* Quick Links */}
          <div className="lg:col-span-2">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-turmeric-soft">
              Explore
            </h3>
            <ul className="space-y-1.5 text-xs text-gray-300">
              <li>
                <Link href="/menu" className="hover:text-turmeric-soft">
                  Explore Menu
                </Link>
              </li>
              <li>
                <Link href="/bakery" className="hover:text-turmeric-soft">
                  Sweets &amp; Custom Cakes
                </Link>
              </li>
              <li>
                <Link href="/catering" className="hover:text-turmeric-soft">
                  Catering
                </Link>
              </li>
              <li>
                <Link href="/branches" className="hover:text-turmeric-soft">
                  Branches
                </Link>
              </li>
              <li>
                <Link href="/qr" className="hover:text-turmeric-soft">
                  QR Table Menu
                </Link>
              </li>
            </ul>
          </div>

          {/* Branches */}
          <div className="lg:col-span-3">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-turmeric-soft">
              Branches
            </h3>
            <ul className="space-y-2 text-xs text-gray-300">
              {branches.map((branch) => (
                <li key={branch.id} className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-medium text-white">{branch.shortName}</span>
                  <a
                    href={`tel:${branch.primaryPhone.replace(/\s+/g, "")}`}
                    className="font-medium text-turmeric-soft tabular-nums hover:underline"
                  >
                    {branch.primaryPhone}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal & Channels */}
          <div className="space-y-2 text-xs lg:col-span-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-turmeric-soft">
              Legal &amp; Official Channels
            </h3>
            <div className="space-y-0.5 text-gray-400">
              <p className="font-semibold text-white">{brand.legalName}</p>
              <p>GSTIN: {brand.gstin} · FSSAI: {brand.fssai}</p>
              <p>
                <a
                  href={`mailto:${brand.email}`}
                  className="text-turmeric-soft hover:underline"
                >
                  {brand.email}
                </a>
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-1 font-medium text-turmeric-soft">
              <a href={brand.socials.youtube} target="_blank" rel="noopener noreferrer" className="hover:underline">
                YouTube
              </a>
              <a href={brand.socials.instagram} target="_blank" rel="noopener noreferrer" className="hover:underline">
                Instagram
              </a>
              <a href={brand.socials.facebook} target="_blank" rel="noopener noreferrer" className="hover:underline">
                Facebook
              </a>
              <a href={brand.socials.indiamart} target="_blank" rel="noopener noreferrer" className="hover:underline">
                IndiaMART
              </a>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-1 border-t border-white/10 pt-4 text-[11px] text-gray-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {brand.legalName}. Founded {brand.foundedDate}.
          </p>
          <p>
            Founders: {brand.founders.join(" & ")} · Bheemunipatnam, Andhra Pradesh
          </p>
        </div>
      </div>
    </footer>
  );
}
