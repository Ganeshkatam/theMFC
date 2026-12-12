"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShoppingBag, X } from "lucide-react";
import { useCart } from "./CartContext";
import type { BrandInfo } from "@/lib/types";

const NAV_LINKS = [
  { href: "/menu", label: "Digital Menu" },
  { href: "/bakery", label: "Sweets & Cakes" },
  { href: "/catering", label: "Catering" },
  { href: "/branches", label: "Branches" },
  { href: "/qr", label: "QR Table View" },
];

export function SiteHeader({ brand }: { brand: BrandInfo }) {
  const pathname = usePathname();
  const { totalCount, openCart } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-espresso/10 bg-ivory/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand Emblem + Wordmark */}
        <Link
          href="/"
          className="group flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-maroon"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-turmeric/60 bg-maroon text-ivory shadow-xs transition-transform duration-300 group-hover:scale-105"
          >
            <span className="font-serif text-lg font-semibold tracking-wider text-turmeric-soft">
              M
            </span>
          </span>
          <div className="flex flex-col">
            <span className="font-serif text-lg font-semibold leading-tight tracking-tight text-espresso sm:text-xl">
              {brand.shortName}
            </span>
            <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-maroon">
              {brand.headerSubtitle}
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-6 lg:flex">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative py-1 text-sm font-medium transition-colors ${
                  active
                    ? "text-maroon"
                    : "text-cocoa hover:text-espresso"
                }`}
              >
                {link.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-maroon" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openCart}
            className="inline-flex items-center gap-2 rounded-full border border-maroon/25 bg-parchment px-3.5 py-2 text-sm font-semibold text-maroon transition-colors hover:border-maroon hover:bg-maroon hover:text-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-maroon"
            aria-label={`Open takeaway cart (${totalCount} items)`}
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Takeaway</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-maroon px-1.5 text-xs font-bold text-ivory tabular-nums">
              {totalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-espresso/15 text-espresso lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Nav */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-espresso/10 bg-parchment px-4 py-4 lg:hidden"
        >
          <ul className="flex flex-col gap-2">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`block rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-maroon text-ivory"
                        : "text-espresso hover:bg-ivory"
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                href="/manager"
                onClick={() => setMobileOpen(false)}
                className="block rounded-lg px-3 py-2 text-xs font-medium text-cocoa hover:bg-ivory"
              >
                Manager Rate &amp; Stock View
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
