"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarClock,
  History,
  MapPin,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import { apiFetch, type Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import {
  formatReservationStatusLabel,
  reservationStatusBadgeClass,
  type AdminReservation,
  type DiningTable,
  type ReservationAuditLog,
} from "./tableTypes";

interface TablesReservationsPanelProps {
  reservations: AdminReservation[];
  tables: DiningTable[];
  branches: Branch[];
  isAllBranchesView: boolean;
  loading: boolean;
  error: string;
  onRetry: () => void;
  canManageReservations: boolean;
  onNewReservation: () => void;
  onChanged: (reservation: AdminReservation, action: string) => void;
  onNotify: (msg: string) => void;
}

const FILTER_TABS = [
  { id: "ALL", label: "All" },
  { id: "PENDING", label: "Pending" },
  { id: "CONFIRMED", label: "Confirmed" },
  { id: "CHECKED_IN", label: "Checked In" },
  { id: "COMPLETED", label: "Completed" },
  { id: "CANCELLED", label: "Cancelled" },
  { id: "REJECTED", label: "Rejected" },
] as const;

export function TablesReservationsPanel({
  reservations,
  tables,
  branches,
  isAllBranchesView,
  loading,
  error,
  onRetry,
  canManageReservations,
  onNewReservation,
  onChanged,
  onNotify,
}: TablesReservationsPanelProps) {
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [tablePickById, setTablePickById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<AdminReservation | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rescheduleTarget, setRescheduleTarget] = useState<AdminReservation | null>(null);
  const [rescheduleStart, setRescheduleStart] = useState("");
  const [rescheduleDuration, setRescheduleDuration] = useState("90");
  const [actionError, setActionError] = useState("");

  const [auditTarget, setAuditTarget] = useState<AdminReservation | null>(null);
  const [auditLogs, setAuditLogs] = useState<ReservationAuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.referenceCode.toLowerCase().includes(q) ||
        (r.customerName || "").toLowerCase().includes(q) ||
        (r.guestName || "").toLowerCase().includes(q) ||
        (r.tableCode || "").toLowerCase().includes(q)
      );
    });
  }, [reservations, statusFilter, search]);

  const runAction = async (
    r: AdminReservation,
    action: string,
    extra: Record<string, unknown> = {}
  ): Promise<boolean> => {
    setBusyId(r.id);
    setActionError("");
    try {
      const res = await apiFetch<{ reservation: AdminReservation }>(
        `/admin/v1/branches/${encodeURIComponent(r.branchId)}/reservations/${encodeURIComponent(r.id)}/action`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...extra }),
        }
      );
      onNotify(`Reservation ${r.referenceCode}: ${action.replaceAll("_", " ")}.`);
      onChanged(
        { ...res.reservation, branchId: res.reservation.branchId || r.branchId },
        action
      );
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Reservation action failed.";
      setActionError(msg);
      onNotify(msg);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const openAudit = async (r: AdminReservation) => {
    setAuditTarget(r);
    setAuditLogs([]);
    setAuditLoading(true);
    try {
      const res = await apiFetch<{ logs: ReservationAuditLog[] }>(
        `/admin/v1/branches/${encodeURIComponent(r.branchId)}/reservations/${encodeURIComponent(r.id)}/audit-logs`
      );
      setAuditLogs(res.logs || []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not load audit history.");
    } finally {
      setAuditLoading(false);
    }
  };

  const openReschedule = (r: AdminReservation) => {
    const d = new Date(r.reservationStart);
    const pad = (n: number) => String(n).padStart(2, "0");
    setRescheduleStart(
      Number.isNaN(d.getTime())
        ? ""
        : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    );
    setRescheduleDuration("90");
    setActionError("");
    setRescheduleTarget(r);
  };

  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-[0_1px_6px_rgba(28,31,38,0.03)] sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <CalendarClock className="h-4 w-4" aria-hidden={true} />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight text-ink">
              Reservations Queue ({filtered.length})
            </h2>
            <p className="text-xs text-muted">
              Approve, reject, assign tables, reschedule, check in to live sessions, or mark no-show.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 items-center rounded-full border border-border bg-page px-3">
            <Search className="mr-1.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search guest or code…"
              aria-label="Search reservations"
              className="w-36 bg-transparent text-xs text-ink outline-none placeholder:text-muted/80"
            />
          </div>

          {canManageReservations && (
            <button
              type="button"
              onClick={onNewReservation}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden={true} />
              New Reservation
            </button>
          )}
        </div>
      </div>

      {/* Status filter pills */}
      <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto border-b border-border/70 pb-3 no-scrollbar">
        {FILTER_TABS.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setStatusFilter(tab.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                active
                  ? "bg-ink text-white"
                  : "bg-subtle/80 text-muted hover:bg-subtle hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="mt-3">
        {loading ? (
          <DashboardSkeleton lines={4} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={onRetry} />
        ) : filtered.length === 0 ? (
          <DashboardEmptyState
            title="No reservations found"
            description="Incoming online and walk-in bookings matching your filters appear here."
          />
        ) : (
          <div className="divide-y divide-border/80 text-xs">
            {filtered.map((r) => {
              const chosenTable = tablePickById[r.id] ?? r.tableId ?? "";
              const eligibleTables = tables.filter(
                (t) =>
                  t.branchId === r.branchId &&
                  t.active &&
                  t.capacity >= r.guestCount
              );
              const busy = busyId === r.id;

              return (
                <div
                  key={r.id}
                  className="flex flex-col justify-between gap-3 py-3.5 xl:flex-row xl:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-ink">
                        {r.referenceCode}
                      </span>
                      {isAllBranchesView && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-page px-2 py-0.5 text-[10px] font-semibold text-ink">
                          <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden="true" />
                          {getBranchLabel(branches, r.branchId)}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${reservationStatusBadgeClass(r.status)}`}
                      >
                        {formatReservationStatusLabel(r.status)}
                      </span>
                      {r.source === "staff" && (
                        <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold text-muted">
                          Walk-in / Staff
                        </span>
                      )}
                    </div>

                    <p className="text-ink">
                      <span className="font-semibold">
                        {r.customerName || r.guestName || r.customerEmail || "Guest"}
                      </span>
                      {r.guestPhone ? ` · ${r.guestPhone}` : ""} ·{" "}
                      <span className="tabular-nums">{r.guestCount} guests</span>
                      {r.tableCode ? ` · Table ${r.tableCode}` : " · Unassigned"}
                    </p>

                    <p className="text-[11px] tabular-nums text-muted">
                      {new Date(r.reservationStart).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                      {r.notes ? ` · “${r.notes}”` : ""}
                      {r.decisionReason ? ` · Note: ${r.decisionReason}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {canManageReservations &&
                      (r.status === "PENDING" || r.status === "CONFIRMED") && (
                        <select
                          aria-label={`Assign table for ${r.referenceCode}`}
                          value={chosenTable}
                          onChange={(e) =>
                            setTablePickById((prev) => ({
                              ...prev,
                              [r.id]: e.target.value,
                            }))
                          }
                          className="h-8 rounded-full border border-border bg-page px-3 text-[11px] text-ink"
                        >
                          <option value="">Select table…</option>
                          {eligibleTables.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.tableCode} ({t.capacity} seats)
                            </option>
                          ))}
                        </select>
                      )}

                    {canManageReservations && r.status === "PENDING" && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(r, "approve", {
                              ...(chosenTable ? { tableId: chosenTable } : {}),
                            })
                          }
                          className="h-8 rounded-full bg-brand px-3 text-[11px] font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setRejectReason("");
                            setActionError("");
                            setRejectTarget(r);
                          }}
                          className="h-8 rounded-full border border-[#F3C8CD] bg-white px-3 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FCECED] disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {canManageReservations && r.status === "CONFIRMED" && (
                      <>
                        <button
                          type="button"
                          disabled={busy || !chosenTable}
                          title={!chosenTable ? "Select a table first" : undefined}
                          onClick={() =>
                            void runAction(r, "check_in", { tableId: chosenTable })
                          }
                          className="h-8 rounded-full bg-success px-3 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-45"
                        >
                          Check In
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openReschedule(r)}
                          className="h-8 rounded-full border border-border bg-white px-3 text-[11px] font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(r, "no_show", {
                              reason: "Guest did not arrive",
                            })
                          }
                          className="h-8 rounded-full border border-border bg-white px-3 text-[11px] font-semibold text-muted hover:text-ink disabled:opacity-50"
                        >
                          No-Show
                        </button>
                      </>
                    )}

                    {canManageReservations && r.status === "CHECKED_IN" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction(r, "complete")}
                        className="h-8 rounded-full bg-brand px-3 text-[11px] font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                      >
                        Complete
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void openAudit(r)}
                      aria-label={`View audit history for ${r.referenceCode}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-white px-2.5 text-[11px] font-semibold text-ink hover:bg-subtle"
                    >
                      <History className="h-3 w-3 text-muted" aria-hidden="true" />
                      Log
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-resv-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={() => setRejectTarget(null)} />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rejectReason.trim()) {
                setActionError("Please enter a rejection reason.");
                return;
              }
              const ok = await runAction(rejectTarget, "reject", {
                reason: rejectReason.trim(),
              });
              if (ok) setRejectTarget(null);
            }}
            className="relative z-10 w-full max-w-sm rounded-2xl border border-border bg-white p-5 shadow-2xl"
          >
            <h3 id="reject-resv-title" className="text-base font-bold text-ink">
              Reject {rejectTarget.referenceCode}
            </h3>
            <p className="mt-1 text-xs text-muted">
              Provide a brief reason stored in the reservation audit log.
            </p>
            {actionError && (
              <p className="mt-2 rounded-lg bg-[#FCECED] px-2.5 py-1.5 text-xs text-[#991B1B]">
                {actionError}
              </p>
            )}
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Fully booked at requested time"
              className="mt-3 w-full rounded-xl border border-border bg-page px-3 py-2 text-xs text-ink outline-none focus:border-brand"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rejectTarget.id}
                className="rounded-full bg-[#991B1B] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Reject Reservation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reschedule-resv-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={() => setRescheduleTarget(null)} />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const d = new Date(rescheduleStart);
              if (Number.isNaN(d.getTime())) {
                setActionError("Enter a valid date and time.");
                return;
              }
              const ok = await runAction(rescheduleTarget, "reschedule", {
                reservationStart: d.toISOString(),
                durationMinutes: Number(rescheduleDuration),
              });
              if (ok) setRescheduleTarget(null);
            }}
            className="relative z-10 w-full max-w-sm rounded-2xl border border-border bg-white p-5 shadow-2xl"
          >
            <h3 id="reschedule-resv-title" className="text-base font-bold text-ink">
              Reschedule {rescheduleTarget.referenceCode}
            </h3>
            {actionError && (
              <p className="mt-2 rounded-lg bg-[#FCECED] px-2.5 py-1.5 text-xs text-[#991B1B]">
                {actionError}
              </p>
            )}
            <div className="mt-3 space-y-3 text-xs">
              <label className="block">
                <span className="font-semibold text-ink">New Date &amp; Time *</span>
                <input
                  required
                  type="datetime-local"
                  value={rescheduleStart}
                  onChange={(e) => setRescheduleStart(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-page px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-ink">Duration</span>
                <select
                  value={rescheduleDuration}
                  onChange={(e) => setRescheduleDuration(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-page px-3 py-2 text-sm text-ink"
                >
                  <option value="60">60 min</option>
                  <option value="90">90 min</option>
                  <option value="120">120 min</option>
                  <option value="180">180 min</option>
                </select>
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rescheduleTarget.id}
                className="rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Save New Time
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Audit History Modal */}
      {auditTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resv-audit-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={() => setAuditTarget(null)} />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 id="resv-audit-title" className="text-base font-bold text-ink">
                  Audit Log · {auditTarget.referenceCode}
                </h3>
                <p className="text-xs text-muted">Immutable append-only reservation history.</p>
              </div>
              <button
                type="button"
                aria-label="Close audit log"
                onClick={() => setAuditTarget(null)}
                className="rounded-full p-1.5 text-muted hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-[55vh] overflow-y-auto text-xs">
              {auditLoading ? (
                <p className="py-6 text-center text-muted">Loading audit history…</p>
              ) : auditLogs.length === 0 ? (
                <p className="py-6 text-center text-muted">No audit entries found.</p>
              ) : (
                <ol className="space-y-3 border-l-2 border-border pl-4">
                  {auditLogs.map((log) => (
                    <li key={log.id} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand"
                      />
                      <p className="font-semibold text-ink">
                        {log.action.replaceAll("_", " ")}{" "}
                        <span className="font-normal text-muted">
                          ({log.previousStatus ? `${log.previousStatus} → ` : ""}
                          {log.newStatus})
                        </span>
                      </p>
                      <p className="text-[11px] text-muted">
                        {log.actorLabel || log.actorType} ·{" "}
                        {new Date(log.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                      {log.reason && (
                        <p className="text-[11px] italic text-ink/80">“{log.reason}”</p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
