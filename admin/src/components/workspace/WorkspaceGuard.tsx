"use client";

import React, { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  canAccessWorkspace,
  resolveAdminAccess,
  type WorkspaceKey,
} from "@/lib/authz";

interface WorkspaceGuardProps {
  workspace: Exclude<WorkspaceKey, "unassigned">;
  workspaceTitle: string;
  children: React.ReactNode;
}

export function WorkspaceGuard({
  workspace,
  workspaceTitle,
  children,
}: WorkspaceGuardProps) {
  const { user } = useAdmin();
  const router = useRouter();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const allowed = canAccessWorkspace(access, workspace);

  useEffect(() => {
    if (access.requiresAccessResolution) {
      router.replace("/access-pending");
      return;
    }
    if (!allowed && access.defaultRoute) {
      router.replace(access.defaultRoute);
    }
  }, [access.requiresAccessResolution, access.defaultRoute, allowed, router]);

  if (access.requiresAccessResolution) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="text-center">
          <p className="text-sm font-medium text-ink">Checking workspace access…</p>
          <p className="mt-1 text-xs text-muted">Redirecting to access resolution.</p>
        </div>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-border bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft text-brand">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-base font-bold text-ink">
            {workspaceTitle} access restricted
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Your active branch role does not include this workspace. Redirecting you to your assigned workspace…
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
