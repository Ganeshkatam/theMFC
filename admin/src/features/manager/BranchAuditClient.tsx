"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";

interface AuditEntry {
  id: string;
  action: string;
  actorEmail?: string | null;
  actorRole?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  reason?: string | null;
  createdAt: string;
}

export function BranchAuditClient() {
  const { user, branches, selectedBranchId } = useAdmin();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const branchId = useMemo(() => {
    if (
      selectedBranchId &&
      (access.allowedBranchIds === null || access.allowedBranchIds.includes(selectedBranchId))
    ) {
      return selectedBranchId;
    }
    return access.defaultBranchId || branches[0]?.id || "";
  }, [selectedBranchId, access.allowedBranchIds, access.defaultBranchId, branches]);

  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!branchId) {
      setLogs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ logs?: AuditEntry[]; auditLogs?: AuditEntry[] }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/authz-audit-logs`
      );
      setLogs(res.logs || res.auditLogs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load branch audit log.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const branchName = branches.find((b) => b.id === branchId)?.shortName || branchId;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            Immutable Log
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Branch Audit · {branchName}
          </h1>
          <p className="text-xs text-muted">
            Authorization and operational events scoped strictly to {branchName}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      <div className="rounded-2xl border border-border bg-white">
        {loading ? (
          <div className="p-5">
            <DashboardSkeleton lines={5} />
          </div>
        ) : error ? (
          <div className="p-5">
            <DashboardErrorState message={error} onRetry={() => void load()} />
          </div>
        ) : logs.length === 0 ? (
          <div className="p-5">
            <DashboardEmptyState
              title="No audit events yet"
              description="Branch access and operational changes will appear here."
            />
          </div>
        ) : (
          <div className="divide-y divide-border">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-bold text-ink">{entry.action}</p>
                  <p className="mt-0.5 text-muted">
                    {entry.actorEmail || "system"} ({entry.actorRole || "—"})
                    {entry.targetId ? ` → ${entry.targetId}` : ""}
                  </p>
                  {entry.reason && (
                    <p className="mt-0.5 italic text-ink/80">{entry.reason}</p>
                  )}
                </div>
                <span className="shrink-0 tabular-nums text-[11px] text-muted">
                  {new Date(entry.createdAt).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
