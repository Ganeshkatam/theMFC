"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, ShieldAlert } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch, formatDisplayName, StaffMember } from "@/lib/api";

export function StaffView() {
  const { user, setStatusMsg } = useAdmin();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStaff = useCallback(async () => {
    if (user.role !== "owner") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ staff: StaffMember[] }>("/admin/staff");
      setStaff(data.staff || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load staff.");
    } finally {
      setLoading(false);
    }
  }, [user.role]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  if (user.role !== "owner") {
    return (
      <SurfaceCard>
        <div className="flex flex-col items-center py-10 text-center">
          <ShieldAlert className="h-7 w-7 text-error" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-ink">Owner Permission Required</h1>
          <p className="mt-1 text-xs text-muted">
            Only owner accounts can create or manage staff access.
          </p>
        </div>
      </SurfaceCard>
    );
  }

  const toggleActive = async (member: StaffMember) => {
    try {
      const data = await apiFetch<{ staff: StaffMember }>(
        `/admin/staff/${encodeURIComponent(member.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: !member.active }),
        }
      );
      setStaff((prev) => prev.map((s) => (s.id === member.id ? data.staff : s)));
      setStatusMsg(
        `${data.staff.email} ${data.staff.active ? "activated" : "deactivated"}.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update staff.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Staff & Access</h1>
          <p className="text-sm text-muted">
            Manage branch manager and owner accounts.
          </p>
        </div>

        <Link
          href="/staff/new"
          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Staff
        </Link>
      </div>

      <SurfaceCard>
        <WidgetHeader title="Staff Directory" subtitle={`${staff.length} account(s)`} />
        {loading ? (
          <DashboardSkeleton lines={4} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadStaff()} />
        ) : staff.length === 0 ? (
          <DashboardEmptyState
            title="No staff accounts"
            description="Create a branch manager account to get started."
            action={
              <Link
                href="/staff/new"
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Staff
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {staff.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {formatDisplayName(m.name)}{" "}
                    <span className="ml-1 rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold uppercase text-brand">
                      {m.role}
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    {m.email} · {m.branchId || "All branches"}
                  </p>
                </div>

                {m.id !== user.id && (
                  <button
                    type="button"
                    onClick={() => void toggleActive(m)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      m.active
                        ? "bg-[#EAF6EE] text-success"
                        : "bg-[#FCECED] text-error"
                    }`}
                  >
                    {m.active ? "Active (Deactivate)" : "Inactive (Activate)"}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
