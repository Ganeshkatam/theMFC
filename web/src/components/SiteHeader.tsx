"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  MapPin,
  Menu,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useCart } from "./CartContext";
import { useCustomerAuth } from "./CustomerAuthContext";
import { useLocation } from "./LocationContext";
import { MenuMegaDropdown } from "./MenuMegaDropdown";
import type { Branch, BrandInfo, MenuCategory, MenuItem } from "@/lib/types";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/#our-story", label: "Our Story" },
  { href: "/menu", label: "Menu" },
  { href: "/catering", label: "Catering & Events" },
  { href: "/#contact", label: "Contact" },
];

export function SiteHeader({
  brand: _brand,
  branches: _branches,
  categories = [],
  menuItems = [],
}: {
  brand: BrandInfo;
  branches: Branch[];
  categories?: MenuCategory[];
  menuItems?: MenuItem[];
}) {
  const pathname = usePathname();
  const { totalCount, openCart } = useCart();
  const { customer } = useCustomerAuth();
  const { activeLocation, openPicker } = useLocation();

  const isHome = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileMenuExpanded, setMobileMenuExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuCloseTimerRef = useRef<number | null>(null);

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
    setMenuOpen(false);
    setMobileOpen(false);
    setMobileMenuExpanded(false);
    setActiveHash(window.location.hash || "");
  }, [pathname]);

  useEffect(() => {
    const onHashChange = () => {
      setActiveHash(window.location.hash || "");
      setMobileOpen(false);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setMobileOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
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

  const isSolid = !isHome || scrolled || mobileOpen;
  const locationLabel = activeLocation?.label || "Set location";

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

  const openMenuDropdown = () => {
    if (menuCloseTimerRef.current !== null) {
      window.clearTimeout(menuCloseTimerRef.current);
      menuCloseTimerRef.current = null;
    }
    setMenuOpen(true);
  };

  const scheduleCloseMenuDropdown = () => {
    if (menuCloseTimerRef.current !== null) {
      window.clearTimeout(menuCloseTimerRef.current);
    }
    menuCloseTimerRef.current = window.setTimeout(() => {
      setMenuOpen(false);
      menuCloseTimerRef.current = null;
    }, 160);
  };

  return (
    <header
      ref={headerRef}
      onMouseLeave={scheduleCloseMenuDropdown}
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

            if (item.href === "/menu") {
              return (
                <div
                  key={item.label}
                  onMouseEnter={openMenuDropdown}
                  className={`inline-flex items-center rounded-full px-3.5 py-1.5 transition-colors duration-200 motion-reduce:transition-none ${
                    menuOpen
                      ? "bg-saffron text-white"
                      : active
                        ? "text-saffron"
                        : isSolid
                          ? "text-charcoal hover:text-saffron"
                          : "text-white/90 hover:text-white"
                  }`}
                >
                  <Link
                    href="/menu"
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className="whitespace-nowrap text-[13.5px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron"
                  >
                    Menu
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-haspopup="true"
                    aria-label="Toggle menu categories"
                    className="ml-1 inline-flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                        menuOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              );
            }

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

        {/* Right: Customer Location Control, Cart Indicator, Order Now & Mobile Toggle */}
        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          {/* Customer Location / Address Control */}
          <button
            type="button"
            onClick={openPicker}
            aria-label={`Set delivery location (currently ${locationLabel})`}
            className={`hidden h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron md:inline-flex ${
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
            <span className="max-w-[130px] truncate">{locationLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
          </button>

          {/* Customer Account Link */}
          <Link
            href={customer ? "/account" : "/login"}
            aria-label={customer ? "My account" : "Sign in"}
            title={customer ? customer.name : "Sign in"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
              isSolid
                ? "text-charcoal hover:bg-[#EFE6DD]"
                : "text-white hover:bg-white/15"
            }`}
          >
            <User className="h-5 w-5" aria-hidden="true" />
          </Link>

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

      {/* Desktop Menu Mega-Dropdown */}
      {menuOpen && (
        <div
          className="hidden lg:block"
          onMouseEnter={openMenuDropdown}
          onMouseLeave={scheduleCloseMenuDropdown}
        >
          <MenuMegaDropdown
            categories={categories}
            menuItems={menuItems}
            onNavigate={() => setMenuOpen(false)}
          />
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E9DFD6] bg-[#FDF9F5] px-4 py-4 shadow-lg lg:hidden">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isLinkActive(item.href);

              if (item.href === "/menu") {
                return (
                  <li key={item.label}>
                    <button
                      type="button"
                      onClick={() => setMobileMenuExpanded((v) => !v)}
                      aria-expanded={mobileMenuExpanded}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                        active
                          ? "bg-saffron text-white"
                          : "text-charcoal hover:bg-[#EFE6DD]"
                      }`}
                    >
                      <span>Menu</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          mobileMenuExpanded ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {mobileMenuExpanded && (
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl border border-[#EFE3D7] bg-white p-2.5">
                        {categories.map((cat) => (
                          <Link
                            key={cat.id}
                            href={`/menu/${cat.id}`}
                            onClick={() => setMobileOpen(false)}
                            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#4B3A32] hover:bg-[#FDF7F0] hover:text-saffron"
                          >
                            {cat.label}
                          </Link>
                        ))}
                        <Link
                          href="/menu"
                          onClick={() => setMobileOpen(false)}
                          className="col-span-2 mt-1 rounded-lg bg-[#FDEEE2] px-2.5 py-2 text-center text-xs font-bold text-saffron"
                        >
                          Explore Full Menu →
                        </Link>
                      </div>
                    )}
                  </li>
                );
              }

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

          {/* Mobile Customer Location Button */}
          <div className="mt-4 border-t border-[#E9DFD6] pt-3">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openPicker();
              }}
              className="flex w-full items-center justify-between rounded-xl border border-[#DDD3CA] bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-charcoal hover:border-saffron"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-saffron" aria-hidden="true" />
                <span className="truncate">{locationLabel}</span>
              </span>
              <span className="text-[11px] font-bold text-saffron">Change</span>
            </button>
          </div>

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
