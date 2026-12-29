"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BellRing, ChefHat, Clock, Flame, History, Layers, MapPin } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { WorkspaceGuard } from "@/components/workspace/WorkspaceGuard";
import { WorkspaceAccountMenu } from "@/components/workspace/WorkspaceAccountMenu";
import {
  AdminMotionScope,
  AdminNavBarMotion,
  AdminPageTransition,
} from "@/components/motion/AdminMotion";
import { resolveAdminAccess } from "@/lib/authz";

const KDS_TABS = [
  { href: "/kitchen/queue", label: "Queue", icon: Clock },
  { href: "/kitchen/preparing", label: "Prep", icon: Flame },
  { href: "/kitchen/ready", label: "Ready", icon: BellRing },
  { href: "/kitchen/history", label: "History", icon: History },
  { href: "/kitchen", label: "All", icon: Layers },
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
      <AdminMotionScope className="min-h-screen bg-[#F3F4F6] text-ink">
        {/* Independent high-contrast KDS bar */}
        <header className="sticky top-0 z-30 border-b border-[#2F3542] bg-[#161920] text-white">
          <div className="mx-auto flex h-14 w-full max-w-[1920px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
                <ChefHat className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold uppercase tracking-[0.14em] text-white">
                  MFC Kitchen Display
                </p>
                <p className="flex items-center gap-1 truncate text-[11px] text-white/65">
                  <MapPin className="h-3 w-3 shrink-0 text-[#FF9B4A]" aria-hidden="true" />
                  <span>{branchNames}</span>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              {clock && (
                <span className="hidden rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-bold tabular-nums text-white/90 sm:inline-block">
                  {clock}
                </span>
              )}
              <WorkspaceAccountMenu tone="dark" />
            </div>
          </div>

          {/* Dedicated KDS Station Switcher */}
          <nav
            aria-label="Kitchen stations"
            className="border-t border-white/10 bg-[#1C1F26]"
          >
            <AdminNavBarMotion>
              <div className="mx-auto flex w-full max-w-[1920px] items-center gap-1.5 overflow-x-auto px-4 py-2 no-scrollbar sm:px-6">
                {KDS_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = pathname === tab.href;
                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      data-gsap-nav=""
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-bold transition ${
                        active
                          ? "bg-brand text-white"
                          : "text-white/75 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {tab.label}
                    </Link>
                  );
                })}
              </div>
            </AdminNavBarMotion>
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1920px] px-4 py-4 sm:px-6 sm:py-5">
          <AdminPageTransition routeKey={pathname}>{children}</AdminPageTransition>
        </main>
      </AdminMotionScope>
    </WorkspaceGuard>
  );
}
