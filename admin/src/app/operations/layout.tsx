"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  MapPin,
  Package,
  Plus,
  ShoppingBag,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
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

const OPS_NAV: WorkspaceNavItem[] = [
  { href: "/operations/orders", label: "Orders", icon: ShoppingBag },
  { href: "/operations/pickup", label: "Pickup Handover", icon: Package },
  { href: "/operations/tables", label: "Tables (View)", icon: LayoutGrid },
];

export default function OperationsWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, branches } = useAdmin();
  const access = resolveAdminAccess(user);

  const branchNames =
    access.allowedBranchIds === null
      ? "All Branches"
      : branches
          .filter((b) => access.allowedBranchIds!.includes(b.id))
          .map((b) => b.shortName || b.name)
          .join(" · ") || access.defaultBranchId || "Assigned Branch";

  return (
    <WorkspaceGuard workspace="operations" workspaceTitle="Order & Handover Desk">
      <AdminMotionScope className="min-h-screen bg-page text-ink">
        <WorkspaceTopBar
          homeHref="/operations/orders"
          title="Counter Desk"
          subtitle={`Manikanta Food Court · ${branchNames}`}
          navAriaLabel="Operations desk sections"
          navItems={OPS_NAV}
          inlineNav
          rightContent={
            <>
              <span className="hidden h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-semibold text-ink sm:inline-flex">
                <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                <span>{branchNames}</span>
              </span>
              {access.canCreateAssistedOrder && pathname !== "/operations/new-order" && (
                <Link
                  href="/operations/new-order"
                  data-gsap-nav=""
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-brand-hover"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New Order</span>
                </Link>
              )}
              <WorkspaceAccountMenu profileHref="/operations/profile" />
            </>
          }
        />

        <main className="mx-auto w-full max-w-[1920px] px-4 pb-10 pt-2 sm:px-6 lg:px-7 lg:pt-5">
          <AdminPageTransition routeKey={pathname}>{children}</AdminPageTransition>
        </main>
      </AdminMotionScope>
    </WorkspaceGuard>
  );
}
