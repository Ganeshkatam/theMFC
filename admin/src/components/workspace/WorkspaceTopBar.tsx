"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminNavBarMotion } from "@/components/motion/AdminMotion";

export interface WorkspaceNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  /** Exact path match instead of prefix match (useful for `/kitchen`). */
  exact?: boolean;
}

interface WorkspaceTopBarProps {
  homeHref: string;
  title: string;
  subtitle: string;
  navAriaLabel: string;
  navItems: WorkspaceNavItem[];
  rightContent?: React.ReactNode;
  spreadNav?: boolean;
  /** Place compact nav pills directly inside the main header row on desktop (`>= lg`). */
  inlineNav?: boolean;
}

/**
 * Shared top bar and pill-tab navigation used identically across the
 * Owner, Branch Manager, Kitchen, and Operations workspaces.
 */
export function WorkspaceTopBar({
  homeHref,
  title,
  subtitle,
  navAriaLabel,
  navItems,
  rightContent,
  spreadNav = false,
  inlineNav = false,
}: WorkspaceTopBarProps) {
  const pathname = usePathname();

  const navPills = (
    <AdminNavBarMotion>
      <div
        className={`flex items-center gap-0.5 overflow-x-auto rounded-full border border-border bg-white p-1 shadow-[0_2px_10px_rgba(28,31,38,0.03)] no-scrollbar ${
          spreadNav ? "lg:justify-between" : "w-fit max-w-full"
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              data-gsap-nav=""
              className={`inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-semibold transition 2xl:gap-1.5 2xl:px-3 2xl:text-xs ${
                active
                  ? "bg-brand text-white shadow-xs"
                  : "text-ink/80 hover:bg-subtle hover:text-ink"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              {item.label}
            </Link>
          );
        })}
      </div>
    </AdminNavBarMotion>
  );

  return (
    <div className="sticky top-0 z-30 bg-page/95 backdrop-blur-md">
      <header className="border-b border-border/80 bg-white/95 shadow-[0_2px_14px_rgba(28,31,38,0.04)]">
        <div className="mx-auto flex h-16 w-full max-w-[1920px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-7">
          <Link
            href={homeHref}
            className="flex min-w-0 shrink-0 items-center gap-3 rounded-xl py-1 pr-2 transition hover:opacity-90"
          >
            <img
              src="/images/mfc-admin-logo.webp"
              alt={`MFC ${title}`}
              width={44}
              height={40}
              className="h-10 w-auto shrink-0 object-contain"
            />
            <div className="hidden min-w-0 border-l border-border pl-3 sm:block">
              <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink">
                {title}
              </p>
              <p className="truncate text-[11px] text-muted">{subtitle}</p>
            </div>
          </Link>

          {inlineNav && (
            <nav
              aria-label={navAriaLabel}
              className="hidden min-w-0 flex-1 justify-center lg:flex"
            >
              {navPills}
            </nav>
          )}

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {rightContent}
          </div>
        </div>
      </header>

      <nav
        aria-label={navAriaLabel}
        className={`mx-auto w-full max-w-[1920px] px-4 py-2.5 sm:px-6 lg:px-7 ${
          inlineNav ? "lg:hidden" : ""
        }`}
      >
        {navPills}
      </nav>
    </div>
  );
}
