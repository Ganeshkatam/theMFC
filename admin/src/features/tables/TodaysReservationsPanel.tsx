"use client";

import React from "react";
import {
  ArrowRight,
  CalendarPlus,
  CalendarRange,
  Play,
  Plus,
  Zap,
} from "lucide-react";
import type { Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import {
  formatReservationStatusLabel,
  formatTimeShort,
  reservationStatusBadgeClass,
  type AdminReservation,
} from "./tableTypes";

interface TodaysReservationsPanelProps {
  reservations: AdminReservation[];
  branches: Branch[];
  isAllBranchesView: boolean;
  loading: boolean;
  onViewAll: () => void;
  onSelectReservation: (r: AdminReservation) => void;
  canManageTables: boolean;
  canManageReservations: boolean;
  canManageSessions: boolean;
  onAddTable: () => void;
  onNewReservation: () => void;
  onStartSession: () => void;
}

export function TodaysReservationsPanel({
  reservations,
  branches,
  isAllBranchesView,
  loading,
  onViewAll,
  onSelectReservation,
  canManageTables,
  canManageReservations,
  canManageSessions,
  onAddTable,
  onNewReservation,
  onStartSession,
}: TodaysReservationsPanelProps) {
  const preview = reservations.slice(0, 5);

  return (
    <div className="flex flex-col gap-4">
      {/* Today's Reservations Card */}
      <section className="rounded-2xl border border-border bg-white p-4 shadow-[0_1px_6px_rgba(28,31,38,0.03)] sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <CalendarRange className="h-4 w-4" aria-hidden={true} />
            </span>
            <h2 className="text-base font-bold tracking-tight text-ink">
              Today&apos;s Reservations
            </h2>
          </div>

          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 px-1 text-xs font-semibold text-brand transition hover:opacity-80"
          >
            View All
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3.5 space-y-2">
          {loading ? (
            <div className="space-y-2 py-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-10 animate-pulse rounded-xl bg-subtle/80"
                />
              ))}
            </div>
          ) : preview.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-[#FCF9F6] px-4 py-6 text-center">
              <p className="text-xs font-semibold text-ink">
                No reservations for today
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                Walk-in and online bookings scheduled today appear here.
              </p>
            </div>
          ) : (
            preview.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectReservation(r)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-border/70 bg-[#FCF9F6] px-3 py-2 text-left transition hover:border-brand/40 hover:bg-brand-soft/30"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="shrink-0 rounded-lg bg-[#FDF3E7] px-2 py-1 text-[11px] font-bold tabular-nums text-[#9E5705]">
                    {formatTimeShort(r.reservationStart)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-ink">
                      {r.tableCode ? `${r.tableCode} · ` : ""}
                      {r.guestCount} {r.guestCount === 1 ? "Seat" : "Seats"}
                    </p>
                    <p className="truncate text-[10px] text-muted">
                      {r.customerName || r.guestName || r.referenceCode}
                      {isAllBranchesView ? ` · ${getBranchLabel(branches, r.branchId)}` : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${reservationStatusBadgeClass(r.status)}`}
                >
                  {formatReservationStatusLabel(r.status)}
                </span>
              </button>
            ))
          )}
        </div>
      </section>

      {/* Quick Actions Card */}
      <section className="rounded-2xl border border-border bg-white p-4 shadow-[0_1px_6px_rgba(28,31,38,0.03)] sm:p-5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Zap className="h-4 w-4" aria-hidden={true} />
          </span>
          <h2 className="text-base font-bold tracking-tight text-ink">
            Quick Actions
          </h2>
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!canManageTables}
            onClick={onAddTable}
            className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border border-brand/40 bg-brand-soft/45 px-2 py-2.5 text-center text-[11px] font-semibold text-brand transition hover:bg-brand hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Table</span>
          </button>

          <button
            type="button"
            disabled={!canManageReservations}
            onClick={onNewReservation}
            className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-[#FCF9F6] px-2 py-2.5 text-center text-[11px] font-semibold text-ink transition hover:border-brand/40 hover:bg-brand-soft/40 hover:text-brand disabled:cursor-not-allowed disabled:opacity-45"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            <span>New Reservation</span>
          </button>

          <button
            type="button"
            disabled={!canManageSessions}
            onClick={onStartSession}
            className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-[#FCF9F6] px-2 py-2.5 text-center text-[11px] font-semibold text-ink transition hover:border-brand/40 hover:bg-brand-soft/40 hover:text-brand disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Start Session</span>
          </button>
        </div>
      </section>
    </div>
  );
}
