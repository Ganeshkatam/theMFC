"use client";

import React, { useState } from "react";
import { LogOut, RefreshCw, ShieldAlert } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { apiFetch, type AuthUser } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";
import { useRouter } from "next/navigation";

export default function AccessPendingPage() {
  const { user, setUser, logout } = useAdmin();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");

  const handleRefresh = async () => {
    setRefreshing(true);
    setMessage("");
    try {
      const me = await apiFetch<{ user: AuthUser | null }>("/auth/me");
      if (me.user) {
        setUser(me.user);
        const access = resolveAdminAccess(me.user);
        if (!access.requiresAccessResolution && access.defaultRoute !== "/access-pending") {
          router.replace(access.defaultRoute);
          return;
        }
      }
      setMessage("No active branch role assignment was found yet.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not re-check access.");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-page px-4 py-12 text-ink">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/80">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-700">
              Access Resolution Required
            </p>
            <h1 className="text-lg font-bold text-ink">
              No active branch workspace assigned
            </h1>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-muted">
          Your staff account (<span className="font-medium text-ink">{user.email}</span>) is
          signed in, but does not currently have an active branch role membership. For security,
          legacy accounts without explicit branch scope fail closed and cannot enter operational
          workspaces.
        </p>

        <div className="mt-5 rounded-xl border border-border bg-subtle/60 p-4 text-xs text-muted">
          <div className="flex items-center justify-between gap-3">
            <span>Account role</span>
            <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-ink ring-1 ring-border">
              {user.role}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span>Active branch memberships</span>
            <span className="font-semibold text-ink">
              {(user.memberships || []).filter((m) => m.status === "active").length}
            </span>
          </div>
        </div>

        <p className="mt-4 text-xs text-muted">
          Ask an MFC Owner to assign you to a branch with an operational role
          (<strong>Branch Manager</strong>, <strong>Order &amp; Handover Staff</strong>, or{" "}
          <strong>Kitchen Staff</strong>), then refresh your access below.
        </p>

        {message && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            {message}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            {refreshing ? "Checking…" : "Refresh Access"}
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-ink transition hover:bg-subtle"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>
    </main>
  );
}
