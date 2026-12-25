"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Home,
  Images,
  MapPin,
  Package,
  Phone,
  Search,
  Sparkles,
  TicketPercent,
  User,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type { Branch, MenuCategory } from "@/lib/types";
import type { CustomerProfile } from "@/components/CustomerAuthContext";

interface MobileNavDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  categories: MenuCategory[];
  flagship?: Branch;
  customer: CustomerProfile | null;
  isLinkActive: (href: string) => boolean;
  onNavClick: (e: React.MouseEvent<HTMLAnchorElement>, href: string) => void;
}

const DRAWER_LINKS = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/menu", label: "Menu", Icon: UtensilsCrossed },
  { href: "/offers", label: "Offers", Icon: TicketPercent },
  { href: "/orders", label: "Your Orders", Icon: Package },
  { href: "/gallery", label: "Gallery", Icon: Images },
  { href: "/reservations", label: "Reservations", Icon: CalendarDays },
  { href: "/#our-story", label: "Our Story", Icon: Sparkles },
  { href: "/branches", label: "Locations", Icon: MapPin },
  { href: "/#contact", label: "Contact", Icon: Phone },
] as const;

export function MobileNavDrawer({
  open,
  onOpenChange,
  triggerRef,
  categories,
  flagship,
  customer,
  isLinkActive,
  onNavClick,
}: MobileNavDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const [menuExpanded, setMenuExpanded] = useState(false);

  const phone = flagship?.primaryPhone || "+91 80834 44888";
  const telHref = `tel:${phone.replace(/\s+/g, "")}`;

  const slideClose = useCallback(() => {
    const scroller = scrollerRef.current;
    const dialog = dialogRef.current;
    if (!dialog?.open) return;
    if (!scroller) {
      dialog.close();
      onOpenChange(false);
      return;
    }
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" });
  }, [onOpenChange]);

  // Open / close synchronization with native `<dialog>` top layer
  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;

    let cancelled = false;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        const openNow = async () => {
          if (!CSS.supports("scroll-initial-target", "nearest")) {
            scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" });
            await new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r))
            );
          }
          if (!cancelled && dialog.open) {
            scroller.scrollTo({ left: 0, behavior: "auto" });
          }
        };
        void openNow();
      }
    } else if (dialog.open) {
      slideClose();
    }

    return () => {
      cancelled = true;
    };
  }, [open, slideClose]);

  // IntersectionObserver as single source of truth for settled open/closed state
  useEffect(() => {
    const dialog = dialogRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !sheet) return;

    const visibleThreshold = 1 / Math.max(1, window.innerWidth);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < visibleThreshold && dialog.open) {
          dialog.close();
          onOpenChange(false);
          setMenuExpanded(false);
        }
      },
      { root: dialog, threshold: [visibleThreshold, 1] }
    );
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [onOpenChange]);

  // Backdrop opacity JS fallback when scroll-driven animations are unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;
    if (CSS.supports("animation-timeline", "scroll()")) return;

    const onScroll = () => {
      const width = sheet.offsetWidth || 1;
      const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / width));
      dialog.style.setProperty("--drawer-backdrop", String(ratio));
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  // Cancel (Escape) slides drawer out smoothly instead of snapping shut
  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (e.cancelable) {
      e.preventDefault();
      slideClose();
    }
  };

  // Return focus to hamburger trigger on close
  const handleClose = () => {
    onOpenChange(false);
    setMenuExpanded(false);
    triggerRef.current?.focus();
  };

  // Tap dimmed backdrop outside sheet to dismiss with slide animation
  const handleDialogClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
      slideClose();
    }
  };

  const handleLinkPress = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    onNavClick(e, href);
    slideClose();
  };

  return (
    <dialog
      ref={dialogRef}
      id="mfc-mobile-drawer"
      aria-label="Mobile navigation drawer"
      onCancel={handleCancel}
      onClose={handleClose}
      onClick={handleDialogClick}
      className="mfc-drawer lg:hidden"
    >
      <div ref={scrollerRef} className="mfc-drawer-scroller">
        <nav
          ref={sheetRef}
          aria-label="Mobile navigation"
          className="mfc-drawer-sheet bg-[#FFFDF9] text-charcoal shadow-[12px_0_40px_rgba(24,24,27,0.28)]"
        >
          {/* Drawer Header */}
          <div className="border-b border-[#EFE3D7] bg-[linear-gradient(135deg,#FFF6EC_0%,#FFFDF9_100%)] px-4 pb-4 pt-4">
            <div className="flex items-center justify-between gap-3">
              <Link
                href="/"
                onClick={(e) => handleLinkPress(e, "/")}
                className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-saffron font-serif text-sm font-bold text-white shadow-sm">
                  MFC
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="text-sm font-extrabold text-charcoal">
                    Manikanta Food Court
                  </span>
                  <span className="text-[11px] font-semibold text-saffron">
                    Restaurant
                  </span>
                </span>
              </Link>

              <button
                type="button"
                onClick={slideClose}
                aria-label="Close menu"
                autoFocus
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E6D5C5] bg-white text-charcoal transition hover:border-saffron hover:text-saffron focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <X className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            </div>

            {/* Account shortcut strip */}
            <Link
              href={customer ? "/account" : "/login"}
              onClick={slideClose}
              className="mt-4 flex items-center justify-between rounded-2xl border border-[#EFE0D1] bg-white px-3.5 py-2.5 shadow-[0_2px_10px_rgba(24,24,27,0.04)] transition hover:border-saffron/50"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFF2E4] text-saffron">
                  <User className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-charcoal">
                    {customer ? customer.name : "Sign in or Register"}
                  </p>
                  <p className="text-[11px] text-grey">
                    {customer ? "Orders, addresses & profile" : "Track orders & reserve tables"}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-saffron" aria-hidden="true" />
            </Link>

            {/* Quick menu search */}
            <form
              action="/search"
              method="GET"
              onSubmit={slideClose}
              className="mt-3 flex items-center gap-2 rounded-xl border border-[#E6D5C5] bg-white px-3 shadow-[0_1px_6px_rgba(24,24,27,0.04)] focus-within:border-saffron"
            >
              <Search className="h-4 w-4 shrink-0 text-saffron" aria-hidden="true" />
              <input
                type="search"
                name="q"
                placeholder="Search biryani, curries, kababs..."
                aria-label="Search menu"
                className="h-10 w-full bg-transparent text-xs font-medium text-charcoal placeholder:text-grey/80 outline-none"
              />
            </form>
          </div>

          {/* Primary Navigation Links */}
          <div className="px-3.5 py-4">
            <ul className="space-y-1">
              {DRAWER_LINKS.map(({ href, label, Icon }) => {
                const active = isLinkActive(href);

                if (href === "/menu") {
                  return (
                    <li key={label}>
                      <button
                        type="button"
                        onClick={() => setMenuExpanded((v) => !v)}
                        aria-expanded={menuExpanded}
                        className={`flex min-h-[46px] w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                          active
                            ? "bg-saffron text-white shadow-xs"
                            : "text-charcoal hover:bg-[#F8EFE6]"
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon
                            className={`h-4 w-4 ${active ? "text-white" : "text-saffron"}`}
                            aria-hidden="true"
                          />
                          {label}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 transition-transform duration-200 ${
                            menuExpanded ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {menuExpanded && (
                        <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-2xl border border-[#EFE3D7] bg-[#FFF8F1] p-2.5">
                          {categories.map((cat) => (
                            <Link
                              key={cat.id}
                              href={`/menu/${encodeURIComponent(cat.id)}`}
                              onClick={slideClose}
                              className="flex min-h-[38px] items-center rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-charcoal shadow-[0_1px_4px_rgba(24,24,27,0.04)] transition hover:text-saffron"
                            >
                              {cat.label}
                            </Link>
                          ))}
                          <Link
                            href="/menu"
                            onClick={slideClose}
                            className="col-span-2 mt-1 flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-saffron/12 px-3 py-2 text-xs font-bold text-saffron hover:bg-saffron hover:text-white"
                          >
                            Explore Full Menu
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      )}
                    </li>
                  );
                }

                return (
                  <li key={label}>
                    <Link
                      href={href}
                      onClick={(e) => handleLinkPress(e, href)}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                        active
                          ? "bg-saffron text-white shadow-xs"
                          : "text-charcoal hover:bg-[#F8EFE6]"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${active ? "text-white" : "text-saffron"}`}
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Drawer Action Footer */}
          <div className="border-t border-[#EFE3D7] bg-[#FFF9F3] p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={telHref}
                onClick={slideClose}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E6D5C5] bg-white px-3 text-xs font-bold text-charcoal transition hover:border-saffron hover:text-saffron"
              >
                <Phone className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
                Call Us
              </a>
              <Link
                href="/branches"
                onClick={slideClose}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E6D5C5] bg-white px-3 text-xs font-bold text-charcoal transition hover:border-saffron hover:text-saffron"
              >
                <MapPin className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
                Directions
              </Link>
            </div>
            <Link
              href="/menu"
              onClick={slideClose}
              className="mt-2.5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron text-sm font-bold text-white shadow-sm transition hover:bg-saffron-deep"
            >
              <span>Order Now</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </nav>
      </div>
    </dialog>
  );
}
