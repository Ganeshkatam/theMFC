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
import { useCustomerAuth } from "./CustomerAuthContext";
import { HeaderNotifications } from "./HeaderNotifications";
import { MenuMegaDropdown, type MegaMenuItem } from "./MenuMegaDropdown";
import { MobileNavDrawer } from "./MobileNavDrawer";
import {
  filterV1RestaurantCategories,
} from "@/lib/v1Scope";
import { getFirstName } from "@/lib/accountCore";
import { getPublicApiBase } from "@/lib/env";
import { WEB_CACHE_TTLS } from "@/lib/cacheConfig";
import { getTtlCacheEntry, loadWithTtlCache } from "@/lib/ttlCache";
import type { Branch, BrandInfo, MenuCategory, MenuItem } from "@/lib/types";

const MEGA_MENU_CACHE_KEY = "mega_menu_items";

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
  menuItems = [],
}: {
  brand: BrandInfo;
  branches: Branch[];
  categories?: MenuCategory[];
  menuItems?: MegaMenuItem[];
}) {
  const pathname = usePathname();
  const { uniqueProductCount, openCart } = useCart();
  const { customer } = useCustomerAuth();

  const isHome = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lazyMenuItems, setLazyMenuItems] = useState<MegaMenuItem[]>(() => menuItems);
  const headerRef = useRef<HTMLElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const menuCloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (menuItems.length > 0) {
      setLazyMenuItems(menuItems);
      return;
    }
    const cached = getTtlCacheEntry<MegaMenuItem[]>(MEGA_MENU_CACHE_KEY);
    if (cached) setLazyMenuItems(cached.value);
  }, [menuItems]);

  const loadMegaMenuOnDemand = () => {
    if (menuItems.length > 0) return;
    void loadWithTtlCache<MegaMenuItem[]>({
      key: MEGA_MENU_CACHE_KEY,
      ttlMs: WEB_CACHE_TTLS.megaMenuTtlMs,
      fetcher: async () => {
        const res = await fetch(
          `${getPublicApiBase()}/menu?limit=60&sort=popular&availableOnly=true`,
          {
            cache: "no-store",
            signal: AbortSignal.timeout(WEB_CACHE_TTLS.apiRequestTimeoutMs),
          }
        );
        if (!res.ok) throw new Error("Failed to load menu preview");
        const data = (await res.json()) as { items?: MenuItem[] };
        const list = Array.isArray(data.items) ? data.items : [];
        return list.map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          available: item.available,
          featured: item.featured,
        }));
      },
    })
      .then((res) => setLazyMenuItems(res.value))
      .catch(() => {
        // Non-fatal: category links still render in the mega dropdown
      });
  };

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
    loadMegaMenuOnDemand();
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
        {/* Left: Brand Identity */}
        <Link
          href="/"
          className="flex shrink-0 items-center py-1 transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/mfc-logo.webp"
            alt="MFC — Manikanta Food Court"
            width={102}
            height={68}
            className="h-[54px] w-auto shrink-0 object-contain sm:h-[62px]"
          />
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
                      : "text-[#2D160B] hover:text-[#EA580C]"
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
                    : "text-[#2D160B] hover:text-[#EA580C]"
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
              isElevated ? "bg-[#DFD3C8]" : "bg-[#C9AE97]/70"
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
                : "border-[#D8C3B0] bg-white/80 text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C] lg:border-white/55 lg:bg-transparent lg:text-white lg:hover:border-white lg:hover:bg-white/15 lg:hover:text-white"
            }`}
          >
            <Search className="h-[18px] w-[18px]" aria-hidden="true" />
          </Link>

          {/* Shopping Bag Circle Button with Count Badge */}
          <button
            type="button"
            onClick={openCart}
            aria-label={`Open shopping bag (${uniqueProductCount} item${
              uniqueProductCount === 1 ? "" : "s"
            })`}
            className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
              isElevated
                ? "border-[#DFD3C8] bg-white text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C]"
                : "border-[#D8C3B0] bg-white/80 text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C] lg:border-white/55 lg:bg-transparent lg:text-white lg:hover:border-white lg:hover:bg-white/15 lg:hover:text-white"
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
                  : "border-[#D8C3B0] bg-white/80 text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C] lg:border-white/55 lg:bg-transparent lg:text-white lg:hover:border-white lg:hover:bg-white/15 lg:hover:text-white"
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
                  : "border-[#D8C3B0] bg-white/80 text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C] lg:border-white/55 lg:bg-transparent lg:text-white lg:hover:border-white lg:hover:bg-white/15 lg:hover:text-white"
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
                : "border-[#D8C3B0] bg-white/80 text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C]"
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
            menuItems={lazyMenuItems}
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
