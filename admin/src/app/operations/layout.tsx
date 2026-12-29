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
  AdminMotionScope,
  AdminNavBarMotion,
  AdminPageTransition,
} from "@/components/motion/AdminMotion";
import { resolveAdminAccess } from "@/lib/authz";

const OPS_NAV = [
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
      <AdminMotionScope className="min-h-screen bg-[#FAF8F5] text-ink">
        {/* Independent compact POS / Counter Desk header */}
        <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex h-16 w-full max-w-[1680px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src="/images/mfc-admin-logo.webp"
                alt="MFC Operations"
                width={40}
                height={36}
                className="h-9 w-auto shrink-0 object-contain"
              />
              <div className="min-w-0 border-l border-border pl-3">
                <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand">
                  <span className="sm:hidden">Counter Desk</span>
                  <span className="hidden sm:inline">Counter &amp; Handover Desk</span>
                </p>
                <p className="flex items-center gap-1 truncate text-[11px] text-muted">
                  <MapPin className="h-3 w-3 shrink-0 text-brand" aria-hidden="true" />
                  <span>{branchNames}</span>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {access.canCreateAssistedOrder && pathname !== "/operations/new-order" && (
                <Link
                  href="/operations/new-order"
                  data-gsap-nav=""
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-bold text-white transition hover:bg-brand-hover"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New Order</span>
                </Link>
              )}
              <WorkspaceAccountMenu profileHref="/operations/profile" />
            </div>
          </div>

          <nav
            aria-label="Operations desk sections"
            className="border-t border-border/70 bg-white"
          >
            <AdminNavBarMotion>
              <div className="mx-auto flex w-full max-w-[1680px] items-center gap-1.5 overflow-x-auto px-4 py-2 no-scrollbar sm:px-6">
                {OPS_NAV.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      data-gsap-nav=""
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition ${
                        active
                          ? "bg-brand text-white shadow-xs"
                          : "text-muted hover:bg-subtle hover:text-ink"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </AdminNavBarMotion>
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1680px] px-4 py-5 sm:px-6">
          <AdminPageTransition routeKey={pathname}>{children}</AdminPageTransition>
        </main>
      </AdminMotionScope>
    </WorkspaceGuard>
  );
}
