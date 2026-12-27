"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MapPin, RefreshCw } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";
import { getBranchLabel, mergeBranchResults } from "@/lib/branchScope";

interface ReservationTableRef {
  id: string;
  branchId: string;
  tableCode: string;
  label: string;
  capacity: number;
  active: boolean;
}

interface AdminReservation {
  id: string;
  branchId: string;
  referenceCode: string;
  customerName?: string;
  customerEmail?: string;
  tableId: string | null;
  tableCode?: string;
  dineInSessionId: string | null;
  guestCount: number;
  reservationStart: string;
  reservationEnd: string;
  status: string;
  notes: string | null;
  decisionReason: string | null;
}

export function ReservationsQueueCard({
  branchIds,
  tables,
  onSessionChanged,
}: {
  branchIds: string[];
  tables: ReservationTableRef[];
  onSessionChanged: () => Promise<void>;
}) {
  const { branches, setStatusMsg } = useAdmin();
  const isAllBranchesView = branchIds.length > 1;
  const [reservations, setReservations] = useState<AdminReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [partialWarning, setPartialWarning] = useState("");
  const [tablePickById, setTablePickById] = useState<Record<string, string>>({});
  const hasLoadedRef = React.useRef(false);
  const scopeKey = branchIds.join("|");

  useEffect(() => {
    hasLoadedRef.current = false;
  }, [scopeKey]);

  const loadReservations = useCallback(async () => {
    if (branchIds.length === 0) {
      setReservations([]);
      setPartialWarning("");
      setLoading(false);
      return;
    }
    if (!hasLoadedRef.current) {
      setLoading(true);
      setError("");
      setPartialWarning("");
    }
    try {
      const settled = await Promise.allSettled(
        branchIds.map(async (bId) => {
          const data = await apiFetch<{ reservations: AdminReservation[] }>(
            `/admin/v1/branches/${encodeURIComponent(bId)}/reservations`
          );
          return (data.reservations || []).map((r) => ({ ...r, branchId: r.branchId || bId }));
        })
      );
      const merged = mergeBranchResults(branchIds, settled, "Failed to load reservations.");
      if (merged.failedBranchIds.length === branchIds.length) {
        if (!hasLoadedRef.current) {
          setReservations([]);
          setError(merged.firstError || "Failed to load reservations.");
        }
      } else {
        const sorted = [...merged.items].sort(
          (a, b) => new Date(a.reservationStart).getTime() - new Date(b.reservationStart).getTime()
        );
        setReservations(sorted);
        setError("");
        hasLoadedRef.current = true;
        if (merged.failedBranchIds.length > 0) {
          const names = merged.failedBranchIds.map((id) => getBranchLabel(branches, id)).join(", ");
          setPartialWarning(`Could not load reservations for: ${names}.`);
        } else {
          setPartialWarning("");
        }
      }
    } catch (err) {
      if (!hasLoadedRef.current) {
        setError(err instanceof Error ? err.message : "Failed to load reservations.");
      }
    } finally {
      setLoading(false);
    }
  }, [branchIds, branches]);

  useEffect(() => {
    void loadReservations();
  }, [loadReservations]);

  const runAction = async (
    r: AdminReservation,
    action: string,
    extra: Record<string, unknown> = {}
  ) => {
    try {
      const res = await apiFetch<{ reservation: AdminReservation }>(
        `/admin/v1/branches/${encodeURIComponent(r.branchId)}/reservations/${encodeURIComponent(r.id)}/action`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...extra }),
        }
      );
      setReservations((prev) =>
        prev.map((row) =>
          row.id === r.id ? { ...res.reservation, branchId: res.reservation.branchId || r.branchId } : row
        )
      );
      setStatusMsg(`Reservation ${r.referenceCode}: ${action.replace("_", " ")}.`);
      if (action === "check_in") {
        await onSessionChanged();
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Reservation action failed.");
    }
  };

  return (
    <SurfaceCard>
      <WidgetHeader
        title={`Reservations (${reservations.length})`}
        subtitle="Approve, assign tables, check in to open dine-in sessions, complete, or mark no-show."
        action={
          <button
            type="button"
            onClick={() => void loadReservations()}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {partialWarning && (
        <div className="mb-4 rounded-xl border border-[#F3D9B1] bg-[#FDF3E7] px-3.5 py-2 text-xs font-medium text-[#9e5705]">
          {partialWarning}
        </div>
      )}

      {loading ? (
        <DashboardSkeleton lines={3} />
      ) : error ? (
        <DashboardErrorState message={error} onRetry={() => void loadReservations()} />
      ) : reservations.length === 0 ? (
        <DashboardEmptyState
          title="No reservations"
          description="Incoming customer table reservations will appear here."
        />
      ) : (
        <div className="divide-y divide-border text-xs">
          {reservations.map((r) => {
            const chosenTable = tablePickById[r.id] ?? r.tableId ?? "";
            const eligibleTables = tables.filter(
              (t) => t.branchId === r.branchId && t.active && t.capacity >= r.guestCount
            );
            return (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-ink">
                    <span className="font-mono">{r.referenceCode}</span>
                    {isAllBranchesView && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-border bg-page px-2 py-0.5 text-[10px] font-semibold text-ink">
                        <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden="true" />
                        {getBranchLabel(branches, r.branchId)}
                      </span>
                    )}{" "}
                    · {r.customerName || r.customerEmail || "Customer"} · {r.guestCount} guests
                    <span className="ml-2 rounded-full bg-subtle px-2 py-0.5 text-[10px] font-bold">
                      {r.status}
                    </span>
                  </p>
                  <p className="text-muted">
                    {new Date(r.reservationStart).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                    {r.tableCode ? ` · Table ${r.tableCode}` : ""}
                    {r.notes ? ` · “${r.notes}”` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(r.status === "PENDING" || r.status === "CONFIRMED") && (
                    <select
                      aria-label={`Assign table for ${r.referenceCode}`}
                      value={chosenTable}
                      onChange={(e) =>
                        setTablePickById((prev) => ({ ...prev, [r.id]: e.target.value }))
                      }
                      className="rounded-lg border border-border bg-page px-2 py-1 text-[11px]"
                    >
                      <option value="">Select table…</option>
                      {eligibleTables.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.tableCode} ({t.capacity} seats)
                        </option>
                      ))}
                    </select>
                  )}

                  {r.status === "PENDING" && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(r, "approve", {
                            ...(chosenTable ? { tableId: chosenTable } : {}),
                          })
                        }
                        className="rounded-lg bg-brand px-2.5 py-1 font-semibold text-white"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(r, "reject", { reason: "Unavailable at requested time" })
                        }
                        className="rounded-lg border border-border px-2.5 py-1 font-semibold text-[#991B1B]"
                      >
                        Reject
                      </button>
                    </>
                  )}

                  {r.status === "CONFIRMED" && (
                    <>
                      <button
                        type="button"
                        disabled={!chosenTable}
                        onClick={() => void runAction(r, "check_in", { tableId: chosenTable })}
                        className="rounded-lg bg-[#16A34A] px-2.5 py-1 font-semibold text-white disabled:opacity-45"
                      >
                        Check In
                      </button>
                      <button
                        type="button"
                        onClick={() => void runAction(r, "no_show", { reason: "Guest did not arrive" })}
                        className="rounded-lg border border-border px-2.5 py-1 font-semibold text-muted"
                      >
                        No-Show
                      </button>
                    </>
                  )}

                  {r.status === "CHECKED_IN" && (
                    <button
                      type="button"
                      onClick={() => void runAction(r, "complete")}
                      className="rounded-lg bg-brand px-2.5 py-1 font-semibold text-white"
                    >
                      Complete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SurfaceCard>
  );
}
