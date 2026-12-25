"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { ReservationsQueueCard } from "@/components/ReservationsQueueCard";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";

interface DiningTable {
  id: string;
  tableCode: string;
  label: string;
  capacity: number;
  available: boolean;
  active: boolean;
}

interface DineInSession {
  id: string;
  tableId: string;
  guestCount: number;
  status: "OPEN" | "CLOSED";
  openedAt?: string;
}

export default function TablesPage() {
  const { branches, selectedBranchId, setStatusMsg } = useAdmin();
  const branchId = selectedBranchId || branches[0]?.id || "";
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [sessions, setSessions] = useState<DineInSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [tableCode, setTableCode] = useState("");
  const [label, setLabel] = useState("");
  const [capacity, setCapacity] = useState("4");

  const loadAll = useCallback(async () => {
    if (!branchId) {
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
        apiFetch<{ sessions: DineInSession[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/dine-in-sessions?status=OPEN`
        ),
      ]);
      setTables(tRes.tables || []);
      setSessions(sRes.sessions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dining tables.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/admin/v1/branches/${encodeURIComponent(branchId)}/tables`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableCode: tableCode.trim(),
          label: label.trim() || tableCode.trim(),
          capacity: Number(capacity),
        }),
      });
      setTableCode("");
      setLabel("");
      setCapacity("4");
      setStatusMsg("Dining table added.");
      await loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not add table.");
    }
  };

  const handleOpenSession = async (table: DiningTable) => {
    try {
      await apiFetch(`/admin/v1/branches/${encodeURIComponent(branchId)}/dine-in-sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableId: table.id, guestCount: table.capacity }),
      });
      setStatusMsg(`Opened session for ${table.tableCode}.`);
      await loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not open session.");
    }
  };

  const handleCloseSession = async (sessionId: string) => {
    try {
      await apiFetch(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/dine-in-sessions/${encodeURIComponent(sessionId)}/close`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }
      );
      setStatusMsg("Dine-in session closed.");
      await loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not close session.");
    }
  };

  const openByTable = new Map(sessions.map((s) => [s.tableId, s]));
  const branchSlug = branchId;

  const handleCopyQr = async (code: string) => {
    const qrUrl = `https://mfc.grkone.in/qr/${encodeURIComponent(branchSlug)}?table=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(qrUrl);
      setStatusMsg(`Copied QR link for Table ${code}.`);
    } catch {
      setStatusMsg(qrUrl);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Dine-In Tables</h1>
          <p className="text-sm text-muted">
            One active session per table; close sessions after billing is complete.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      <SurfaceCard>
        <WidgetHeader
          title={`Tables (${tables.length})`}
          subtitle={`${sessions.length} active session(s) open`}
        />
        <form onSubmit={handleCreateTable} className="mb-5 grid gap-3 sm:grid-cols-4">
          <input
            required
            placeholder="Code (e.g. T1)"
            value={tableCode}
            onChange={(e) => setTableCode(e.target.value)}
            className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
          />
          <input
            placeholder="Label (e.g. Window 1)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
          />
          <input
            required
            type="number"
            min={1}
            max={50}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white"
          >
            Add Table
          </button>
        </form>

        {loading ? (
          <DashboardSkeleton lines={4} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadAll()} />
        ) : tables.length === 0 ? (
          <DashboardEmptyState
            title="No dining tables configured"
            description="Add your first branch table above to start dine-in sessions."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {tables.map((t) => {
              const activeSes = openByTable.get(t.id);
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-border bg-page p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-ink">{t.tableCode}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        activeSes
                          ? "bg-[#FDF3E7] text-[#B36A16]"
                          : "bg-[#EAF6EE] text-[#24834A]"
                      }`}
                    >
                      {activeSes ? "Occupied" : "Free"}
                    </span>
                  </div>
                  <p className="mt-1 text-muted">
                    {t.label} · {t.capacity} seats
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyQr(t.tableCode)}
                      className="flex-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-semibold text-ink hover:bg-subtle"
                    >
                      Copy QR Link
                    </button>
                    <a
                      href={`https://mfc.grkone.in/qr/${encodeURIComponent(branchSlug)}?table=${encodeURIComponent(t.tableCode)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-semibold text-brand hover:bg-subtle"
                    >
                      Preview
                    </a>
                  </div>
                  {activeSes ? (
                    <button
                      type="button"
                      onClick={() => void handleCloseSession(activeSes.id)}
                      className="mt-3 w-full rounded-lg bg-error px-3 py-1.5 font-semibold text-white"
                    >
                      Close Session
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleOpenSession(t)}
                      className="mt-3 w-full rounded-lg bg-brand px-3 py-1.5 font-semibold text-white"
                    >
                      Open Session
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>

      <ReservationsQueueCard
        branchId={branchId}
        tables={tables}
        onSessionChanged={loadAll}
      />
    </div>
  );
}
