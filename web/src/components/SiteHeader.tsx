"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useCart } from "./CartContext";
import { usePatchedMenuItems } from "./CataloguePatchContext";
import { useCustomerAuth } from "./CustomerAuthContext";
import { MenuMegaDropdown } from "./MenuMegaDropdown";
import { MobileNavDrawer } from "./MobileNavDrawer";
import {
  filterV1RestaurantCategories,
} from "@/lib/v1Scope";
import type { Branch, BrandInfo, MenuCategory, MenuItem } from "@/lib/types";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/menu", label: "Menu" },
  { href: "/offers", label: "Offers" },
  { href: "/orders", label: "Orders" },
  { href: "/reservations", label: "Reservations" },
  { href: "/#our-story", label: "Our Story" },
  { href: "/branches", label: "Locations" },
  { href: "/#contact", label: "Contact" },
];

export function SiteHeader({
  brand: _brand,
  branches = [],
  categories = [],
  menuItems: rawMenuItems = [],
}: {
  brand: BrandInfo;
  branches: Branch[];
  categories?: MenuCategory[];
  menuItems?: MenuItem[];
}) {
  const menuItems = usePatchedMenuItems(rawMenuItems);
  const pathname = usePathname();
  const { uniqueProductCount, openCart } = useCart();
  const { customer } = useCustomerAuth();

  const isHome = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);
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

  const isElevated = !isHome || scrolled || mobileOpen;

  const safeCategories = filterV1RestaurantCategories(categories);

  const isLinkActive = (href: string) => {
    if (href === "/") return pathname === "/" && !activeHash;
    if (href.startsWith("/#")) {
      return pathname === "/" && activeHash === href.slice(1);
    }
    if (href === "/menu") {
      return (
        pathname.startsWith("/menu") ||
        pathname === "/food-court" ||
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
        isElevated
          ? "border-b border-[#EFE3D7] bg-white/95 shadow-[0_2px_16px_rgba(45,22,11,0.06)] backdrop-blur-md"
          : "border-b border-transparent bg-transparent shadow-none"
      }`}
    >
      <div className="mx-auto flex h-[78px] w-full items-center justify-between gap-2 px-5 sm:px-8 lg:px-4 xl:gap-4 xl:px-14">
        {/* Left: Brand Identity (Orange chef-hat MFC lockup + vertical divider + Restaurant text) */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9480F]"
        >
          <div className="flex flex-col items-center leading-none">
            <svg
              viewBox="0 0 64 20"
              fill="none"
              aria-hidden="true"
              className={`mb-[-2px] h-4 w-11 transition-colors duration-300 ${
                isElevated ? "text-[#D9480F]" : "text-[#FF8A4C]"
              }`}
            >
              <path
                d="M21 17C17 17 14 14.5 14 11C14 8.2 16.1 6 18.8 5.7C20.2 2.9 23.1 1 26.5 1C28.7 1 30.7 1.8 32 3.1C33.3 1.8 35.3 1 37.5 1C40.9 1 43.8 2.9 45.2 5.7C47.9 6 50 8.2 50 11C50 14.5 47 17 43 17H21Z"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className={`font-serif text-[26px] font-bold leading-none tracking-tight transition-colors duration-300 ${
                isElevated ? "text-[#D9480F]" : "text-[#FF8A4C]"
              }`}
            >
              MFC
            </span>
            <svg
              viewBox="0 0 64 8"
              fill="none"
              aria-hidden="true"
              className={`mt-0.5 h-1.5 w-12 transition-colors duration-300 ${
                isElevated ? "text-[#D9480F]" : "text-[#FF8A4C]"
              }`}
            >
              <path
                d="M3 6C19 1.5 45 1.5 61 6"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <span
            className={`hidden h-9 w-px transition-colors duration-300 sm:block ${
              isElevated ? "bg-[#DFD3C8]" : "bg-white/30"
            }`}
            aria-hidden="true"
          />

          <div className="hidden flex-col leading-tight sm:flex">
            <span
              className={`text-[14px] font-bold tracking-tight transition-colors duration-300 ${
                isElevated ? "text-[#2D160B]" : "text-white"
              }`}
            >
              Manikanta
            </span>
            <span
              className={`text-[14px] font-bold tracking-tight transition-colors duration-300 ${
                isElevated ? "text-[#2D160B]" : "text-white"
              }`}
            >
              Food Court
            </span>
            <span
              className={`text-[11px] font-semibold transition-colors duration-300 ${
                isElevated ? "text-[#D9480F]" : "text-[#F5B06C]"
              }`}
            >
              Restaurant
            </span>
          </div>
        </Link>

        {/* Center: Primary Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-2.5 lg:flex xl:gap-6"
        >
          {NAV_LINKS.map((item) => {
            const active = isLinkActive(item.href);

            if (item.href === "/menu") {
              return (
                <div
                  key={item.label}
                  onMouseEnter={openMenuDropdown}
                  className={`inline-flex items-center rounded-full px-2 py-1.5 transition-colors duration-200 motion-reduce:transition-none xl:px-3 ${
                    menuOpen
                      ? "bg-[#D9480F] text-white"
                      : active
                        ? isElevated
                          ? "text-[#D9480F]"
                          : "text-[#FF8A4C]"
                        : isElevated
                          ? "text-[#2D160B] hover:text-[#D9480F]"
                          : "text-white/90 hover:text-white"
                  }`}
                >
                  <Link
                    href="/menu"
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className="whitespace-nowrap text-[12.5px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9480F] xl:text-[14px]"
                  >
                    Menu
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-haspopup="true"
                    aria-label="Toggle menu categories"
                    className="ml-1 inline-flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F]"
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
                className={`relative whitespace-nowrap py-1 text-[12.5px] font-semibold transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9480F] xl:text-[14px] ${
                  active
                    ? isElevated
                      ? "text-[#D9480F] after:absolute after:inset-x-0 after:-bottom-1 after:h-[2px] after:rounded-full after:bg-[#D9480F]"
                      : "text-[#FF8A4C] after:absolute after:inset-x-0 after:-bottom-1 after:h-[2px] after:rounded-full after:bg-[#FF8A4C]"
                    : isElevated
                      ? "text-[#2D160B] hover:text-[#D9480F]"
                      : "text-white/90 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Search, Account, Cart Indicator, Order Now & Mobile Toggle */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5 lg:gap-1.5 xl:gap-3">
          {/* Search Menu Link */}
          <Link
            href="/search"
            aria-label="Search menu"
            title="Search menu"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] ${
              isElevated
                ? "text-[#2D160B] hover:bg-[#FDF2E9] hover:text-[#D9480F]"
                : "text-white hover:bg-white/15"
            }`}
          >
            <Search className="h-[19px] w-[19px]" aria-hidden="true" />
          </Link>

          {/* Customer Account Link / Sign In Button */}
          {customer ? (
            <Link
              href="/account"
              aria-label="My account"
              title={customer.name}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] ${
                isElevated
                  ? "text-[#2D160B] hover:bg-[#FDF2E9] hover:text-[#D9480F]"
                  : "text-white hover:bg-white/15"
              }`}
            >
              <User className="h-5 w-5" aria-hidden="true" />
            </Link>
          ) : (
            <Link
              href="/login"
              aria-label="Sign in"
              title="Sign in"
              className={`inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] sm:h-10 sm:w-auto sm:border sm:px-3.5 sm:text-[13px] sm:font-bold lg:h-9 lg:px-2.5 lg:text-[12.5px] xl:h-10 xl:px-4 xl:text-[13px] ${
                isElevated
                  ? "text-[#2D160B] hover:bg-[#FDF2E9] hover:text-[#D9480F] sm:border-[#E6D5C5] sm:bg-white"
                  : "text-white hover:bg-white/15 sm:border-white/40 sm:bg-white/10 sm:backdrop-blur-xs"
              }`}
            >
              <User className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="hidden whitespace-nowrap sm:inline">Sign In</span>
            </Link>
          )}

          {/* Shopping Bag Icon with Live Count Badge */}
          <button
            type="button"
            onClick={openCart}
            aria-label={`Open shopping bag (${uniqueProductCount} unique product${
              uniqueProductCount === 1 ? "" : "s"
            })`}
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] ${
              isElevated
                ? "text-[#2D160B] hover:bg-[#FDF2E9] hover:text-[#D9480F]"
                : "text-white hover:bg-white/15"
            }`}
          >
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#D9480F] px-1 text-[10px] font-bold leading-none text-white">
              {uniqueProductCount}
            </span>
          </button>

          {/* Order Now Primary CTA */}
          <Link
            href="/menu"
            className="hidden h-10 items-center whitespace-nowrap rounded-full bg-[#D9480F] px-5 text-[13.5px] font-bold text-white shadow-xs transition-colors hover:bg-[#BF3C08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] sm:inline-flex lg:h-9 lg:px-3.5 lg:text-[12.5px] xl:h-10 xl:px-5 xl:text-[13.5px]"
          >
            Order Now
          </Link>

          {/* Mobile Hamburger Toggle */}
          <button
            ref={hamburgerRef}
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors lg:hidden ${
              isElevated
                ? "border-[#E6D5C5] text-[#2D160B] hover:bg-[#FDF2E9]"
                : "border-white/35 text-white hover:bg-white/15"
            }`}
            aria-label={mobileOpen ? "Close menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="mfc-mobile-drawer"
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

      {/* Mobile Native Swipeable Navigation Side Drawer */}
      <MobileNavDrawer
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        triggerRef={hamburgerRef}
        categories={safeCategories}
        flagship={branches[0]}
        customer={customer}
        isLinkActive={isLinkActive}
        onNavClick={handleNavClick}
      />
    </header>
  );
}
