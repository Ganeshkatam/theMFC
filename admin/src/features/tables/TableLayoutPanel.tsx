"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Ban,
  CheckCircle2,
  LayoutGrid,
  MapPin,
  Pencil,
  Plus,
} from "lucide-react";
import {
  DashboardEmptyState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import type { Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import {
  TABLE_STATUS_META,
  type DerivedTableState,
  type DiningTable,
} from "./tableTypes";

interface TableLayoutPanelProps {
  tableStates: DerivedTableState[];
  branches: Branch[];
  isAllBranchesView: boolean;
  loading: boolean;
  canManageTables: boolean;
  onAddTable: () => void;
  onEditTable: (table: DiningTable) => void;
  onToggleAvailability: (table: DiningTable, nextAvailable: boolean) => Promise<void>;
  onToggleActive: (table: DiningTable, nextActive: boolean) => Promise<void>;
  onReorder: (table: DiningTable, newOrder: number) => Promise<void>;
}

export function TableLayoutPanel({
  tableStates,
  branches,
  isAllBranchesView,
  loading,
  canManageTables,
  onAddTable,
  onEditTable,
  onToggleAvailability,
  onToggleActive,
  onReorder,
}: TableLayoutPanelProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const groupedBySection = useMemo(() => {
    const groups = new Map<string, DerivedTableState[]>();
    for (const st of tableStates) {
      const section = st.table.section || "Main Floor";
      const list = groups.get(section) ?? [];
      list.push(st);
      groups.set(section, list);
    }
    return [...groups.entries()];
  }, [tableStates]);

  const runBusy = async (table: DiningTable, fn: () => Promise<void>) => {
    const key = `${table.branchId}:${table.id}`;
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-[0_1px_6px_rgba(28,31,38,0.03)] sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <LayoutGrid className="h-4 w-4" aria-hidden={true} />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight text-ink">
              Table Layout &amp; Sections
            </h2>
            <p className="text-xs text-muted">
              Configure table codes, capacities, floor sections, display ordering, and service status.
            </p>
          </div>
        </div>

        {canManageTables && (
          <button
            type="button"
            onClick={onAddTable}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden={true} />
            Add Table
          </button>
        )}
      </div>

      <div className="mt-4">
        {loading ? (
          <DashboardSkeleton lines={4} />
        ) : tableStates.length === 0 ? (
          <DashboardEmptyState
            title="No dining tables configured"
            description="Create dining tables to arrange your floor sections and ordering."
          />
        ) : (
          <div className="space-y-5">
            {groupedBySection.map(([sectionName, sectionItems]) => (
              <div key={sectionName} className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-border/80 pb-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                    {sectionName}
                  </h3>
                  <span className="text-[11px] font-medium tabular-nums text-muted">
                    {sectionItems.length} {sectionItems.length === 1 ? "table" : "tables"}
                  </span>
                </div>

                <div className="divide-y divide-border/70 rounded-xl border border-border">
                  {sectionItems.map((st, idx) => {
                    const { table, activeSession } = st;
                    const meta = TABLE_STATUS_META[st.status];
                    const key = `${table.branchId}:${table.id}`;
                    const busy = busyKey === key;
                    const curOrder = table.floorOrder ?? idx * 10;

                    return (
                      <div
                        key={key}
                        className="flex flex-col justify-between gap-2.5 px-3.5 py-3 text-xs sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="inline-flex rounded-lg bg-page px-2.5 py-1 text-xs font-extrabold text-ink">
                            {table.tableCode}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-ink">
                              {table.label}{" "}
                              <span className="font-normal text-muted">
                                · {table.capacity} seats · Order #{table.floorOrder ?? 0}
                              </span>
                            </p>
                            {isAllBranchesView && (
                              <p className="flex items-center gap-1 text-[11px] text-muted">
                                <MapPin className="h-3 w-3 text-brand" aria-hidden="true" />
                                {getBranchLabel(branches, table.branchId)}
                              </p>
                            )}
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.pillClass}`}
                          >
                            {!table.active ? "Inactive" : meta.label}
                          </span>
                        </div>

                        {canManageTables && (
                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Move ${table.tableCode} up`}
                              disabled={busy || curOrder <= 0}
                              onClick={() =>
                                void runBusy(table, () =>
                                  onReorder(table, Math.max(0, curOrder - 1))
                                )
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-ink transition hover:bg-subtle disabled:opacity-40"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${table.tableCode} down`}
                              disabled={busy}
                              onClick={() =>
                                void runBusy(table, () => onReorder(table, curOrder + 1))
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-ink transition hover:bg-subtle disabled:opacity-40"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditTable(table)}
                              className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-white px-3 font-semibold text-ink transition hover:bg-subtle"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={busy || Boolean(activeSession)}
                              title={
                                activeSession
                                  ? "Close the active session first"
                                  : undefined
                              }
                              onClick={() =>
                                void runBusy(table, () =>
                                  onToggleAvailability(table, !table.available)
                                )
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-white px-3 font-semibold text-ink transition hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {table.available ? (
                                <>
                                  <Ban className="h-3 w-3 text-[#991B1B]" aria-hidden="true" />
                                  Out of Service
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3 w-3 text-success" aria-hidden="true" />
                                  Restore
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={busy || Boolean(activeSession)}
                              onClick={() =>
                                void runBusy(table, () =>
                                  onToggleActive(table, !table.active)
                                )
                              }
                              className={`h-8 rounded-full border px-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                table.active
                                  ? "border-[#F3C8CD] bg-white text-[#991B1B] hover:bg-[#FCECED]"
                                  : "border-[#C9E7D4] bg-[#EAF6EE] text-success hover:brightness-95"
                              }`}
                            >
                              {table.active ? "Deactivate" : "Reactivate"}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
