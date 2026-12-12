"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, ShieldAlert } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch, AuditLogEntry } from "@/lib/api";

const PAGE_SIZE = 15;

type ActionCategory = "all" | "auth" | "orders" | "catalog" | "staff";

function getActionCategory(action: string): ActionCategory {
  if (
    action.startsWith("LOGIN") ||
    action.startsWith("LOGOUT") ||
    action.startsWith("ACCOUNT_") ||
    action.startsWith("SESSIONS_") ||
    action.startsWith("OWNER_SETUP")
  ) {
    return "auth";
  }
  if (action.startsWith("ORDER_")) return "orders";
  if (action.startsWith("MENU_") || action.startsWith("BRANCH_")) return "catalog";
  return "staff";
}

function getActionTone(action: string): string {
  if (action.includes("FAILED") || action.includes("DEACTIVATED")) {
    return "bg-[#FCECED] text-error border-[#F3C8CD]";
  }
  if (
    action.includes("CREATED") ||
    action.includes("SUCCESS") ||
    action.includes("REACTIVATED") ||
    action.includes("COMPLETED")
  ) {
    return "bg-[#EAF6EE] text-success border-[#C9E7D4]";
  }
  return "bg-subtle text-ink border-border";
}

export function AuditView() {
  const { user, searchQuery } = useAdmin();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [localSearch, setLocalSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<ActionCategory>("all");
  const [page, setPage] = useState(1);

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

  const filtered = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return logs.filter((log) => {
      if (categoryFilter !== "all" && getActionCategory(log.action) !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q) ||
        (log.targetId || "").toLowerCase().includes(q) ||
        (log.details || "").toLowerCase().includes(q)
      );
    });
  }, [logs, localSearch, searchQuery, categoryFilter]);

  useEffect(() => {
    setPage(1);
  }, [localSearch, searchQuery, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pagedLogs = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Audit Log</h1>
          <p className="text-sm text-muted">
            Authoritative trail of authentication, order, catalog, and staff events.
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
        <WidgetHeader
          title="Activity Events"
          subtitle={`${filtered.length} matching event(s)`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-full border border-border bg-subtle px-3 py-1.5">
                <Search className="mr-1.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Search actor, action, target…"
                  aria-label="Search audit logs"
                  className="w-44 bg-transparent text-xs text-ink outline-none"
                />
              </div>
              <CustomSelect
                ariaLabel="Filter by event category"
                value={categoryFilter}
                onChange={(val) => setCategoryFilter(val as ActionCategory)}
                options={[
                  { value: "all", label: "All events" },
                  { value: "auth", label: "Auth & Security" },
                  { value: "orders", label: "Orders" },
                  { value: "catalog", label: "Catalog & Branches" },
                  { value: "staff", label: "Staff & Settings" },
                ]}
              />
            </div>
          }
        />

        {loading ? (
          <DashboardSkeleton lines={6} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadLogs()} />
        ) : pagedLogs.length === 0 ? (
          <DashboardEmptyState
            title={
              logs.length === 0
                ? "No activity recorded yet"
                : "No matching activity events"
            }
            description={
              logs.length === 0
                ? "Sign-ins, order updates, and catalog changes will appear here."
                : "Try another search term or event category."
            }
          />
        ) : (
          <>
            <div className="divide-y divide-border">
              {pagedLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-wide ${getActionTone(
                          log.action
                        )}`}
                      >
                        {log.action.replaceAll("_", " ")}
                      </span>
                      <span className="text-xs font-medium text-ink">
                        {log.actorEmail}
                      </span>
                      <span className="text-[11px] uppercase text-muted">
                        ({log.actorRole})
                      </span>
                    </div>
                    {(log.targetId || log.details) && (
                      <p className="text-xs text-muted">
                        {log.targetId ? `Target: ${log.targetId}` : ""}
                        {log.targetId && log.details ? " · " : ""}
                        {log.details || ""}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted">
                    {new Date(log.timestamp).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </span>
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-full border border-border bg-card px-3 py-1 font-semibold text-ink disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-full border border-border bg-card px-3 py-1 font-semibold text-ink disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </SurfaceCard>
    </div>
  );
}
