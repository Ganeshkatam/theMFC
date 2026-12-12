"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShoppingBag, X } from "lucide-react";
import { useCart } from "./CartContext";
import type { BrandInfo } from "@/lib/types";

const NAV_LINKS = [
  { href: "/menu", label: "Menu" },
  { href: "/bakery", label: "Sweets & Cakes" },
  { href: "/catering", label: "Catering" },
  { href: "/branches", label: "Branches" },
  { href: "/qr", label: "QR Menu" },
];

export function SiteHeader({ brand }: { brand: BrandInfo }) {
  const pathname = usePathname();
  const { totalCount, openCart } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-gold/25 bg-maroon text-cream shadow-xs">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-gold/60 bg-maroon-deep font-serif text-base font-bold tracking-wide text-gold"
          >
            MFC
          </span>
          <div className="flex flex-col">
            <span className="font-serif text-lg font-bold leading-tight tracking-tight text-cream">
              {brand.shortName}
            </span>
            <span className="text-[11px] font-medium text-gold/90">
              {brand.headerSubtitle}
            </span>
          </div>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-7 lg:flex">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative py-1 text-sm font-medium transition-colors duration-200 ${
                  active ? "text-gold font-semibold" : "text-cream/90 hover:text-gold"
                }`}
              >
                {link.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-gold" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openCart}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-gold/50 bg-maroon-deep px-4 py-2 text-sm font-semibold text-cream transition-colors duration-200 hover:border-gold hover:bg-gold hover:text-charcoal"
            aria-label={`Open takeaway cart (${totalCount} items)`}
          >
            <ShoppingBag className="h-4 w-4 text-gold" />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1.5 text-xs font-bold text-charcoal tabular-nums">
              {totalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-cream/25 text-cream lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-gold/20 bg-maroon-deep px-4 py-3 lg:hidden"
        >
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`block rounded-[8px] px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-gold text-charcoal font-semibold"
                        : "text-cream hover:bg-maroon"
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
                className="block rounded-[8px] px-3 py-2 text-xs font-medium text-cream/75 hover:bg-maroon"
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
