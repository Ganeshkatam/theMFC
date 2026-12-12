"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, MapPin, Search, X } from "lucide-react";
import { useAdmin } from "./AdminProvider";

interface NavItem {
  href: string;
  label: string;
  ownerOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Overview" },
  { href: "/orders", label: "Orders" },
  { href: "/catalog", label: "Products" },
  { href: "/branches", label: "Branches" },
  { href: "/staff", label: "Staff", ownerOnly: true },
  { href: "/audit", label: "Audit", ownerOnly: true },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    user,
    branches,
    selectedBranchId,
    setSelectedBranchId,
    searchQuery,
    setSearchQuery,
    statusMsg,
    setStatusMsg,
    logout,
  } = useAdmin();

  const [searchOpen, setSearchOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.ownerOnly || user.role === "owner"
  );

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
          {/* Left: Brand Identity */}
          <Link href="/" className="flex items-center gap-2.5 focus:outline-none">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-xs font-bold tracking-wide text-white">
              MFC
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-bold leading-tight text-ink">
                MFC
              </span>
              <span className="text-[11px] font-medium text-muted">
                Food Court · Bakery · Sweets
              </span>
            </div>
          </Link>

          {/* Center: Route-aware horizontal pill navigation */}
          <nav
            aria-label="Primary admin navigation"
            className="order-3 flex w-full items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar lg:order-2 lg:w-auto lg:pb-0"
          >
            {visibleNav.map((item) => {
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-[13px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                    active
                      ? "bg-brand text-white shadow-xs"
                      : "bg-subtle text-ink hover:bg-brand-soft hover:text-brand"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Search, Branch Selector, Account */}
          <div className="order-2 flex items-center gap-2 lg:order-3">
            {searchOpen ? (
              <div className="flex items-center rounded-full border border-border bg-subtle px-3 py-1">
                <Search className="mr-1.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search orders or products…"
                  aria-label="Search admin"
                  className="w-36 bg-transparent text-xs text-ink outline-none sm:w-44"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchOpen(false);
                  }}
                  aria-label="Close search"
                  className="ml-1 text-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Open search"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-muted transition hover:bg-subtle hover:text-ink"
              >
                <Search className="h-4 w-4" />
              </button>
            )}

            <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
              {user.role === "manager" && user.branchId ? (
                <span className="text-xs font-medium text-ink">
                  {branches.find((b) => b.id === user.branchId)?.shortName ||
                    user.branchId}
                </span>
              ) : (
                <select
                  aria-label="Filter by branch"
                  value={selectedBranchId || "all"}
                  onChange={(e) =>
                    setSelectedBranchId(
                      e.target.value === "all" ? null : e.target.value
                    )
                  }
                  className="bg-transparent text-xs font-medium text-ink outline-none"
                >
                  <option value="all">All branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.shortName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="hidden items-center gap-2 rounded-full border border-border bg-subtle/70 px-3 py-1 sm:flex">
              <span className="text-xs font-semibold text-ink">{user.name}</span>
              <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                {user.role}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sign out"
              title="Sign out"
              className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-ink transition hover:bg-subtle"
            >
              <LogOut className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        {statusMsg && (
          <div className="mb-5 flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-2.5 text-xs font-medium text-ink shadow-xs">
            <span>{statusMsg}</span>
            <button
              type="button"
              onClick={() => setStatusMsg("")}
              aria-label="Dismiss message"
              className="text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
