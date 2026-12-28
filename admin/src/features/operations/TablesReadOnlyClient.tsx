"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, Eye, RefreshCw, Users } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";

interface DiningTable {
  id: string;
  branchId: string;
  code: string;
  label: string;
  capacity: number;
  active: boolean;
  available: boolean;
}

interface DiningSession {
  id: string;
  tableId: string;
  tableCode?: string;
  status: string;
  guestCount?: number;
  startedAt?: string;
  createdAt?: string;
}

/**
 * Strictly read-only dining floor view for roles with `tables.view` only
 * (e.g. `order_handover_staff`). Zero mutation controls are rendered.
 */
export function TablesReadOnlyClient() {
  const { user, branches, selectedBranchId } = useAdmin();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const branchId = useMemo(() => {
    if (selectedBranchId && (access.allowedBranchIds === null || access.allowedBranchIds.includes(selectedBranchId))) {
      return selectedBranchId;
    }
    return access.defaultBranchId || branches[0]?.id || "";
  }, [selectedBranchId, access.allowedBranchIds, access.defaultBranchId, branches]);

  const [tables, setTables] = useState<DiningTable[]>([]);
  const [sessions, setSessions] = useState<DiningSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!branchId) {
      setTables([]);
      setSessions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [tRes, sRes] = await Promise.all([
        apiFetch<{ tables: DiningTable[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/tables`
        ),
        apiFetch<{ sessions: DiningSession[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/sessions`
        ),
      ]);
      setTables(tRes.tables || []);
      setSessions((sRes.sessions || []).filter((s) => s.status === "open"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tables.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const sessionByTableId = useMemo(() => {
    const map = new Map<string, DiningSession>();
    for (const s of sessions) map.set(s.tableId, s);
    return map;
  }, [sessions]);

  const branchName = branches.find((b) => b.id === branchId)?.shortName || branchId;

  const summary = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let outOfService = 0;
    for (const t of tables) {
      if (!t.active || !t.available) outOfService += 1;
      else if (sessionByTableId.has(t.id)) occupied += 1;
      else available += 1;
    }
    return { available, occupied, outOfService };
  }, [tables, sessionByTableId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">Dining Tables</h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-muted">
              <Eye className="h-3 w-3" aria-hidden="true" />
              View Only
            </span>
          </div>
          <p className="text-xs text-muted">
            Live table occupancy for {branchName}. Starting or closing sessions requires Branch Manager access.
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

      {!loading && !error && tables.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CBE7D4] bg-[#F2FBF4] px-3 py-1 text-[#14663b]">
            <span className="h-2 w-2 rounded-full bg-[#22A35A]" aria-hidden="true" />
            {summary.available} Available
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F3C8CD] bg-[#FFF5F5] px-3 py-1 text-error">
            <span className="h-2 w-2 rounded-full bg-error" aria-hidden="true" />
            {summary.occupied} Occupied
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-subtle/70 px-3 py-1 text-muted">
            <span className="h-2 w-2 rounded-full bg-border-strong" aria-hidden="true" />
            {summary.outOfService} Out of Service
          </span>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-border bg-white p-5">
          <DashboardSkeleton lines={4} />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-border bg-white p-5">
          <DashboardErrorState message={error} onRetry={() => void load()} />
        </div>
      ) : tables.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white p-5">
          <DashboardEmptyState
            title="No dining tables configured"
            description="Configured branch tables will appear here."
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {tables.map((t) => {
            const open = sessionByTableId.get(t.id);
            const isOutOfService = !t.active || !t.available;
            const state = isOutOfService
              ? "Out of Service"
              : open
              ? "Occupied"
              : "Available";
            const style = isOutOfService
              ? "border-border bg-subtle/70 text-muted"
              : open
              ? "border-[#F3C8CD] bg-[#FFF5F5] text-ink"
              : "border-[#CBE7D4] bg-[#F2FBF4] text-ink";
            const pill = isOutOfService
              ? "bg-white text-muted"
              : open
              ? "bg-[#FCECED] text-error"
              : "bg-[#DDF3E4] text-[#14663b]";

            return (
              <div
                key={t.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 ${style}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-extrabold tracking-tight">{t.code}</p>
                    <p className="text-[11px] opacity-75">{t.label}</p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${pill}`}>
                    {state}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between text-[11px] font-medium opacity-80">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3" aria-hidden="true" />
                    {t.capacity} seats
                  </span>
                  {open?.startedAt && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {Math.max(
                        0,
                        Math.floor((Date.now() - new Date(open.startedAt).getTime()) / 60_000)
                      )}
                      m
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
