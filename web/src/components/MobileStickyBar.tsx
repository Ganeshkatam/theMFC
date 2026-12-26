"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  Home,
  Phone,
  ShoppingBag,
  UtensilsCrossed,
} from "lucide-react";
import { useCart } from "./CartContext";

/**
 * Modern floating frosted pill dock for mobile & tablet navigation (`lg:hidden`).
 * Features a raised burnt-orange center Menu/Order action, live bag badge,
 * one-tap table reservations, Home, and direct Call shortcut.
 */
export function MobileStickyBar({ primaryPhone }: { primaryPhone: string }) {
  const pathname = usePathname() || "/";
  const { uniqueProductCount, totalQuantity, openCart } = useCart();
  const telHref = `tel:${primaryPhone.replace(/\s+/g, "")}`;

  // /account renders its own safe-area-aware bottom tab navigation on mobile/tablet.
  if (pathname === "/account" || pathname.startsWith("/account/")) {
    return null;
  }

  const isHome = pathname === "/";
  const isMenu =
    pathname.startsWith("/menu") ||
    pathname === "/search" ||
    pathname === "/food-court";
  const isReserve = pathname.startsWith("/reservations");

  return (
    <nav
      aria-label="Quick mobile navigation"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(10px,env(safe-area-inset-bottom))] lg:hidden"
    >
      <div className="pointer-events-auto mx-auto grid max-w-[420px] grid-cols-5 items-center rounded-[26px] border border-[#EAD9C8]/90 bg-white/95 px-1.5 py-1.5 shadow-[0_12px_34px_rgba(24,24,27,0.18),0_2px_8px_rgba(234,88,12,0.08)] backdrop-blur-xl">
        {/* 1. Home */}
        <Link
          href="/"
          aria-current={isHome ? "page" : undefined}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[10.5px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
            isHome
              ? "text-saffron"
              : "text-[#52525B] hover:bg-[#FFF5EC] hover:text-charcoal"
          }`}
        >
          <Home className="h-[19px] w-[19px]" strokeWidth={isHome ? 2.4 : 1.9} aria-hidden="true" />
          <span>Home</span>
          {isHome && (
            <span aria-hidden="true" className="h-1 w-1 rounded-full bg-saffron" />
          )}
        </Link>

        {/* 2. Reserve */}
        <Link
          href="/reservations"
          aria-current={isReserve ? "page" : undefined}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[10.5px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
            isReserve
              ? "text-saffron"
              : "text-[#52525B] hover:bg-[#FFF5EC] hover:text-charcoal"
          }`}
        >
          <CalendarDays className="h-[19px] w-[19px]" strokeWidth={isReserve ? 2.4 : 1.9} aria-hidden="true" />
          <span>Reserve</span>
          {isReserve && (
            <span aria-hidden="true" className="h-1 w-1 rounded-full bg-saffron" />
          )}
        </Link>

        {/* 3. Elevated Center Menu / Order Action */}
        <div className="flex flex-col items-center justify-center">
          <Link
            href="/menu"
            aria-current={isMenu ? "page" : undefined}
            aria-label="Browse menu and order"
            className="flex h-[54px] w-[54px] -translate-y-4 flex-col items-center justify-center rounded-full bg-[linear-gradient(145deg,#F97316_0%,#EA580C_60%,#C2410C_100%)] text-white shadow-[0_10px_22px_rgba(234,88,12,0.42)] ring-4 ring-[#FFFDF9] transition active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            <UtensilsCrossed className="h-[21px] w-[21px]" strokeWidth={2.2} aria-hidden="true" />
          </Link>
          <span
            className={`-mt-3 text-[10.5px] font-bold leading-none ${
              isMenu ? "text-saffron" : "text-charcoal"
            }`}
          >
            Menu
          </span>
        </div>

        {/* 4. Bag (opens Cart Drawer) */}
        <button
          type="button"
          onClick={openCart}
          aria-label={`Open bag (${uniqueProductCount} unique product${
            uniqueProductCount === 1 ? "" : "s"
          }, ${totalQuantity} total unit${totalQuantity === 1 ? "" : "s"})`}
          className="relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[10.5px] font-semibold text-[#52525B] transition hover:bg-[#FFF5EC] hover:text-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
        >
          <span className="relative">
            <ShoppingBag className="h-[19px] w-[19px]" strokeWidth={1.9} aria-hidden="true" />
            {uniqueProductCount > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-saffron px-1 text-[9.5px] font-bold leading-none text-white tabular-nums">
                {uniqueProductCount}
              </span>
            )}
          </span>
          <span>Bag</span>
        </button>

        {/* 5. Call */}
        <a
          href={telHref}
          aria-label={`Call MFC at ${primaryPhone}`}
          className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[10.5px] font-semibold text-[#52525B] transition hover:bg-[#FFF5EC] hover:text-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
        >
          <Phone className="h-[19px] w-[19px]" strokeWidth={1.9} aria-hidden="true" />
          <span>Call</span>
        </a>
      </div>
    </nav>
  );
}
