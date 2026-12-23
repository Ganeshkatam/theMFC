"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/components/AdminProvider";
import { DashboardView } from "@/components/dashboard/DashboardView";
import { resolveAdminAccess } from "@/lib/authz";

export default function AdminHomePage() {
  const { user } = useAdmin();
  const router = useRouter();
  const access = resolveAdminAccess(user);

  useEffect(() => {
    if (!access.canViewAnalytics && access.defaultRoute !== "/") {
      router.replace(access.defaultRoute);
    }
  }, [access.canViewAnalytics, access.defaultRoute, router]);

  if (!access.canViewAnalytics) {
    return (
      <div className="py-12 text-center text-sm text-muted">
        Opening your workspace…
      </div>
    );
  }

  return <DashboardView />;
}
