"use client";

import React from "react";
import {
  Ban,
  BookOpen,
  Calendar,
  Clock,
  MapPin,
  Plus,
} from "lucide-react";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import type { Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import {
  TABLE_STATUS_META,
  formatSessionDuration,
  formatTimeShort,
  type DerivedTableState,
  type DiningTableVisualStatus,
} from "./tableTypes";

function TableGlyph({ status, className = "" }: { status: DiningTableVisualStatus; className?: string }) {
  if (status === "out_of_service") {
    return <Ban className={`h-6 w-6 ${className}`} aria-hidden="true" />;
  }
  return (
    <svg
      viewBox="0 0 36 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-6 w-9 ${className}`}
      aria-hidden="true"
    >
      {/* Left chair */}
      <path d="M4 9v10M4 13h4v6" />
      {/* Right chair */}
      <path d="M32 9v10M32 13h-4v6" />
      {/* Table */}
      <path d="M10 8h16v3H10z" />
      <path d="M13 11v8M23 11v8" />
    </svg>
  );
}

interface DiningFloorPanelProps {
  tableStates: DerivedTableState[];
  branches: Branch[];
  isAllBranchesView: boolean;
  viewMode: "floor" | "list";
  nowMs: number;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onSelectTable: (state: DerivedTableState) => void;
  canManageTables: boolean;
  onAddTable: () => void;
}

const LEGEND_ORDER: DiningTableVisualStatus[] = [
  "available",
  "occupied",
  "reserved",
  "out_of_service",
];

export function DiningFloorPanel({
  tableStates,
  branches,
  isAllBranchesView,
  viewMode,
  nowMs,
  loading,
  error,
  onRetry,
  onSelectTable,
  canManageTables,
  onAddTable,
}: DiningFloorPanelProps) {
  return (
    <section className="flex h-full flex-col rounded-2xl border border-border bg-white p-4 shadow-[0_1px_6px_rgba(28,31,38,0.03)] sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <BookOpen className="h-4 w-4" aria-hidden={true} />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight text-ink">
              Dining Floor
            </h2>
            <p className="text-xs text-muted">
              Real-time table status and availability.
            </p>
          </div>
        </div>

        {/* Status legend */}
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-muted">
          {LEGEND_ORDER.map((s) => (
            <li key={s} className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${TABLE_STATUS_META[s].dotClass}`}
                aria-hidden="true"
              />
              <span>{TABLE_STATUS_META[s].label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 flex-1">
        {loading ? (
          <DashboardSkeleton lines={4} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={onRetry} />
        ) : tableStates.length === 0 ? (
          <DashboardEmptyState
            title="No dining tables configured"
            description="Add your first dining table to start managing floor occupancy and QR orders."
            action={
              canManageTables ? (
                <button
                  type="button"
                  onClick={onAddTable}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Table
                </button>
              ) : undefined
            }
          />
        ) : viewMode === "floor" ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {tableStates.map((st) => {
              const meta = TABLE_STATUS_META[st.status];
              const { table, activeSession, upcomingReservation } = st;
              return (
                <button
                  key={`${table.branchId}:${table.id}`}
                  type="button"
                  onClick={() => onSelectTable(st)}
                  className={`flex min-h-[124px] flex-col items-center justify-center rounded-2xl border p-3 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${meta.tileClass}`}
                >
                  <TableGlyph status={st.status} className={meta.iconClass} />
                  <span className="mt-2 text-sm font-extrabold leading-tight text-ink">
                    {table.tableCode}
                  </span>
                  <span className="mt-0.5 text-[11px] font-medium text-muted">
                    {table.capacity} {table.capacity === 1 ? "Seat" : "Seats"}
                  </span>

                  {isAllBranchesView && (
                    <span className="mt-1 inline-flex max-w-full items-center gap-0.5 truncate rounded-full bg-white/80 px-1.5 py-0.5 text-[9px] font-semibold text-muted">
                      <MapPin className="h-2.5 w-2.5 shrink-0 text-brand" aria-hidden="true" />
                      <span className="truncate">{getBranchLabel(branches, table.branchId)}</span>
                    </span>
                  )}

                  {st.status === "occupied" && activeSession && (
                    <span
                      className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${meta.pillClass}`}
                    >
                      <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                      {formatSessionDuration(activeSession.openedAt, null, nowMs)}
                    </span>
                  )}

                  {st.status === "reserved" && upcomingReservation && (
                    <span
                      className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${meta.pillClass}`}
                    >
                      <Calendar className="h-2.5 w-2.5" aria-hidden="true" />
                      {formatTimeShort(upcomingReservation.reservationStart)}
                    </span>
                  )}

                  {st.status === "out_of_service" && (
                    <span
                      className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.pillClass}`}
                    >
                      {!table.active ? "Inactive" : "Out of Service"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="py-2.5 pr-3">Table</th>
                  <th className="py-2.5 pr-3">Label / Section</th>
                  {isAllBranchesView && <th className="py-2.5 pr-3">Branch</th>}
                  <th className="py-2.5 pr-3 text-right">Seats</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {tableStates.map((st) => {
                  const meta = TABLE_STATUS_META[st.status];
                  const { table, activeSession, upcomingReservation } = st;
                  return (
                    <tr
                      key={`${table.branchId}:${table.id}`}
                      onClick={() => onSelectTable(st)}
                      className="cursor-pointer transition hover:bg-page/60"
                    >
                      <td className="py-2.5 pr-3 font-bold text-ink">
                        {table.tableCode}
                      </td>
                      <td className="py-2.5 pr-3 text-ink">
                        {table.label}
                        {table.section && (
                          <span className="ml-1.5 text-[11px] text-muted">
                            · {table.section}
                          </span>
                        )}
                      </td>
                      {isAllBranchesView && (
                        <td className="py-2.5 pr-3 text-muted">
                          {getBranchLabel(branches, table.branchId)}
                        </td>
                      )}
                      <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-ink">
                        {table.capacity}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.pillClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                          {!table.active ? "Inactive" : meta.label}
                        </span>
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-muted">
                        {st.status === "occupied" && activeSession
                          ? `${activeSession.guestCount} guests · ${formatSessionDuration(activeSession.openedAt, null, nowMs)}`
                          : st.status === "reserved" && upcomingReservation
                          ? formatTimeShort(upcomingReservation.reservationStart)
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
