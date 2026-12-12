"use client";

import React, { useState } from "react";
import { Pencil, Save, X } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { SurfaceCard, WidgetHeader } from "@/components/ui/SurfaceCard";
import { apiFetch, Branch } from "@/lib/api";

export function BranchesView() {
  const { user, branches, refreshBranches, setStatusMsg } = useAdmin();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hoursDraft, setHoursDraft] = useState("");
  const [verifiedDraft, setVerifiedDraft] = useState(false);

  const visibleBranches =
    user.role === "manager" && user.branchId
      ? branches.filter((b) => b.id === user.branchId)
      : branches;

  const startEdit = (b: Branch) => {
    setEditingId(b.id);
    setHoursDraft(b.hoursSummary);
    setVerifiedDraft(b.isHoursVerified);
  };

  const saveBranch = async (id: string) => {
    try {
      await apiFetch("/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          hoursSummary: hoursDraft,
          isHoursVerified: verifiedDraft,
        }),
      });
      await refreshBranches();
      setEditingId(null);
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
          Review operating hours and click Edit to update a branch.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visibleBranches.map((b) => {
          const isEditing = editingId === b.id;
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

              {isEditing ? (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">
                      Operating Hours Summary
                    </label>
                    <input
                      type="text"
                      value={hoursDraft}
                      onChange={(e) => setHoursDraft(e.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={verifiedDraft}
                      onChange={(e) => setVerifiedDraft(e.target.checked)}
                      className="h-4 w-4 accent-brand"
                    />
                    Hours verified on-site
                  </label>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void saveBranch(b.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-subtle/70 p-3.5 text-xs">
                    <p className="font-semibold text-muted">Operating Hours</p>
                    <p className="mt-0.5 font-medium text-ink">{b.hoursSummary}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => startEdit(b)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-ink transition hover:bg-subtle"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit Hours
                  </button>
                </div>
              )}
            </SurfaceCard>
          );
        })}
      </div>
    </div>
  );
}
