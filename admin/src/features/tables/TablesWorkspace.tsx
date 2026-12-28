"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LayoutGrid, List, MapPin, RefreshCw } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { ActiveSessionsPanel } from "@/features/tables/ActiveSessionsPanel";
import { DiningFloorPanel } from "@/features/tables/DiningFloorPanel";
import { NewReservationModal } from "@/features/tables/NewReservationModal";
import { SessionDetailModal } from "@/features/tables/SessionDetailModal";
import { StartSessionModal } from "@/features/tables/StartSessionModal";
import { TableDetailModal } from "@/features/tables/TableDetailModal";
import { TableFormModal } from "@/features/tables/TableFormModal";
import { TableLayoutPanel } from "@/features/tables/TableLayoutPanel";
import { TablesReservationsPanel } from "@/features/tables/TablesReservationsPanel";
import { TablesSettingsPanel } from "@/features/tables/TablesSettingsPanel";
import { TablesSidebar } from "@/features/tables/TablesSidebar";
import {
  deriveTableStates,
  getTodaysReservations,
  resolveTablesPermissions,
  type AdminReservation,
  type DerivedTableState,
  type DineInSession,
  type DiningTable,
  type TablesSectionId,
} from "@/features/tables/tableTypes";
import { TodaysReservationsPanel } from "@/features/tables/TodaysReservationsPanel";
import { apiFetch } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";
import { getBranchLabel, mergeBranchResults, resolveTargetBranchIds } from "@/lib/branchScope";

