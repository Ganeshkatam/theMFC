"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, Menu, ShoppingBag, X } from "lucide-react";
import { useCart } from "./CartContext";
import { CustomSelect } from "@/components/ui/CustomSelect";
import type { Branch, BrandInfo } from "@/lib/types";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/#our-story", label: "Our Story" },
  { href: "/menu", label: "Menu" },
  { href: "/catering", label: "Catering & Events" },
  { href: "/branches", label: "Branches" },
  { href: "/#branches", label: "Contact" },
];

export function SiteHeader({
  brand,
  branches,
}: {
  brand: BrandInfo;
  branches: Branch[];
}) {
  const pathname = usePathname();
  const {
    totalCount,
    openCart,
    selectedBranchId,
    setSelectedBranchId,
    fulfillmentMode,
    setFulfillmentMode,
  } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border-warm bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        {/* Left: Brand Identity */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron"
        >
          <img
            src="/images/mfc-logo.png"
            alt="MFC logo"
            width={44}
            height={44}
            className="h-10 w-auto object-contain"
          />
          <div className="flex flex-col">
            <span className="text-sm font-extrabold leading-tight tracking-tight text-charcoal sm:text-base">
              {brand.shortName}
            </span>
            <span className="text-[11px] font-medium text-grey">
              Sri Manikanta Sweets &amp; Bakery
            </span>
          </div>
        </Link>

        {/* Center: Navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-5 xl:flex">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`text-sm font-semibold transition-colors ${
                  active
                    ? "text-saffron"
                    : "text-grey hover:text-charcoal"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Branch Selector, Delivery/Pickup Toggle, My Bag */}
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-1.5 sm:flex">
            <MapPin className="h-4 w-4 shrink-0 text-saffron" aria-hidden="true" />
            <CustomSelect
              ariaLabel="Select branch"
              value={selectedBranchId}
              onChange={setSelectedBranchId}
              className="w-40"
              options={branches.map((b) => ({
                value: b.id,
                label: b.shortName,
              }))}
            />
          </div>

          <div
            role="group"
            aria-label="Fulfillment mode"
            className="hidden items-center rounded-full border border-border-warm bg-surface p-0.5 md:inline-flex"
          >
            {(["delivery", "pickup"] as const).map((mode) => {
              const active = fulfillmentMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFulfillmentMode(mode)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    active
                      ? "bg-saffron text-white"
                      : "text-grey hover:text-charcoal"
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={openCart}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-saffron px-4 py-2 text-sm font-semibold text-white transition hover:bg-saffron-deep"
            aria-label={`Open My Bag (${totalCount} items)`}
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">My Bag</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-xs font-bold text-saffron tabular-nums">
              {totalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-warm text-charcoal xl:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border-warm bg-white px-4 py-3 xl:hidden">
          <div className="mb-3 flex flex-wrap items-center gap-2 sm:hidden">
            <CustomSelect
              ariaLabel="Select branch"
              value={selectedBranchId}
              onChange={setSelectedBranchId}
              className="flex-1"
              options={branches.map((b) => ({
                value: b.id,
                label: b.shortName,
              }))}
            />
            <div className="inline-flex rounded-full border border-border-warm bg-surface p-0.5">
              {(["delivery", "pickup"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFulfillmentMode(mode)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
                    fulfillmentMode === mode
                      ? "bg-saffron text-white"
                      : "text-grey"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`block rounded-xl px-3 py-2 text-sm font-semibold ${
                      active
                        ? "bg-saffron text-white"
                        : "text-charcoal hover:bg-surface"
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
