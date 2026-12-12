"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Search, ShoppingBag, X } from "lucide-react";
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
    <header className="sticky top-0 z-40 border-b border-border-warm bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        {/* Brand */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-maroon"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-maroon text-sm font-bold tracking-tight text-white shadow-xs"
          >
            MFC
          </span>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-tight tracking-tight text-charcoal sm:text-base">
              {brand.shortName}
            </span>
            <span className="text-[11px] font-medium text-gold">
              Sweets · Bakery · Dining · Est. {brand.foundedYear}
            </span>
          </div>
        </Link>

        {/* Inline Search (Desktop) */}
        <form
          action="/search"
          method="GET"
          className="hidden max-w-xs flex-1 md:flex"
        >
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-grey" />
            <input
              type="search"
              name="q"
              placeholder="Search sweets, biryani, cakes…"
              aria-label="Search menu"
              className="h-10 w-full rounded-[10px] border border-border-warm bg-gray-50 pl-9 pr-3 text-sm text-charcoal placeholder:text-grey/70 focus:border-maroon focus:bg-white focus:outline-none"
            />
          </div>
        </form>

        {/* Nav Links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-5 lg:flex">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`text-sm font-medium transition-colors ${
                  active
                    ? "font-semibold text-maroon"
                    : "text-grey hover:text-charcoal"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Cart & Mobile Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openCart}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-maroon px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-maroon-deep"
            aria-label={`Open cart (${totalCount} items)`}
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1.5 text-xs font-bold text-white tabular-nums">
              {totalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-border-warm text-charcoal lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border-warm bg-white px-4 py-3 lg:hidden">
          <form action="/search" method="GET" className="mb-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-grey" />
              <input
                type="search"
                name="q"
                placeholder="Search sweets, biryani, cakes…"
                aria-label="Search menu"
                className="h-10 w-full rounded-[10px] border border-border-warm bg-gray-50 pl-9 pr-3 text-sm text-charcoal"
              />
            </div>
          </form>
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`block rounded-[8px] px-3 py-2 text-sm font-medium ${
                      active
                        ? "bg-maroon text-white"
                        : "text-charcoal hover:bg-gray-50"
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </header>
  );
}
