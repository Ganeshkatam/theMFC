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

interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [{ href: "/", label: "Home" }],
  },
  {
    id: "operations",
    label: "Live Ops",
    items: [
      { href: "/orders", label: "Orders" },
      { href: "/kitchen", label: "Kitchen" },
      { href: "/pickup", label: "Pickup" },
      { href: "/deliveries", label: "Deliveries" },
      { href: "/tables", label: "Tables" },
    ],
  },
  {
    id: "catalogue",
    label: "Catalogue",
    items: [
      { href: "/branch-pricing", label: "Pricing" },
      { href: "/catalog", label: "Products" },
      { href: "/categories", label: "Categories" },
      { href: "/offers", label: "Offers" },
      { href: "/gallery", label: "Gallery" },
    ],
  },
  {
    id: "manage",
    label: "Manage",
    items: [
      { href: "/branches", label: "Branches" },
      { href: "/staff", label: "Staff" },
      { href: "/audit", label: "Audit" },
    ],
  },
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
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => access.allowedRoutes.has(item.href)),
  })).filter((group) => group.items.length > 0);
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
      <header className="sticky top-0 z-30 border-b border-border bg-white text-ink shadow-[0_1px_0_rgba(28,31,38,0.04),0_6px_20px_rgba(28,31,38,0.04)]">
        {/* Tier 1: Brand + global utilities */}
        <div className="border-b border-border/70">
          <div className="mx-auto flex h-16 w-full max-w-[1920px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-7">
            {/* Left: Brand Identity */}
            <Link
              href="/"
              className="flex shrink-0 items-center gap-3 rounded-xl py-1 pr-2 transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <img
                src="/images/mfc-admin-logo.webp"
                alt="MFC Admin"
                width={44}
                height={40}
                className="h-10 w-auto shrink-0 object-contain"
              />
              <div className="hidden border-l border-border pl-3 sm:block">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink">
                  Operations Console
                </p>
                <p className="text-[11px] text-muted">
                  Manikanta Food Court
                </p>
              </div>
            </Link>

            {/* Right: Search, Branch Selector, Profile Avatar Menu */}
            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              {searchOpen ? (
                <div className="flex h-9 items-center rounded-full border border-border bg-subtle/80 px-3 transition-all focus-within:border-brand/50 focus-within:bg-white">
                  <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search orders or products…"
                    aria-label="Search admin"
                    className="w-32 bg-transparent text-xs text-ink placeholder:text-muted/80 outline-none sm:w-52"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchOpen(false);
                    }}
                    aria-label="Close search"
                    className="ml-1.5 rounded-full p-0.5 text-muted transition hover:bg-subtle hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Open search"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <Search className="h-4 w-4" />
                </button>
              )}

              {!access.isOwner ? (
                <div className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-subtle/75 px-3">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
                  <span className="text-xs font-medium text-ink">
                    {permittedBranches
                      .map((b) => b.shortName)
                      .join(" · ") ||
                      access.defaultBranchId ||
                      "No branch"}
                  </span>
                </div>
              ) : (
                <CustomSelect
                  ariaLabel="Filter by branch"
                  value={selectedBranchId || "all"}
                  onChange={(val) => setSelectedBranchId(val === "all" ? null : val)}
                  icon={<MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />}
                  options={[
                    { value: "all", label: "All branches" },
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
                  className="flex h-9 items-center gap-2 rounded-full py-1 pl-1 pr-2 transition hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white shadow-xs">
                    {initials}
                  </span>
                  <span className="hidden text-xs font-semibold text-ink sm:inline">
                    {displayName}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-muted transition-transform duration-150 ${
                      menuOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-card p-1.5 shadow-[0_12px_32px_rgba(32,28,29,0.12)]"
                  >
                    <div className="border-b border-border px-3 py-2">
                      <p className="truncate text-xs font-bold text-ink">{displayName}</p>
                      <p className="truncate text-[11px] text-muted">{user.email}</p>
                      <span className="mt-1 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                        {roleBadgeLabel}
                      </span>
                    </div>

                    <div className="py-1">
                      <Link
                        href="/profile"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-subtle"
                      >
                        <User className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                        My Profile
                      </Link>
                      <Link
                        href="/settings?tab=account"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-subtle"
                      >
                        <Settings className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                        Account Settings
                      </Link>
                      <Link
                        href="/settings?tab=security"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-subtle"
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
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-error transition hover:bg-[#FCECED]"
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
        </div>

        {/* Tier 2: Grouped workspace navigation strip */}
        <div className="bg-[#FAF8F5]">
          <nav
            aria-label="Primary admin navigation"
            className="mx-auto flex w-full max-w-[1920px] items-center gap-1 overflow-x-auto px-4 no-scrollbar sm:px-6 lg:px-7"
          >
            {visibleGroups.map((group, groupIdx) => (
              <div
                key={group.id}
                className={`flex shrink-0 items-center gap-0.5 sm:gap-1 ${
                  groupIdx > 0 ? "ml-1.5 border-l border-border/80 pl-2 sm:ml-2 sm:pl-2.5" : ""
                }`}
              >
                {group.items.map((item) => {
                  const active = isRouteActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative shrink-0 whitespace-nowrap rounded-lg px-2.5 py-2.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand ${
                        active
                          ? "bg-brand-soft/80 font-bold text-brand after:absolute after:inset-x-2 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-brand"
                          : "font-medium text-muted hover:bg-white hover:text-ink"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1920px] px-4 py-6 sm:px-6 sm:py-8 lg:px-7">
        {children}
      </main>
    </div>
  );
}
