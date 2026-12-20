"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  MapPin,
  Menu,
  ShoppingBag,
  X,
} from "lucide-react";
import { useCart } from "./CartContext";
import type { Branch, BrandInfo } from "@/lib/types";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/#our-story", label: "Our Story" },
  { href: "/menu", label: "Menu" },
  { href: "/catering", label: "Catering & Events" },
  { href: "/branches", label: "Branches" },
  { href: "/#contact", label: "Contact" },
];

export function SiteHeader({
  brand: _brand,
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
  } = useCart();

  const isHome = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const branchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 50;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);

  useEffect(() => {
    setBranchOpen(false);
    setMobileOpen(false);
    setActiveHash(window.location.hash || "");
  }, [pathname]);

  useEffect(() => {
    const onHashChange = () => {
      setActiveHash(window.location.hash || "");
      setMobileOpen(false);
      setBranchOpen(false);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBranchOpen(false);
        setMobileOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(e.target as Node)) {
        setBranchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, []);

  const isSolid = !isHome || scrolled || mobileOpen;
  const selectedBranch =
    branches.find((b) => b.id === selectedBranchId) ?? branches[0];

  const isLinkActive = (href: string) => {
    if (href === "/") return pathname === "/" && !activeHash;
    if (href.startsWith("/#")) {
      return pathname === "/" && activeHash === href.slice(1);
    }
    if (href === "/menu") {
      return (
        pathname.startsWith("/menu") ||
        pathname === "/food-court" ||
        pathname === "/bakery" ||
        pathname === "/sweets" ||
        pathname === "/namkeen" ||
        pathname === "/search"
      );
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    setMobileOpen(false);
    setBranchOpen(false);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = prefersReduced ? "auto" : "smooth";

    if (href === "/" && isHome) {
      e.preventDefault();
      window.history.replaceState(null, "", "/");
      setActiveHash("");
      window.scrollTo({ top: 0, behavior });
      return;
    }

    if (href.startsWith("/#") && (isHome || href === "/#contact")) {
      const hash = href.slice(1);
      const target = document.getElementById(hash.slice(1));
      if (target) {
        e.preventDefault();
        window.history.replaceState(null, "", `${pathname}${hash}`);
        setActiveHash(hash);
        target.scrollIntoView({ behavior, block: "start" });
      }
    }
  };

  return (
    <header
      className={`${
        isHome ? "fixed inset-x-0 top-0" : "sticky top-0"
      } z-50 transition-[background-color,box-shadow,border-color] duration-300 motion-reduce:transition-none ${
        isSolid
          ? "border-b border-[#E9DFD6] bg-[#FDF9F5]/95 shadow-[0_2px_14px_rgba(36,21,20,0.06)] backdrop-blur-md"
          : "border-b-0 bg-transparent shadow-none"
      }`}
    >
      <div className="mx-auto flex h-[74px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        {/* Left: Brand Identity */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron"
        >
          <span
            className={`text-[26px] font-extrabold leading-none tracking-tight transition-colors duration-300 motion-reduce:transition-none ${
              isSolid ? "text-saffron" : "text-white"
            }`}
          >
            MFC
          </span>

          <span
            className={`hidden h-7 w-px transition-colors duration-300 motion-reduce:transition-none sm:block ${
              isSolid ? "bg-[#D8CEC5]" : "bg-white/35"
            }`}
            aria-hidden="true"
          />

          <div className="hidden flex-col sm:flex">
            <span
              className={`text-xs font-bold leading-tight transition-colors duration-300 motion-reduce:transition-none ${
                isSolid ? "text-charcoal" : "text-white"
              }`}
            >
              Sri Manikanta
            </span>
            <span
              className={`text-[11px] font-medium leading-tight transition-colors duration-300 motion-reduce:transition-none ${
                isSolid ? "text-grey" : "text-white/80"
              }`}
            >
              Sweets &amp; Bakery
            </span>
          </div>
        </Link>

        {/* Center: Primary Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-5 lg:flex xl:gap-7"
        >
          {NAV_LINKS.map((item) => {
            const active = isLinkActive(item.href);
            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                aria-current={active ? "page" : undefined}
                className={`relative whitespace-nowrap py-1 text-[13.5px] font-semibold transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron ${
                  active
                    ? "text-saffron after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:rounded-full after:bg-saffron"
                    : isSolid
                      ? "text-charcoal hover:text-saffron"
                      : "text-white/90 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Branch Selector, Cart Indicator, Order Now & Mobile Toggle */}
        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          {/* Branch Selector Dropdown */}
          <div className="relative hidden md:block" ref={branchRef}>
            <button
              type="button"
              onClick={() => setBranchOpen((o) => !o)}
              aria-expanded={branchOpen}
              aria-haspopup="menu"
              aria-label="Select branch"
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
                isSolid
                  ? "border-[#DDD3CA] bg-white text-charcoal hover:border-saffron"
                  : "border-white/30 bg-black/25 text-white hover:bg-black/40"
              }`}
            >
              <MapPin
                className={`h-3.5 w-3.5 shrink-0 ${
                  isSolid ? "text-saffron" : "text-white"
                }`}
                aria-hidden="true"
              />
              <span className="max-w-[120px] truncate">
                {selectedBranch ? selectedBranch.shortName : "Select Branch"}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                  branchOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {branchOpen && (
              <div
                role="menu"
                aria-label="Available branches"
                className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#E9DFD6] bg-white p-1.5 shadow-lg"
              >
                {branches.map((branch) => {
                  const isSelected = branch.id === selectedBranchId;
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSelectedBranchId(branch.id);
                        setBranchOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                        isSelected
                          ? "bg-saffron/10 text-saffron-deep"
                          : "text-charcoal hover:bg-[#FAF4EE]"
                      }`}
                    >
                      <span>{branch.shortName}</span>
                      {isSelected && (
                        <span className="h-1.5 w-1.5 rounded-full bg-saffron" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Shopping Bag Icon with Live Count Badge */}
          <button
            type="button"
            onClick={openCart}
            aria-label={`Open shopping bag (${totalCount} item${
              totalCount === 1 ? "" : "s"
            })`}
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
              isSolid
                ? "text-charcoal hover:bg-[#EFE6DD]"
                : "text-white hover:bg-white/15"
            }`}
          >
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-saffron px-1 text-[10px] font-bold leading-none text-white">
              {totalCount}
            </span>
          </button>

          {/* Order Now Primary CTA */}
          <Link
            href="/menu"
            className="hidden h-9 items-center rounded-lg bg-saffron px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:inline-flex"
          >
            Order Now
          </Link>

          {/* Mobile Hamburger Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors duration-200 motion-reduce:transition-none lg:hidden ${
              isSolid
                ? "border-[#DDD3CA] text-charcoal hover:bg-[#EFE6DD]"
                : "border-white/35 text-white hover:bg-white/15"
            }`}
            aria-label={mobileOpen ? "Close menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E9DFD6] bg-[#FDF9F5] px-4 py-4 shadow-lg lg:hidden">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isLinkActive(item.href);
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    onClick={(e) => handleNavClick(e, item.href)}
                    className={`block rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      active
                        ? "bg-saffron text-white"
                        : "text-charcoal hover:bg-[#EFE6DD]"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Mobile Branch Selector */}
          {branches.length > 0 && (
            <div className="mt-4 border-t border-[#E9DFD6] pt-3">
              <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-grey">
                Selected Branch
              </p>
              <div className="flex flex-wrap gap-1.5">
                {branches.map((branch) => {
                  const isSelected = branch.id === selectedBranchId;
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      onClick={() => setSelectedBranchId(branch.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                        isSelected
                          ? "border-saffron bg-saffron/10 text-saffron-deep"
                          : "border-[#DDD3CA] bg-white text-charcoal"
                      }`}
                    >
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      {branch.shortName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4">
            <Link
              href="/menu"
              onClick={() => setMobileOpen(false)}
              className="flex h-10 w-full items-center justify-center rounded-xl bg-saffron text-sm font-bold text-white transition hover:bg-saffron-deep"
            >
              Order Now
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
