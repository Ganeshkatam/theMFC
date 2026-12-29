"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bike,
  ClipboardList,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Users,
  UtensilsCrossed,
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

const OWNER_NAV = [
  { href: "/owner/overview", label: "Overview", icon: Home },
  { href: "/owner/orders", label: "Orders", icon: ShoppingBag },
  { href: "/owner/kitchen", label: "Kitchen", icon: UtensilsCrossed },
  { href: "/owner/pickup", label: "Pickup", icon: Package },
  { href: "/owner/deliveries", label: "Deliveries", icon: Bike },
  { href: "/owner/tables", label: "Tables", icon: LayoutGrid },
  { href: "/owner/pricing", label: "Pricing", icon: Tag },
  { href: "/owner/catalog", label: "Catalog", icon: ClipboardList },
  { href: "/owner/categories", label: "Categories", icon: Layers },
  { href: "/owner/offers", label: "Offers", icon: Tag },
  { href: "/owner/gallery", label: "Gallery", icon: ImageIcon },
  { href: "/owner/branches", label: "Branches", icon: Store },
  { href: "/owner/staff", label: "Staff", icon: Users },
  { href: "/owner/reports", label: "Reports", icon: BarChart3 },
  { href: "/owner/audit", label: "Audit", icon: ShieldCheck },
];

export default function OwnerWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { branches, selectedBranchId, setSelectedBranchId } = useAdmin();

  return (
    <WorkspaceGuard workspace="owner" workspaceTitle="Owner Executive Console">
      <AdminMotionScope className="min-h-screen bg-page text-ink">
        <div className="sticky top-0 z-30 bg-page/95 backdrop-blur-md">
          <header className="border-b border-border/80 bg-white/95 shadow-[0_2px_14px_rgba(28,31,38,0.04)]">
            <div className="mx-auto flex h-16 w-full max-w-[1920px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-7">
              <Link
                href="/owner/overview"
                className="flex shrink-0 items-center gap-3 rounded-xl py-1 pr-2 transition hover:opacity-90"
              >
                <img
                  src="/images/mfc-admin-logo.webp"
                  alt="MFC Owner Console"
                  width={44}
                  height={40}
                  className="h-10 w-auto shrink-0 object-contain"
                />
                <div className="hidden border-l border-border pl-3 sm:block">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink">
                    Owner Console
                  </p>
                  <p className="text-[11px] text-muted">
                    Manikanta Food Court · Global
                  </p>
                </div>
              </Link>

              <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
                <CustomSelect
                  ariaLabel="Filter global console by branch"
                  value={selectedBranchId || "all"}
                  onChange={(v) => setSelectedBranchId(v === "all" ? null : v)}
                  icon={<MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />}
                  options={[
                    { value: "all", label: "All branches" },
                    ...branches.map((b) => ({
                      value: b.id,
                      label: b.shortName || b.name,
                    })),
                  ]}
                />
                <WorkspaceAccountMenu
                  profileHref="/owner/profile"
                  settingsHref="/owner/settings"
                />
              </div>
            </div>
          </header>

          <nav
            aria-label="Owner console sections"
            className="mx-auto w-full max-w-[1920px] px-4 py-2.5 sm:px-6 lg:px-7"
          >
            <AdminNavBarMotion>
              <div className="flex items-center gap-0.5 overflow-x-auto rounded-full border border-border bg-white p-1 shadow-[0_2px_10px_rgba(28,31,38,0.03)] no-scrollbar lg:justify-between">
                {OWNER_NAV.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      data-gsap-nav=""
                      className={`inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-semibold transition 2xl:gap-1.5 2xl:px-3 2xl:text-xs ${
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
