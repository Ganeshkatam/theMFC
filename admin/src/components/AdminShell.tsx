"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  LogOut,
  MapPin,
  Search,
  Settings,
  Shield,
  User,
  X,
} from "lucide-react";
import { useAdmin } from "./AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { formatDisplayName, getInitials } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";

interface NavItem {
  href: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home" },
  { href: "/orders", label: "Orders" },
  { href: "/kitchen", label: "Kitchen" },
  { href: "/pickup", label: "Pickup" },
  { href: "/deliveries", label: "Deliveries" },
  { href: "/tables", label: "Tables" },
  { href: "/branch-pricing", label: "Pricing" },
  { href: "/catalog", label: "Products" },
  { href: "/branches", label: "Branches" },
  { href: "/staff", label: "Staff" },
  { href: "/audit", label: "Audit" },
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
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

  const access = resolveAdminAccess(user);
  const visibleNav = NAV_ITEMS.filter((item) => access.allowedRoutes.has(item.href));
  const permittedBranches =
    access.allowedBranchIds === null
      ? branches
      : branches.filter((b) => access.allowedBranchIds!.includes(b.id));
  const roleBadgeLabel =
    access.isOwner
      ? "owner"
      : [...access.activeRoles].join(", ") || user.role;

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const displayName = formatDisplayName(user.name);
  const initials = getInitials(user.name);

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:px-10">
          {/* Left: Brand Identity */}
          <Link href="/" className="flex items-center gap-2.5 justify-self-start focus:outline-none">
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
            className="order-3 flex w-full items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar lg:order-2 lg:w-auto lg:justify-self-center lg:pb-0"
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

          {/* Right: Search, Branch Selector, Profile Avatar Menu */}
          <div className="order-2 flex items-center gap-2 lg:order-3 lg:justify-self-end">
            {searchOpen ? (
              <div className="flex items-center rounded-full border border-border bg-subtle px-3 py-1">
                <Search className="mr-1.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search orders or products…"
                  aria-label="Search admin"
                  className="w-32 bg-transparent text-xs text-ink outline-none sm:w-44"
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

            {access.allowedBranchIds !== null && access.allowedBranchIds.length <= 1 ? (
              <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
                <span className="text-xs font-medium text-ink">
                  {permittedBranches[0]?.shortName ||
                    access.defaultBranchId ||
                    "No branch"}
                </span>
              </div>
            ) : (
              <CustomSelect
                ariaLabel="Filter by branch"
                value={
                  selectedBranchId ||
                  (access.allowedBranchIds === null ? "all" : access.defaultBranchId || "")
                }
                onChange={(val) => setSelectedBranchId(val === "all" ? null : val)}
                icon={<MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />}
                options={[
                  ...(access.allowedBranchIds === null
                    ? [{ value: "all", label: "All branches" }]
                    : []),
                  ...permittedBranches.map((b) => ({ value: b.id, label: b.shortName })),
                ]}
              />
            )}

            {/* Profile Avatar Menu */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Open profile menu"
                className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-2.5 transition hover:bg-subtle"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
                  {initials}
                </span>
                <span className="hidden text-xs font-semibold text-ink sm:inline">
                  {displayName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-card p-1.5 shadow-[0_10px_30px_rgba(32,28,29,0.1)]"
                >
                  <div className="border-b border-border px-3 py-2">
                    <p className="truncate text-xs font-bold text-ink">{displayName}</p>
                    <p className="truncate text-[11px] text-muted">{user.email}</p>
                    <span className="mt-1 inline-block rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                      {roleBadgeLabel}
                    </span>
                  </div>

                  <div className="py-1">
                    <Link
                      href="/profile"
                      role="menuitem"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
                    >
                      <User className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      My Profile
                    </Link>
                    <Link
                      href="/settings?tab=account"
                      role="menuitem"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
                    >
                      <Settings className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      Account Settings
                    </Link>
                    <Link
                      href="/settings?tab=security"
                      role="menuitem"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
                    >
                      <Shield className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      Security
                    </Link>
                  </div>

                  <div className="border-t border-border pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void logout()}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-error hover:bg-[#FCECED]"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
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
