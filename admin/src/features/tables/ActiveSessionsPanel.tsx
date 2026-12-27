"use client";

import React, { useState } from "react";
import { Clock, Eye, MapPin, Square, Users } from "lucide-react";
import {
  DashboardEmptyState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import type { Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import {
  formatSessionDuration,
  formatTimeShort,
  type DineInSession,
  type DiningTable,
} from "./tableTypes";

interface ActiveSessionsPanelProps {
  title?: string;
  subtitle?: string;
  sessions: DineInSession[];
  tables: DiningTable[];
  branches: Branch[];
  isAllBranchesView: boolean;
  nowMs: number;
  loading: boolean;
  canManageSessions: boolean;
  onViewSession: (session: DineInSession) => void;
  onCloseSession: (session: DineInSession) => Promise<void>;
  emptyTitle?: string;
  emptyDescription?: string;
  showClosedFilter?: boolean;
}

export function ActiveSessionsPanel({
  title = "Active Dine-In Sessions",
  subtitle = "Ongoing dine-in sessions and table occupancy.",
  sessions,
  tables,
  branches,
  isAllBranchesView,
  nowMs,
  loading,
  canManageSessions,
  onViewSession,
  onCloseSession,
  emptyTitle = "No active dine-in sessions",
  emptyDescription = "Open a session from the dining floor or check in a confirmed reservation.",
  showClosedFilter = false,
}: ActiveSessionsPanelProps) {
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "CLOSED" | "ALL">(
    showClosedFilter ? "OPEN" : "OPEN"
  );
  const [confirmClose, setConfirmClose] = useState<DineInSession | null>(null);
  const [closingId, setClosingId] = useState<string | null>(null);

  const tableMap = new Map(tables.map((t) => [`${t.branchId}:${t.id}`, t]));
  const visible = showClosedFilter
    ? sessions.filter((s) => (statusFilter === "ALL" ? true : s.status === statusFilter))
    : sessions.filter((s) => s.status === "OPEN");

  const confirmAndClose = async () => {
    if (!confirmClose) return;
    setClosingId(confirmClose.id);
    try {
      await onCloseSession(confirmClose);
      setConfirmClose(null);
    } finally {
      setClosingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-[0_1px_6px_rgba(28,31,38,0.03)] sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Users className="h-4 w-4" aria-hidden={true} />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight text-ink">{title}</h2>
            <p className="text-xs text-muted">{subtitle}</p>
          </div>
        </div>

        {showClosedFilter && (
          <div className="flex items-center gap-1 rounded-full border border-border bg-page p-0.5 text-xs">
            {(["OPEN", "CLOSED", "ALL"] as const).map((st) => (
              <button
                key={st}
                type="button"
                aria-pressed={statusFilter === st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3 py-1 font-semibold transition ${
                  statusFilter === st
                    ? "bg-brand text-white"
                    : "text-muted hover:text-ink"
                }`}
              >
                {st === "OPEN" ? "Open" : st === "CLOSED" ? "Closed" : "All"}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4">
        {loading ? (
          <DashboardSkeleton lines={3} />
        ) : visible.length === 0 ? (
          <DashboardEmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          <>
            {/* Tablet & Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="rounded-xl bg-[#FCF6F0] text-[11px] font-semibold uppercase tracking-wide text-muted">
                    <th className="rounded-l-xl px-2.5 py-2.5">Table</th>
                    <th className="px-2.5 py-2.5">Started At</th>
                    <th className="px-2.5 py-2.5">Duration</th>
                    <th className="px-2.5 py-2.5">Guests</th>
                    <th className="px-2.5 py-2.5">Status</th>
                    <th className="rounded-r-xl px-2.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {visible.map((s) => {
                    const tbl = tableMap.get(`${s.branchId}:${s.tableId}`);
                    const isOpen = s.status === "OPEN";
                    return (
                      <tr key={s.id} className="transition hover:bg-page/45">
                        <td className="px-2.5 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                isOpen
                                  ? "bg-[#FADCE0] text-[#991B1B]"
                                  : "bg-subtle text-ink"
                              }`}
                            >
                              {tbl?.tableCode || s.tableId}
                            </span>
                            {isAllBranchesView && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] text-muted">
                                <MapPin className="h-3 w-3 shrink-0 text-brand" aria-hidden="true" />
                                {getBranchLabel(branches, s.branchId)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-3 tabular-nums text-ink">
                          {formatTimeShort(s.openedAt)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-3 font-medium tabular-nums text-ink">
                          {formatSessionDuration(s.openedAt, s.closedAt, nowMs)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-3 tabular-nums text-ink">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                            {s.guestCount}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isOpen
                                ? "bg-[#FADCE0] text-[#991B1B]"
                                : "bg-subtle text-muted"
                            }`}
                          >
                            {isOpen ? "Occupied" : "Closed"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewSession(s)}
                              className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:bg-subtle"
                            >
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              Orders
                            </button>
                            {isOpen && canManageSessions && (
                              <button
                                type="button"
                                onClick={() => setConfirmClose(s)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#F3C8CD] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] transition hover:bg-[#FCECED]"
                              >
                                <Square className="h-2.5 w-2.5" aria-hidden="true" />
                                Close
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked session cards */}
            <div className="divide-y divide-border/80 md:hidden">
              {visible.map((s) => {
                const tbl = tableMap.get(`${s.branchId}:${s.tableId}`);
                const isOpen = s.status === "OPEN";
                return (
                  <div key={s.id} className="space-y-2 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isOpen
                              ? "bg-[#FADCE0] text-[#991B1B]"
                              : "bg-subtle text-ink"
                          }`}
                        >
                          {tbl?.tableCode || s.tableId}
                        </span>
                        {isAllBranchesView && (
                          <span className="text-[11px] text-muted">
                            {getBranchLabel(branches, s.branchId)}
                          </span>
                        )}
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isOpen
                            ? "bg-[#FADCE0] text-[#991B1B]"
                            : "bg-subtle text-muted"
                        }`}
                      >
                        {isOpen ? "Occupied" : "Closed"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted tabular-nums">
                      <span>Started {formatTimeShort(s.openedAt)}</span>
                      <span className="inline-flex items-center gap-1 text-ink font-medium">
                        <Clock className="h-3 w-3 text-muted" aria-hidden="true" />
                        {formatSessionDuration(s.openedAt, s.closedAt, nowMs)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3 text-muted" aria-hidden="true" />
                        {s.guestCount}
                      </span>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onViewSession(s)}
                        className="rounded-full border border-border bg-white px-3 py-1 text-[11px] font-semibold text-ink"
                      >
                        View Orders
                      </button>
                      {isOpen && canManageSessions && (
                        <button
                          type="button"
                          onClick={() => setConfirmClose(s)}
                          className="rounded-full border border-[#F3C8CD] bg-white px-3 py-1 text-[11px] font-semibold text-[#991B1B]"
                        >
                          Close Session
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Confirm close session modal */}
      {confirmClose && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="close-session-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setConfirmClose(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-border bg-white p-5 shadow-2xl">
            <h3 id="close-session-title" className="text-base font-bold text-ink">
              Close dine-in session?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Table{" "}
              <strong className="text-ink">
                {tableMap.get(`${confirmClose.branchId}:${confirmClose.tableId}`)
                  ?.tableCode || confirmClose.tableId}
              </strong>{" "}
              will be released for new guests and QR ordering on this session will stop.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClose(null)}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={closingId === confirmClose.id}
                onClick={() => void confirmAndClose()}
                className="rounded-full bg-error px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {closingId === confirmClose.id ? "Closing…" : "Close Session"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
