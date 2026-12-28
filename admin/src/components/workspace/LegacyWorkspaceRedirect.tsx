"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAdmin } from "@/components/AdminProvider";
import { resolveAdminAccess, resolveLegacyRedirect } from "@/lib/authz";

/**
 * Safely redirects legacy top-level routes (`/`, `/orders`, `/catalog`, etc.)
 * to the authenticated user's server-resolved workspace route.
 * Never derives destination or role from client-supplied query parameters.
 */
export function LegacyWorkspaceRedirect() {
  const { user } = useAdmin();
  const pathname = usePathname();
  const router = useRouter();

  const access = resolveAdminAccess(user);
  const destination = resolveLegacyRedirect(access, pathname || "/");

  useEffect(() => {
    router.replace(destination);
  }, [destination, router]);

  return (
    <div className="flex min-h-[50vh] items-center justify-center px-4">
      <div className="text-center">
        <p className="text-sm font-medium text-ink">Opening your workspace…</p>
        <p className="mt-1 text-xs text-muted">
          Redirecting based on your verified role and branch scope.
        </p>
      </div>
    </div>
  );
}
