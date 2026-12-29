"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BellRing, Clock, Flame, History, Layers, MapPin } from "lucide-react";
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

const KDS_TABS: WorkspaceNavItem[] = [
  { href: "/kitchen/queue", label: "Queue", icon: Clock },
  { href: "/kitchen/preparing", label: "Preparing", icon: Flame },
  { href: "/kitchen/ready", label: "Ready", icon: BellRing },
  { href: "/kitchen/history", label: "History", icon: History },
  { href: "/kitchen", label: "All Tickets", icon: Layers, exact: true },
];

export default function KitchenWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, branches } = useAdmin();
  const access = resolveAdminAccess(user);
  const [clock, setClock] = useState("");

  useEffect(() => {
    const update = () =>
      setClock(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
      );
    update();
    const id = window.setInterval(update, 15_000);
    return () => window.clearInterval(id);
  }, []);

  const branchNames =
    access.allowedBranchIds === null
      ? "All Branches"
      : branches
          .filter((b) => access.allowedBranchIds!.includes(b.id))
          .map((b) => b.shortName || b.name)
          .join(" · ") || access.defaultBranchId || "Assigned Branch";

  return (
    <WorkspaceGuard workspace="kitchen" workspaceTitle="Kitchen Display">
      <AdminMotionScope className="min-h-screen bg-page text-ink">
        <WorkspaceTopBar
          homeHref="/kitchen/queue"
          title="Kitchen Display"
          subtitle={`Manikanta Food Court · ${branchNames}`}
          navAriaLabel="Kitchen stations"
          navItems={KDS_TABS}
          inlineNav
          rightContent={
            <>
              <span className="hidden h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-semibold text-ink sm:inline-flex">
                <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                <span>{branchNames}</span>
              </span>
              {clock && (
                <span className="hidden h-9 items-center rounded-full border border-border bg-white px-3 text-xs font-bold tabular-nums text-ink md:inline-flex">
                  {clock}
                </span>
              )}
              <WorkspaceAccountMenu />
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
