"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch, AuditLogEntry } from "@/lib/api";

export function AuditView() {
  const { user } = useAdmin();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLogs = useCallback(async () => {
    if (user.role !== "owner") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ logs: AuditLogEntry[] }>("/admin/audit-logs");
      setLogs(data.logs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [user.role]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  if (user.role !== "owner") {
    return (
      <SurfaceCard>
        <div className="flex flex-col items-center py-10 text-center">
          <ShieldAlert className="h-7 w-7 text-error" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-ink">Owner Permission Required</h1>
          <p className="mt-1 text-xs text-muted">
            Audit logs are restricted to owner accounts.
          </p>
        </div>
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Audit Log</h1>
          <p className="text-sm text-muted">
            Authoritative trail of sensitive admin & catalog changes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      <SurfaceCard>
        <WidgetHeader title="Recent Events" subtitle={`${logs.length} recorded event(s)`} />
        {loading ? (
          <DashboardSkeleton lines={6} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadLogs()} />
        ) : logs.length === 0 ? (
          <DashboardEmptyState
            title="No audit events yet"
            description="Administrative actions will be logged here."
          />
        ) : (
          <div className="divide-y divide-border">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-xs font-bold text-ink">{log.action}</p>
                  <p className="text-xs text-muted">
                    {log.actorEmail} ({log.actorRole})
                    {log.targetId ? ` · Target: ${log.targetId}` : ""}
                    {log.details ? ` · ${log.details}` : ""}
                  </p>
                </div>
                <span className="text-[11px] tabular-nums text-muted">
                  {new Date(log.timestamp).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
