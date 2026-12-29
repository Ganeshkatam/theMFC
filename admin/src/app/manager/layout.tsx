"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bike,
  CalendarClock,
  Eye,
  LayoutDashboard,
  LayoutGrid,
  MapPin,
  Menu,
  PackageCheck,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Users,
  X,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { WorkspaceGuard } from "@/components/workspace/WorkspaceGuard";
import { WorkspaceAccountMenu } from "@/components/workspace/WorkspaceAccountMenu";
import {
  AdminMotionScope,
  AdminPageTransition,
} from "@/components/motion/AdminMotion";
import { resolveAdminAccess } from "@/lib/authz";

const MANAGER_GROUPS = [
  {
    title: "Branch Operations",
    items: [
      { href: "/manager/overview", label: "Overview", icon: LayoutDashboard },
      { href: "/manager/orders", label: "Orders", icon: ShoppingBag },
      { href: "/manager/kitchen-monitor", label: "Kitchen Monitor", icon: Eye },
      { href: "/manager/tables", label: "Tables", icon: LayoutGrid },
      { href: "/manager/reservations", label: "Reservations", icon: CalendarClock },
      { href: "/manager/deliveries", label: "Deliveries", icon: Bike },
    ],
  },
  {
    title: "Branch Controls",
    items: [
      { href: "/manager/pricing", label: "Branch Pricing", icon: Tag },
      { href: "/manager/catalog", label: "Stock & Availability", icon: PackageCheck },
      { href: "/manager/staff", label: "Branch Staff", icon: Users },
      { href: "/manager/audit", label: "Branch Audit", icon: ShieldCheck },
    ],
  },
];

export default function ManagerWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, branches, selectedBranchId, setSelectedBranchId } = useAdmin();
  const access = resolveAdminAccess(user);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const permittedBranches =
    access.allowedBranchIds === null
      ? branches
      : branches.filter((b) => access.allowedBranchIds!.includes(b.id));

  const branchLabel =
    selectedBranchId === null && permittedBranches.length > 1
      ? "All assigned branches"
      : permittedBranches.find((b) => b.id === (selectedBranchId || access.defaultBranchId))
          ?.shortName ||
        permittedBranches[0]?.shortName ||
        access.defaultBranchId ||
        "Assigned Branch";

  const navContent = (
    <div className="flex h-full flex-col gap-5 p-4">
      <div className="flex items-center gap-2.5 px-1">
        <img
          src="/images/mfc-admin-logo.webp"
          alt="MFC Branch Manager"
          width={36}
          height={32}
          className="h-8 w-auto object-contain"
        />
        <div className="min-w-0">
          <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.12em] text-brand">
            Branch Manager
          </p>
          <p className="truncate text-[11px] font-medium text-muted">{branchLabel}</p>
        </div>
      </div>

      <nav aria-label="Branch manager navigation" className="flex-1 space-y-5 overflow-y-auto">
        {MANAGER_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      data-gsap-nav=""
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        active
                          ? "bg-brand text-white shadow-xs"
                          : "text-ink/80 hover:bg-subtle hover:text-ink"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="rounded-xl border border-border bg-page p-3 text-[11px] text-muted">
        <p className="font-semibold text-ink">Branch-Scoped Access</p>
        <p className="mt-0.5">
          Global pricing, offers, and kitchen transitions remain restricted.
        </p>
      </div>
    </div>
  );

  return (
    <WorkspaceGuard workspace="manager" workspaceTitle="Branch Manager Console">
      <AdminMotionScope className="flex min-h-screen bg-[#F7F7F8] text-ink">
        {/* Desktop Persistent Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-border bg-white lg:block">
          {navContent}
        </aside>

        {/* Mobile/Tablet Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setDrawerOpen(false)}
            />
            <aside className="relative z-10 h-full w-64 max-w-[80vw] border-r border-border bg-white shadow-2xl">
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setDrawerOpen(false)}
                className="absolute right-3 top-3 rounded-lg p-1.5 text-muted hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
              {navContent}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-white/95 px-4 backdrop-blur-md sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setDrawerOpen(true)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-ink hover:bg-subtle lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              {access.isOwner || permittedBranches.length > 1 ? (
                <CustomSelect
                  ariaLabel="Switch active branch"
                  value={selectedBranchId ?? "all"}
                  onChange={(v) => setSelectedBranchId(v === "all" ? null : v)}
                  icon={<MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />}
                  options={[
                    ...(access.isOwner
                      ? [{ value: "all", label: "All branches" }]
                      : permittedBranches.length > 1
                      ? [{ value: "all", label: "All assigned branches" }]
                      : []),
                    ...permittedBranches.map((b) => ({
                      value: b.id,
                      label: b.shortName || b.name,
                    })),
                  ]}
                />
              ) : (
                <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-page px-3 text-xs font-semibold text-ink">
                  <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  {branchLabel}
                </span>
              )}
            </div>

            <WorkspaceAccountMenu profileHref="/manager/profile" />
          </header>

          <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">
            <AdminPageTransition routeKey={pathname}>{children}</AdminPageTransition>
          </main>
        </div>
      </AdminMotionScope>
    </WorkspaceGuard>
  );
}
