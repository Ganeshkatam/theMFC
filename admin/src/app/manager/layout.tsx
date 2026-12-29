"use client";

import React from "react";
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
  WorkspaceTopBar,
  type WorkspaceNavItem,
} from "@/components/workspace/WorkspaceTopBar";
import {
  AdminMotionScope,
  AdminPageTransition,
} from "@/components/motion/AdminMotion";
import { resolveAdminAccess } from "@/lib/authz";

const MANAGER_NAV: WorkspaceNavItem[] = [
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
      <AdminMotionScope className="min-h-screen bg-page text-ink">
        <WorkspaceTopBar
          homeHref="/manager/overview"
          title="Branch Manager"
          subtitle={`Manikanta Food Court · ${branchLabel}`}
          navAriaLabel="Branch manager navigation"
          navItems={MANAGER_NAV}
          spreadNav
          rightContent={
            <>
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
                <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-semibold text-ink">
                  <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  {branchLabel}
                </span>
              )}
              <WorkspaceAccountMenu profileHref="/manager/profile" />
            </>
          }
        />

        <main className="mx-auto w-full max-w-[1920px] px-4 pb-10 pt-2 sm:px-6 lg:px-7">
          <AdminPageTransition routeKey={pathname}>{children}</AdminPageTransition>
        </main>
      </AdminMotionScope>
    </WorkspaceGuard>
  );
}
