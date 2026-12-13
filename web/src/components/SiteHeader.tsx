"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, Search, ShoppingBag, X } from "lucide-react";
import { useCart } from "./CartContext";
import type { Branch, BrandInfo } from "@/lib/types";

const MENU_DROPDOWN_ITEMS = [
  { href: "/menu", label: "Full Menu" },
  { href: "/food-court", label: "Food Court" },
  { href: "/bakery", label: "Bakery & Cakes" },
  { href: "/sweets", label: "Sweets" },
  { href: "/namkeen", label: "Namkeen" },
  { href: "/catering", label: "Catering & Bulk" },
];

export function SiteHeader({
  brand: _brand,
  branches: _branches,
}: {
  brand: BrandInfo;
  branches: Branch[];
}) {
  const pathname = usePathname();
  const { knownSubtotal, totalCount, openCart } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, []);

  const isMenuRoute =
    pathname.startsWith("/menu") ||
    pathname === "/food-court" ||
    pathname === "/bakery" ||
    pathname === "/sweets" ||
    pathname === "/namkeen" ||
    pathname === "/catering";

  return (
    <header className="sticky top-0 z-40 border-b border-border-warm bg-white shadow-[0_2px_10px_rgba(24,24,27,0.03)]">
      <div className="mx-auto flex h-18 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        {/* Left: Chef Hat + MFC | Sri Manikanta */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron"
        >
          <div className="flex items-center gap-2">
            <svg
              viewBox="0 0 40 36"
              fill="none"
              className="h-8 w-9 shrink-0 text-saffron"
              aria-hidden="true"
            >
              <path
                d="M10.5 22.5C6.36 22.5 3 19.14 3 15C3 11.2 5.83 8.06 9.5 7.57C10.97 4.29 14.27 2 18.1 2C18.78 2 19.44 2.07 20.08 2.2C20.72 2.07 21.38 2 22.06 2C25.89 2 29.19 4.29 30.66 7.57C34.33 8.06 37.16 11.2 37.16 15C37.16 19.14 33.8 22.5 29.66 22.5H10.5Z"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                d="M11 25.5H29V29.5C29 31.16 27.66 32.5 26 32.5H14C12.34 32.5 11 31.16 11 29.5V25.5Z"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                d="M9 33.5C13 31.5 16.5 34.5 20 33.5C23.5 32.5 27 34.5 31 33.5"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-[26px] font-extrabold leading-none tracking-tight text-charcoal">
              MFC
            </span>
          </div>

          <span className="hidden h-7 w-px bg-border-warm sm:block" aria-hidden="true" />

          <div className="hidden flex-col sm:flex">
            <span className="text-xs font-bold leading-tight text-charcoal">
              Sri Manikanta
            </span>
            <span className="text-[11px] font-medium leading-tight text-grey">
              Sweets &amp; Bakery · Food Court
            </span>
          </div>
        </Link>

        {/* Center: Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-2 lg:flex"
        >
          <Link
            href="/"
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              pathname === "/"
                ? "bg-saffron text-white"
                : "text-charcoal hover:bg-surface"
            }`}
          >
            Home
          </Link>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                isMenuRoute
                  ? "bg-saffron text-white"
                  : "text-charcoal hover:bg-surface"
              }`}
            >
              Menu
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  menuOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute left-0 mt-2 w-48 rounded-2xl border border-border-warm bg-white p-1.5 shadow-lg"
              >
                {MENU_DROPDOWN_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    role="menuitem"
                    className={`block rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      pathname === item.href
                        ? "bg-saffron/10 text-saffron-deep"
                        : "text-charcoal hover:bg-surface"
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <Link
            href="/#our-story"
            className="rounded-full px-4 py-1.5 text-sm font-semibold text-charcoal transition hover:bg-surface"
          >
            About
          </Link>

          <Link
            href="/branches"
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              pathname.startsWith("/branches")
                ? "bg-saffron text-white"
                : "text-charcoal hover:bg-surface"
            }`}
          >
            Branches
          </Link>

          <Link
            href="/#branches"
            className="rounded-full px-4 py-1.5 text-sm font-semibold text-charcoal transition hover:bg-surface"
          >
            Contact
          </Link>
        </nav>

        {/* Right: Search & My Bag */}
        <div className="flex items-center gap-3">
          <span className="hidden h-6 w-px bg-border-warm lg:block" aria-hidden="true" />

          <form
            action="/search"
            method="GET"
            className="hidden md:block"
          >
            <div className="relative flex h-10 w-48 items-center rounded-full border border-border-warm bg-surface px-3.5 focus-within:border-saffron focus-within:bg-white lg:w-52">
              <Search className="mr-2 h-4 w-4 shrink-0 text-grey" aria-hidden="true" />
              <input
                type="search"
                name="q"
                placeholder="Search menu..."
                aria-label="Search menu"
                className="w-full bg-transparent text-xs font-medium text-charcoal placeholder:text-grey/80 focus:outline-none"
              />
            </div>
          </form>

          <button
            type="button"
            onClick={openCart}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-saffron px-4 text-sm font-bold text-white transition hover:bg-saffron-deep"
            aria-label={`Open My Bag (${totalCount} items, ₹${knownSubtotal})`}
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>My Bag · ₹{knownSubtotal}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-warm text-charcoal lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border-warm bg-white px-4 py-3 lg:hidden">
          <form action="/search" method="GET" className="mb-3 md:hidden">
            <div className="relative flex h-10 items-center rounded-full border border-border-warm bg-surface px-3.5">
              <Search className="mr-2 h-4 w-4 shrink-0 text-grey" aria-hidden="true" />
              <input
                type="search"
                name="q"
                placeholder="Search menu..."
                aria-label="Search menu"
                className="w-full bg-transparent text-sm text-charcoal focus:outline-none"
              />
            </div>
          </form>
          <ul className="flex flex-col gap-1">
            <li>
              <Link
                href="/"
                className={`block rounded-xl px-3 py-2 text-sm font-semibold ${
                  pathname === "/" ? "bg-saffron text-white" : "text-charcoal"
                }`}
              >
                Home
              </Link>
            </li>
            {MENU_DROPDOWN_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`block rounded-xl px-3 py-2 text-sm font-semibold ${
                    pathname === item.href
                      ? "bg-saffron text-white"
                      : "text-charcoal hover:bg-surface"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/#our-story"
                className="block rounded-xl px-3 py-2 text-sm font-semibold text-charcoal"
              >
                About
              </Link>
            </li>
            <li>
              <Link
                href="/branches"
                className={`block rounded-xl px-3 py-2 text-sm font-semibold ${
                  pathname.startsWith("/branches")
                    ? "bg-saffron text-white"
                    : "text-charcoal"
                }`}
              >
                Branches
              </Link>
            </li>
            <li>
              <Link
                href="/#branches"
                className="block rounded-xl px-3 py-2 text-sm font-semibold text-charcoal"
              >
                Contact
              </Link>
            </li>
          </ul>
        </div>
      )}
    </header>
  );
}
