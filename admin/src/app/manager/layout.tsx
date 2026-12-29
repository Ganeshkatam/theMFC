"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bike,
  CalendarClock,
  Eye,
  LayoutDashboard,
  LayoutGrid,
  MapPin,
  PackageCheck,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Users,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { WorkspaceGuard } from "@/components/workspace/WorkspaceGuard";
import { WorkspaceAccountMenu } from "@/components/workspace/WorkspaceAccountMenu";
import {
  AdminMotionScope,
  AdminNavBarMotion,
  AdminPageTransition,
} from "@/components/motion/AdminMotion";
import { resolveAdminAccess } from "@/lib/authz";

const MANAGER_NAV = [
  { href: "/manager/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/manager/orders", label: "Orders", icon: ShoppingBag },
  { href: "/manager/kitchen-monitor", label: "Kitchen Monitor", icon: Eye },
  { href: "/manager/tables", label: "Tables", icon: LayoutGrid },
  { href: "/manager/reservations", label: "Reservations", icon: CalendarClock },
  { href: "/manager/deliveries", label: "Deliveries", icon: Bike },
  { href: "/manager/pricing", label: "Branch Pricing", icon: Tag },
  { href: "/manager/catalog", label: "Stock & Availability", icon: PackageCheck },
  { href: "/manager/staff", label: "Branch Staff", icon: Users },
  { href: "/manager/audit", label: "Branch Audit", icon: ShieldCheck },
];

export default function ManagerWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, branches, selectedBranchId, setSelectedBranchId } = useAdmin();
  const access = resolveAdminAccess(user);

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

  return (
    <WorkspaceGuard workspace="manager" workspaceTitle="Branch Manager Console">
      <AdminMotionScope className="min-h-screen bg-[#F7F7F8] text-ink">
        <div className="sticky top-0 z-30 bg-[#F7F7F8]/95 backdrop-blur-md">
          <header className="border-b border-border/80 bg-white/95 shadow-[0_2px_14px_rgba(28,31,38,0.04)]">
            <div className="mx-auto flex h-16 w-full max-w-[1920px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-7">
              <Link
                href="/manager/overview"
                className="flex shrink-0 items-center gap-3 rounded-xl py-1 pr-2 transition hover:opacity-90"
              >
                <img
                  src="/images/mfc-admin-logo.webp"
                  alt="MFC Branch Manager"
                  width={44}
                  height={40}
                  className="h-10 w-auto shrink-0 object-contain"
                />
                <div className="hidden border-l border-border pl-3 sm:block">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand">
                    Branch Manager
                  </p>
                  <p className="text-[11px] text-muted">{branchLabel}</p>
                </div>
              </Link>

              <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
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
                <WorkspaceAccountMenu profileHref="/manager/profile" />
              </div>
            </div>
          </header>

          <nav
            aria-label="Branch manager navigation"
            className="mx-auto w-full max-w-[1920px] px-4 py-2.5 sm:px-6 lg:px-7"
          >
            <AdminNavBarMotion>
              <div className="flex items-center gap-1 overflow-x-auto rounded-full border border-border bg-white p-1 shadow-[0_2px_10px_rgba(28,31,38,0.03)] no-scrollbar lg:justify-between">
                {MANAGER_NAV.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      data-gsap-nav=""
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition ${
                        active
                          ? "bg-brand text-white shadow-xs"
                          : "text-ink/80 hover:bg-subtle hover:text-ink"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </AdminNavBarMotion>
          </nav>
        </div>

        <main className="mx-auto w-full max-w-[1920px] px-4 pb-10 pt-2 sm:px-6 lg:px-7">
          <AdminPageTransition routeKey={pathname}>{children}</AdminPageTransition>
        </main>
      </AdminMotionScope>
    </WorkspaceGuard>
  );
}