export function TablesWorkspace({
  initialSection = "tables",
}: {
  initialSection?: TablesSectionId;
} = {}) {
  const {
    user,
    branches,
    selectedBranchId,
    setSelectedBranchId,
    refreshBranches,
    setStatusMsg,
  } = useAdmin();

  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const permissions = useMemo(() => resolveTablesPermissions(user), [user]);
  const targetBranchIds = useMemo(
    () => resolveTargetBranchIds(selectedBranchId, branches, access.allowedBranchIds),
    [selectedBranchId, branches, access.allowedBranchIds]
  );
  const isAllBranchesView = targetBranchIds.length > 1;
  const singleBranchId = targetBranchIds.length === 1 ? targetBranchIds[0] : "";

  const [activeSection, setActiveSection] = useState<TablesSectionId>(initialSection);
  const [viewMode, setViewMode] = useState<"floor" | "list">("floor");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [tables, setTables] = useState<DiningTable[]>([]);
  const [sessions, setSessions] = useState<DineInSession[]>([]);
  const [reservations, setReservations] = useState<AdminReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [partialWarning, setPartialWarning] = useState("");
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);
  const scopeKey = targetBranchIds.join("|");

  useEffect(() => {
    hasLoadedRef.current = false;
  }, [scopeKey]);

  // Modals
  const [selectedTableState, setSelectedTableState] = useState<DerivedTableState | null>(null);
  const [tableFormOpen, setTableFormOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<DiningTable | null>(null);
  const [newResvOpen, setNewResvOpen] = useState(false);
  const [startSessionOpen, setStartSessionOpen] = useState(false);
  const [startSessionTable, setStartSessionTable] = useState<DiningTable | null>(null);
  const [detailSession, setDetailSession] = useState<DineInSession | null>(null);

  // Live duration clock tick every 30s
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const loadAll = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (targetBranchIds.length === 0) {
        setTables([]);
        setSessions([]);
        setReservations([]);
        setPartialWarning("");
        setLoading(false);
        return;
      }
      if (silent && inFlightRef.current) return;
      inFlightRef.current = true;
      const showSkeleton = !silent && !hasLoadedRef.current;
      if (showSkeleton) setLoading(true);
      else setRefreshing(true);
      if (!silent) {
        setError("");
        setPartialWarning("");
      }
      try {
        const [tSettled, sSettled, rSettled] = await Promise.all([
          Promise.allSettled(
            targetBranchIds.map(async (bId) => {
              const res = await apiFetch<{ tables: DiningTable[] }>(
                `/admin/v1/branches/${encodeURIComponent(bId)}/tables`
              );
              return (res.tables || []).map((t) => ({ ...t, branchId: t.branchId || bId }));
            })
          ),
          Promise.allSettled(
            targetBranchIds.map(async (bId) => {
              const res = await apiFetch<{ sessions: DineInSession[] }>(
                `/admin/v1/branches/${encodeURIComponent(bId)}/dine-in-sessions`
              );
              return (res.sessions || []).map((s) => ({ ...s, branchId: s.branchId || bId }));
            })
          ),
          Promise.allSettled(
            targetBranchIds.map(async (bId) => {
              const res = await apiFetch<{ reservations: AdminReservation[] }>(
                `/admin/v1/branches/${encodeURIComponent(bId)}/reservations`
              );
              return (res.reservations || []).map((r) => ({ ...r, branchId: r.branchId || bId }));
            })
          ),
        ]);

        const tMerged = mergeBranchResults(targetBranchIds, tSettled, "Failed to load dining tables.");
        const sMerged = mergeBranchResults(targetBranchIds, sSettled, "Failed to load dine-in sessions.");
        const rMerged = mergeBranchResults(targetBranchIds, rSettled, "Failed to load reservations.");

        const failedSet = new Set([
          ...tMerged.failedBranchIds,
          ...sMerged.failedBranchIds,
          ...rMerged.failedBranchIds,
        ]);

        if (
          tMerged.failedBranchIds.length === targetBranchIds.length &&
          sMerged.failedBranchIds.length === targetBranchIds.length &&
          rMerged.failedBranchIds.length === targetBranchIds.length
        ) {
          if (!silent || !hasLoadedRef.current) {
            setTables([]);
            setSessions([]);
            setReservations([]);
            setError(
              tMerged.firstError || sMerged.firstError || rMerged.firstError || "Failed to load dine-in state."
            );
          }
        } else {
          setTables(tMerged.items);
          setSessions(sMerged.items);
          setReservations(
            [...rMerged.items].sort(
              (a, b) =>
                new Date(a.reservationStart).getTime() - new Date(b.reservationStart).getTime()
            )
          );
          setError("");
          hasLoadedRef.current = true;
          if (failedSet.size > 0) {
            const names = [...failedSet].map((id) => getBranchLabel(branches, id)).join(", ");
            setPartialWarning(`Could not load full dine-in data for: ${names}.`);
          } else {
            setPartialWarning("");
          }
        }
        setNowMs(Date.now());
      } catch (err) {
        if (!silent || !hasLoadedRef.current) {
          setError(err instanceof Error ? err.message : "Failed to load dining tables.");
        }
      } finally {
        inFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [targetBranchIds, branches]
  );

  const reloadSilently = useCallback(() => loadAll({ silent: true }), [loadAll]);

  // Initial fetch + 15s silent visible-tab polling for real-time floor sync
  useEffect(() => {
    void loadAll();
    if (targetBranchIds.length === 0) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadAll({ silent: true });
    }, 15_000);
    return () => window.clearInterval(id);
  }, [loadAll, targetBranchIds]);

  const openSessions = useMemo(
    () => sessions.filter((s) => s.status === "OPEN"),
    [sessions]
  );

  const tableStates = useMemo(
    () => deriveTableStates(tables, openSessions, reservations, nowMs),
    [tables, openSessions, reservations, nowMs]
  );

  const todaysReservations = useMemo(
    () => getTodaysReservations(reservations, nowMs),
    [reservations, nowMs]
  );

  const pendingReservationsCount = useMemo(
    () => reservations.filter((r) => r.status === "PENDING").length,
    [reservations]
  );

  const sortTables = (list: DiningTable[]) =>
    [...list].sort((a, b) => {
      const orderDiff = (a.floorOrder ?? 0) - (b.floorOrder ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return a.tableCode.localeCompare(b.tableCode);
    });

  const handleCloseSession = async (session: DineInSession) => {
    try {
      const res = await apiFetch<{ session: DineInSession }>(
        `/admin/v1/branches/${encodeURIComponent(session.branchId)}/dine-in-sessions/${encodeURIComponent(session.id)}/close`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }
      );
      setSessions((prev) =>
        prev.map((row) =>
          row.id === session.id
            ? { ...row, ...res.session, branchId: res.session.branchId || session.branchId }
            : row
        )
      );
      setStatusMsg("Dine-in session closed.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not close session.");
    }
  };

  const handleToggleAvailability = async (table: DiningTable, nextAvailable: boolean) => {
    try {
      const res = await apiFetch<{ table: DiningTable }>(
        `/admin/v1/branches/${encodeURIComponent(table.branchId)}/tables/${encodeURIComponent(table.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ available: nextAvailable }),
        }
      );
      setTables((prev) =>
        prev.map((row) =>
          row.id === table.id && row.branchId === table.branchId
            ? { ...row, ...res.table, branchId: res.table.branchId || table.branchId }
            : row
        )
      );
      setStatusMsg(
        nextAvailable
          ? `Table ${table.tableCode} returned to service.`
          : `Table ${table.tableCode} marked out of service.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update table status.");
    }
  };

  const handleToggleActive = async (table: DiningTable, nextActive: boolean) => {
    try {
      const res = await apiFetch<{ table: DiningTable }>(
        `/admin/v1/branches/${encodeURIComponent(table.branchId)}/tables/${encodeURIComponent(table.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: nextActive }),
        }
      );
      setTables((prev) =>
        prev.map((row) =>
          row.id === table.id && row.branchId === table.branchId
            ? { ...row, ...res.table, branchId: res.table.branchId || table.branchId }
            : row
        )
      );
      setStatusMsg(
        nextActive
          ? `Table ${table.tableCode} reactivated.`
          : `Table ${table.tableCode} deactivated.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update table status.");
    }
  };

  const handleReorder = async (table: DiningTable, newOrder: number) => {
    try {
      const res = await apiFetch<{ table: DiningTable }>(
        `/admin/v1/branches/${encodeURIComponent(table.branchId)}/tables/${encodeURIComponent(table.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ floorOrder: newOrder }),
        }
      );
      setTables((prev) =>
        sortTables(
          prev.map((row) =>
            row.id === table.id && row.branchId === table.branchId
              ? { ...row, ...res.table, branchId: res.table.branchId || table.branchId }
              : row
          )
        )
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not reorder table.");
    }
  };

  const handleCopyQr = async (table: DiningTable) => {
    const qrUrl = `https://mfc.grkone.in/qr/${encodeURIComponent(table.branchId)}?table=${encodeURIComponent(table.tableCode)}`;
    try {
      await navigator.clipboard.writeText(qrUrl);
      setStatusMsg(`Copied QR link for Table ${table.tableCode}.`);
    } catch {
      setStatusMsg(qrUrl);
    }
  };

  const permittedBranches =
    access.allowedBranchIds === null
      ? branches
      : branches.filter((b) => access.allowedBranchIds!.includes(b.id));

  const detailSessionTable = detailSession
    ? tables.find(
        (t) => t.branchId === detailSession.branchId && t.id === detailSession.tableId
      ) ?? null
    : null;

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-5">
      {/* Dedicated Secondary Sidebar */}
      <TablesSidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        counts={{
          pendingReservations: pendingReservationsCount,
          openSessions: openSessions.length,
        }}
      />

      {/* Main Operational Workspace */}
      <div className="min-w-0 flex-1 space-y-4">
        {/* Compact Operational Header */}
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="h-11 w-1 shrink-0 rounded-full bg-brand" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
                Dine-In Operations
              </p>
              <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">
                Tables
              </h1>
              <p className="mt-0.5 text-xs text-muted">
                Manage tables, sessions and reservations for dine-in service.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {access.isOwner && (
              <CustomSelect
                ariaLabel="Filter tables by branch"
                value={selectedBranchId || "all"}
                onChange={(val) => setSelectedBranchId(val === "all" ? null : val)}
                icon={<MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />}
                options={[
                  { value: "all", label: "All branches" },
                  ...permittedBranches.map((b) => ({
                    value: b.id,
                    label: b.shortName || b.name,
                  })),
                ]}
              />
            )}

            {activeSection === "tables" && (
              <div
                role="group"
                aria-label="Dining floor view mode"
                className="inline-flex items-center rounded-full border border-border bg-white p-0.5 shadow-xs"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === "floor"}
                  onClick={() => setViewMode("floor")}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                    viewMode === "floor"
                      ? "bg-brand text-white shadow-xs"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  Floor View
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                    viewMode === "list"
                      ? "bg-brand text-white shadow-xs"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  List View
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void reloadSilently()}
              aria-label="Refresh tables data"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-semibold text-ink transition hover:bg-subtle"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-brand" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        {partialWarning && (
          <div className="rounded-xl border border-[#F3D9B1] bg-[#FDF3E7] px-3.5 py-2 text-xs font-medium text-[#9E5705]">
            {partialWarning}
          </div>
        )}

        {/* Section 1: Dine-In Tables Overview */}
        {activeSection === "tables" && (
          <div className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]">
              <DiningFloorPanel
                tableStates={tableStates}
                branches={branches}
                isAllBranchesView={isAllBranchesView}
                viewMode={viewMode}
                nowMs={nowMs}
                loading={loading}
                error={error}
                onRetry={() => void loadAll()}
                onSelectTable={setSelectedTableState}
                canManageTables={permissions.canManageTables}
                onAddTable={() => {
                  setEditingTable(null);
                  setTableFormOpen(true);
                }}
              />

              <TodaysReservationsPanel
                reservations={todaysReservations}
                branches={branches}
                isAllBranchesView={isAllBranchesView}
                loading={loading}
                onViewAll={() => setActiveSection("reservations")}
                onSelectReservation={() => setActiveSection("reservations")}
                canManageTables={permissions.canManageTables}
                canManageReservations={permissions.canManageReservations}
                canManageSessions={permissions.canManageSessions}
                onAddTable={() => {
                  setEditingTable(null);
                  setTableFormOpen(true);
                }}
                onNewReservation={() => setNewResvOpen(true)}
                onStartSession={() => {
                  setStartSessionTable(null);
                  setStartSessionOpen(true);
                }}
              />
            </div>

            <ActiveSessionsPanel
              sessions={openSessions}
              tables={tables}
              branches={branches}
              isAllBranchesView={isAllBranchesView}
              nowMs={nowMs}
              loading={loading}
              canManageSessions={permissions.canManageSessions}
              onViewSession={setDetailSession}
              onCloseSession={handleCloseSession}
            />
          </div>
        )}

        {/* Section 2: Reservations */}
        {activeSection === "reservations" && (
          <TablesReservationsPanel
            reservations={reservations}
            tables={tables}
            branches={branches}
            isAllBranchesView={isAllBranchesView}
            loading={loading}
            error={error}
            onRetry={() => void loadAll()}
            canManageReservations={permissions.canManageReservations}
            onNewReservation={() => setNewResvOpen(true)}
            onChanged={(updatedResv, action) => {
              setReservations((prev) =>
                [...prev.map((row) => (row.id === updatedResv.id ? updatedResv : row))].sort(
                  (a, b) =>
                    new Date(a.reservationStart).getTime() -
                    new Date(b.reservationStart).getTime()
                )
              );
              if (action === "check_in" && updatedResv.dineInSessionId && updatedResv.tableId) {
                setSessions((prev) => {
                  if (prev.some((s) => s.id === updatedResv.dineInSessionId)) return prev;
                  return [
                    {
                      id: updatedResv.dineInSessionId!,
                      branchId: updatedResv.branchId,
                      tableId: updatedResv.tableId!,
                      customerId: updatedResv.customerId ?? null,
                      guestCount: updatedResv.guestCount,
                      status: "OPEN",
                      notes: `Checked in from reservation ${updatedResv.referenceCode}`,
                      openedAt: new Date().toISOString(),
                      closedAt: null,
                    },
                    ...prev,
                  ];
                });
              }
            }}
            onNotify={setStatusMsg}
          />
        )}

        {/* Section 3: Sessions */}
        {activeSection === "sessions" && (
          <ActiveSessionsPanel
            title="Dine-In Sessions"
            subtitle="Monitor open occupancy and review closed session history."
            sessions={sessions}
            tables={tables}
            branches={branches}
            isAllBranchesView={isAllBranchesView}
            nowMs={nowMs}
            loading={loading}
            canManageSessions={permissions.canManageSessions}
            onViewSession={setDetailSession}
            onCloseSession={handleCloseSession}
            showClosedFilter={true}
            emptyTitle="No sessions matching filter"
            emptyDescription="Open a session from the dining floor or switch the filter to view closed sessions."
          />
        )}

        {/* Section 4: Table Layout */}
        {activeSection === "layout" && (
          <TableLayoutPanel
            tableStates={tableStates}
            branches={branches}
            isAllBranchesView={isAllBranchesView}
            loading={loading}
            canManageTables={permissions.canManageTables}
            onAddTable={() => {
              setEditingTable(null);
              setTableFormOpen(true);
            }}
            onEditTable={(tbl) => {
              setEditingTable(tbl);
              setTableFormOpen(true);
            }}
            onToggleAvailability={handleToggleAvailability}
            onToggleActive={handleToggleActive}
            onReorder={handleReorder}
          />
        )}

        {/* Section 5: Settings */}
        {activeSection === "settings" && (
          <TablesSettingsPanel
            branches={branches}
            targetBranchIds={targetBranchIds}
            canManage={permissions.canManageTables}
            onSaved={refreshBranches}
            onNotify={setStatusMsg}
          />
        )}
      </div>

      {/* Modals */}
      <TableDetailModal
        state={selectedTableState}
        branches={branches}
        nowMs={nowMs}
        canManageTables={permissions.canManageTables}
        canManageSessions={permissions.canManageSessions}
        onClose={() => setSelectedTableState(null)}
        onCopyQr={(tbl) => void handleCopyQr(tbl)}
        onStartSession={(tbl) => {
          setStartSessionTable(tbl);
          setStartSessionOpen(true);
        }}
        onViewSession={setDetailSession}
        onCloseSession={handleCloseSession}
        onEditTable={(tbl) => {
          setEditingTable(tbl);
          setTableFormOpen(true);
        }}
        onToggleAvailability={handleToggleAvailability}
      />

      <TableFormModal
        open={tableFormOpen}
        onClose={() => {
          setTableFormOpen(false);
          setEditingTable(null);
        }}
        editingTable={editingTable}
        branches={branches}
        targetBranchIds={targetBranchIds}
        singleBranchId={singleBranchId}
        onSaved={(savedTable, isEdit) => {
          setTables((prev) =>
            sortTables(
              isEdit
                ? prev.map((row) =>
                    row.id === savedTable.id && row.branchId === savedTable.branchId
                      ? savedTable
                      : row
                  )
                : [...prev, savedTable]
            )
          );
        }}
        onNotify={setStatusMsg}
      />

      <NewReservationModal
        open={newResvOpen}
        onClose={() => setNewResvOpen(false)}
        branches={branches}
        targetBranchIds={targetBranchIds}
        singleBranchId={singleBranchId}
        tables={tables}
        onCreated={(createdResv) => {
          setReservations((prev) =>
            [...prev, createdResv].sort(
              (a, b) =>
                new Date(a.reservationStart).getTime() -
                new Date(b.reservationStart).getTime()
            )
          );
        }}
        onNotify={setStatusMsg}
      />

      <StartSessionModal
        open={startSessionOpen}
        onClose={() => {
          setStartSessionOpen(false);
          setStartSessionTable(null);
        }}
        preselectedTable={startSessionTable}
        tables={tables}
        openSessions={openSessions}
        branches={branches}
        isAllBranchesView={isAllBranchesView}
        onStarted={(openedSession) => {
          setSessions((prev) => [openedSession, ...prev]);
        }}
        onNotify={setStatusMsg}
      />

      <SessionDetailModal
        session={detailSession}
        table={detailSessionTable}
        nowMs={nowMs}
        canManageSessions={permissions.canManageSessions}
        onClose={() => setDetailSession(null)}
        onCloseSession={handleCloseSession}
      />
    </div>
  );
}
