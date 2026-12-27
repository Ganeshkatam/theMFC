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
import { HeaderNotifications } from "./HeaderNotifications";
import { MenuMegaDropdown } from "./MenuMegaDropdown";
import { MobileNavDrawer } from "./MobileNavDrawer";
import {
  filterV1RestaurantCategories,
} from "@/lib/v1Scope";
import { getFirstName } from "@/lib/accountCore";
import type { Branch, BrandInfo, MenuCategory, MenuItem } from "@/lib/types";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/menu", label: "Menu" },
  { href: "/offers", label: "Offers" },
  { href: "/orders", label: "Orders" },
  { href: "/reservations", label: "Reservations" },
  { href: "/branches", label: "Locations" },
  { href: "/contact", label: "Contact" },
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
      <div className="mx-auto flex h-[84px] w-full max-w-[1920px] items-center justify-between gap-2 px-3 sm:px-5 lg:px-6 xl:gap-4 xl:px-7">
        {/* Left: Brand Identity (Orange chef-hat MFC lockup + vertical divider + Restaurant text) */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-3.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C]"
        >
          <div className="flex flex-col items-center leading-none">
            <svg
              viewBox="0 0 64 22"
              fill="none"
              aria-hidden="true"
              className={`mb-0.5 h-[18px] w-11 transition-colors duration-300 ${
                isElevated ? "text-[#EA580C]" : "text-[#F97316]"
              }`}
            >
              <path
                d="M21 18.5C16.8 18.5 13.5 15.6 13.5 12C13.5 9 15.7 6.6 18.6 6.2C20.1 3.1 23.1 1.2 26.6 1.2C28.8 1.2 30.8 2 32 3.3C33.2 2 35.2 1.2 37.4 1.2C40.9 1.2 43.9 3.1 45.4 6.2C48.3 6.6 50.5 9 50.5 12C50.5 15.6 47.2 18.5 43 18.5H21Z"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className={`font-serif text-[27px] font-bold leading-none tracking-tight transition-colors duration-300 ${
                isElevated ? "text-[#EA580C]" : "text-[#F97316]"
              }`}
            >
              MFC
            </span>
          </div>

          <span
            className={`hidden h-10 w-px transition-colors duration-300 sm:block ${
              isElevated ? "bg-[#DFD3C8]" : "bg-white/35"
            }`}
            aria-hidden="true"
          />

          <div className="hidden flex-col leading-[1.15] sm:flex">
            <span
              className={`text-[15px] font-bold tracking-tight transition-colors duration-300 ${
                isElevated ? "text-[#2D160B]" : "text-white"
              }`}
            >
              Manikanta
            </span>
            <span
              className={`text-[15px] font-bold tracking-tight transition-colors duration-300 ${
                isElevated ? "text-[#2D160B]" : "text-white"
              }`}
            >
              Food Court
            </span>
            <span
              className={`mt-0.5 text-[10px] font-bold uppercase tracking-[0.2em] transition-colors duration-300 ${
                isElevated ? "text-[#EA580C]" : "text-[#F97316]"
              }`}
            >
              Restaurant
            </span>
          </div>
        </Link>

        {/* Center: Primary Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 lg:flex xl:gap-5"
        >
          {NAV_LINKS.map((item) => {
            const active = isLinkActive(item.href);

            if (item.href === "/menu") {
              const menuHighlighted = menuOpen || active;
              return (
                <div
                  key={item.label}
                  onMouseEnter={openMenuDropdown}
                  className={`inline-flex items-center rounded-full px-3 py-2 transition-colors duration-200 motion-reduce:transition-none xl:px-4 ${
                    menuHighlighted
                      ? "bg-[#EA580C] text-white shadow-[0_4px_14px_rgba(234,88,12,0.3)]"
                      : isElevated
                        ? "text-[#2D160B] hover:text-[#EA580C]"
                        : "text-white/95 hover:text-[#FF8A4C]"
                  }`}
                >
                  <Link
                    href="/menu"
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className="whitespace-nowrap text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C] xl:text-[14px]"
                  >
                    Menu
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-haspopup="true"
                    aria-label="Toggle menu categories"
                    className="ml-1.5 inline-flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C]"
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
                className={`whitespace-nowrap rounded-full px-2.5 py-2 text-[12.5px] font-semibold transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C] xl:px-4 xl:text-[14px] ${
                  active
                    ? "bg-[#EA580C] text-white shadow-[0_4px_14px_rgba(234,88,12,0.3)]"
                    : isElevated
                      ? "text-[#2D160B] hover:text-[#EA580C]"
                      : "text-white/95 hover:text-[#FF8A4C]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Divider + Outlined Search, Bag, Notifications, Sign In / Account & Mobile Toggle */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5 xl:gap-3">
          <span
            aria-hidden="true"
            className={`hidden h-7 w-px transition-colors duration-300 lg:block xl:mr-1 ${
              isElevated ? "bg-[#DFD3C8]" : "bg-white/35"
            }`}
          />

          {/* Search Menu Circle Button */}
          <Link
            href="/search"
            aria-label="Search menu"
            title="Search menu"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
              isElevated
                ? "border-[#DFD3C8] bg-white text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C]"
                : "border-white/55 text-white hover:border-white hover:bg-white/10"
            }`}
          >
            <Search className="h-[18px] w-[18px]" aria-hidden="true" />
          </Link>

          {/* Shopping Bag Circle Button with Count Badge */}
          <button
            type="button"
            onClick={openCart}
            aria-label={`Open shopping bag (${uniqueProductCount} unique product${
              uniqueProductCount === 1 ? "" : "s"
            })`}
            className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
              isElevated
                ? "border-[#DFD3C8] bg-white text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C]"
                : "border-white/55 text-white hover:border-white hover:bg-white/10"
            }`}
          >
            <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
            {uniqueProductCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-[20px] min-w-[20px] items-center justify-center rounded-full bg-[#F59E0B] px-1 text-[11px] font-bold leading-none text-white tabular-nums shadow-xs">
                {uniqueProductCount > 99 ? "99+" : uniqueProductCount}
              </span>
            )}
          </button>

          {/* Customer Notifications Bell (signed-in only) */}
          <HeaderNotifications isElevated={isElevated} />

          {/* Sign In Pill / Customer Account Button */}
          {customer ? (
            <Link
              href="/account"
              aria-label="My account"
              title={customer.name}
              className={`inline-flex h-10 w-10 items-center justify-center gap-2 rounded-full border text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] sm:w-auto sm:px-3.5 xl:px-5 xl:text-[14px] ${
                isElevated
                  ? "border-[#DFD3C8] bg-white text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C]"
                  : "border-white/55 text-white hover:border-white hover:bg-white/10"
              }`}
            >
              <User className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
              <span className="hidden max-w-[130px] truncate whitespace-nowrap sm:inline">
                {getFirstName(customer.name) || "Account"}
              </span>
            </Link>
          ) : (
            <Link
              href="/login"
              aria-label="Sign in"
              title="Sign in"
              className={`inline-flex h-10 w-10 items-center justify-center gap-2 rounded-full border text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] sm:w-auto sm:px-3.5 xl:px-5 xl:text-[14px] ${
                isElevated
                  ? "border-[#DFD3C8] bg-white text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C]"
                  : "border-white/55 text-white hover:border-white hover:bg-white/10"
              }`}
            >
              <User className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
              <span className="hidden whitespace-nowrap sm:inline">Sign In</span>
            </Link>
          )}

          {/* Mobile Hamburger Toggle */}
          <button
            ref={hamburgerRef}
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors lg:hidden ${
              isElevated
                ? "border-[#DFD3C8] bg-white text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C]"
                : "border-white/55 text-white hover:border-white hover:bg-white/10"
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
