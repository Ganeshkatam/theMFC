"use client";

import React, { useState } from "react";
import { Save } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { SurfaceCard, WidgetHeader } from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";

export function BranchesView() {
  const { user, branches, refreshBranches, setStatusMsg } = useAdmin();
  const [hoursDraft, setHoursDraft] = useState<Record<string, string>>({});

  const visibleBranches =
    user.role === "manager" && user.branchId
      ? branches.filter((b) => b.id === user.branchId)
      : branches;

  const saveBranch = async (
    id: string,
    patch: { hoursSummary?: string; isHoursVerified?: boolean }
  ) => {
    try {
      await apiFetch("/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      await refreshBranches();
      setStatusMsg("Branch updated.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update branch.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight text-ink">Branches</h1>
        <p className="text-sm text-muted">
          Manage operating hours and verification status for permitted branches.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visibleBranches.map((b) => {
          const draft = hoursDraft[b.id] ?? b.hoursSummary;
          return (
            <SurfaceCard key={b.id}>
              <WidgetHeader
                title={b.shortName}
                subtitle={b.name}
                action={
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      b.isHoursVerified
                        ? "bg-[#EAF6EE] text-success"
                        : "bg-[#FDF3E7] text-warning"
                    }`}
                  >
                    {b.isHoursVerified ? "Hours Verified" : "Unverified"}
                  </span>
                }
              />

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink">
                    Operating Hours Summary
                  </label>
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) =>
                      setHoursDraft((prev) => ({ ...prev, [b.id]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-border bg-subtle px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void saveBranch(b.id, { hoursSummary: draft })}
                    className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    Save Hours
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void saveBranch(b.id, { isHoursVerified: !b.isHoursVerified })
                    }
                    className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    {b.isHoursVerified ? "Mark Unverified" : "Verify Hours"}
                  </button>
                </div>
              </div>
            </SurfaceCard>
          );
        })}
      </div>
    </div>
  );
}
