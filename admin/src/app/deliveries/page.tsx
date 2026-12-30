"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapPin, RefreshCw } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { AddRiderModal } from "@/features/deliveries/AddRiderModal";
import { BranchRidersTable } from "@/features/deliveries/BranchRidersTable";
import { DeliveriesSidebar } from "@/features/deliveries/DeliveriesSidebar";
import { DeliveryEventsModal } from "@/features/deliveries/DeliveryEventsModal";
import { DeliveryMetricsStrip } from "@/features/deliveries/DeliveryMetricsStrip";
import { DeliveryQueueCard } from "@/features/deliveries/DeliveryQueueCard";
import { DeliverySettingsPanel } from "@/features/deliveries/DeliverySettingsPanel";
import { EditRiderModal } from "@/features/deliveries/EditRiderModal";
import { RiderAvailabilityCard } from "@/features/deliveries/RiderAvailabilityCard";
import { RiderCashHandoversCard } from "@/features/deliveries/RiderCashHandoversCard";
import { RiderIssuesCard } from "@/features/deliveries/RiderIssuesCard";
import {
  computeDeliveryMetrics,
  countAssignedActiveDeliveries,
  filterDeliveries,
  resolveDeliveryPermissions,
  type DeliveryRecord,
  type DeliverySectionId,
  type QueueFilterValue,
  type RiderRecord,
  type RiderStatus,
} from "@/features/deliveries/deliveryTypes";
import { apiFetch } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";
import {
  formatBranchScopeSubtitle,
  getBranchLabel,
  mergeBranchResults,
  resolveTargetBranchIds,
} from "@/lib/branchScope";

export default function DeliveriesPage() {
  const {
    user,
    branches,
    selectedBranchId,
    setSelectedBranchId,
    refreshBranches,
    setStatusMsg,
  } = useAdmin();

  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const permissions = useMemo(() => resolveDeliveryPermissions(user), [user]);
  const targetBranchIds = useMemo(
    () => resolveTargetBranchIds(selectedBranchId, branches, access.allowedBranchIds),
    [selectedBranchId, branches, access.allowedBranchIds]
  );
  const isAllBranchesView = targetBranchIds.length > 1;
  const singleBranchId = targetBranchIds.length === 1 ? targetBranchIds[0] : "";

  const [activeSection, setActiveSection] = useState<DeliverySectionId>("overview");
  const [queueFilter, setQueueFilter] = useState<QueueFilterValue>("live");
  const [assignmentFilter, setAssignmentFilter] = useState<QueueFilterValue>("UNASSIGNED");
  const [riderStatusFilter, setRiderStatusFilter] = useState<
    "all" | "online" | "offline" | "inactive"
  >("all");

  const [riders, setRiders] = useState<RiderRecord[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [selectedRiderByDelivery, setSelectedRiderByDelivery] = useState<
    Record<string, string>
  >({});
  const [assigningDeliveryId, setAssigningDeliveryId] = useState<string | null>(null);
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

  const [addRiderOpen, setAddRiderOpen] = useState(false);
  const [editingRider, setEditingRider] = useState<RiderRecord | null>(null);
  const [eventsDelivery, setEventsDelivery] = useState<DeliveryRecord | null>(null);

  const loadAll = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (targetBranchIds.length === 0) {
        setRiders([]);
        setDeliveries([]);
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
        const [rSettled, dSettled] = await Promise.all([
          Promise.allSettled(
            targetBranchIds.map(async (bId) => {
              const rRes = await apiFetch<{ riders: RiderRecord[] }>(
                `/admin/v1/branches/${encodeURIComponent(bId)}/riders`
              );
              return (rRes.riders || []).map((r) => ({ ...r, branchId: r.branchId || bId }));
            })
          ),
          Promise.allSettled(
            targetBranchIds.map(async (bId) => {
              const dRes = await apiFetch<{ deliveries: DeliveryRecord[] }>(
                `/admin/v1/branches/${encodeURIComponent(bId)}/deliveries`
              );
              return (dRes.deliveries || []).map((d) => ({ ...d, branchId: d.branchId || bId }));
            })
          ),
        ]);
        const rMerged = mergeBranchResults(
          targetBranchIds,
          rSettled,
          "Failed to load riders."
        );
        const dMerged = mergeBranchResults(
          targetBranchIds,
          dSettled,
          "Failed to load deliveries."
        );
        const failedSet = new Set([
          ...rMerged.failedBranchIds,
          ...dMerged.failedBranchIds,
        ]);
        if (
          rMerged.failedBranchIds.length === targetBranchIds.length &&
          dMerged.failedBranchIds.length === targetBranchIds.length
        ) {
          if (!silent || !hasLoadedRef.current) {
            setRiders([]);
            setDeliveries([]);
            setError(
              dMerged.firstError || rMerged.firstError || "Failed to load deliveries."
            );
          }
        } else {
          setRiders(rMerged.items);
          setDeliveries(dMerged.items);
          setError("");
          hasLoadedRef.current = true;
          if (failedSet.size > 0) {
            const names = [...failedSet]
              .map((id) => getBranchLabel(branches, id))
              .join(", ");
            setPartialWarning(`Could not load full delivery data for: ${names}.`);
          } else {
            setPartialWarning("");
          }
        }
      } catch (err) {
        if (!silent || !hasLoadedRef.current) {
          setError(err instanceof Error ? err.message : "Failed to load deliveries.");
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

  useEffect(() => {
    void loadAll();
    if (targetBranchIds.length === 0) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadAll({ silent: true });
    }, 15_000);
    return () => window.clearInterval(id);
  }, [loadAll, targetBranchIds]);

  const metrics = useMemo(
    () => computeDeliveryMetrics(deliveries, riders),
    [deliveries, riders]
  );

  const activeCountsByBranchRider = useMemo(
    () => countAssignedActiveDeliveries(deliveries),
    [deliveries]
  );

  const filteredQueueDeliveries = useMemo(
    () => filterDeliveries(deliveries, queueFilter),
    [deliveries, queueFilter]
  );

  const filteredAssignmentDeliveries = useMemo(
    () => filterDeliveries(deliveries, assignmentFilter),
    [deliveries, assignmentFilter]
  );

  const handleAssign = async (delivery: DeliveryRecord) => {
    const riderId = selectedRiderByDelivery[delivery.id];
    if (!riderId) {
      setStatusMsg("Select an eligible online rider first.");
      return;
    }
    const action = delivery.currentRiderId ? "reassign" : "assign";
    setAssigningDeliveryId(delivery.id);
    try {
      const res = await apiFetch<{ delivery?: Partial<DeliveryRecord> }>(
        `/admin/v1/branches/${encodeURIComponent(delivery.branchId)}/deliveries/${encodeURIComponent(delivery.id)}/${action}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ riderId }),
        }
      );
      const assignedRider = riders.find(
        (r) => r.id === riderId && r.branchId === delivery.branchId
      );
      setDeliveries((prev) =>
        prev.map((row) =>
          row.id === delivery.id
            ? {
                ...row,
                ...(res.delivery || {}),
                status: res.delivery?.status || "ASSIGNED",
                currentRiderId: riderId,
                riderName: assignedRider?.name ?? row.riderName,
                riderPhone: assignedRider?.phone ?? row.riderPhone,
                updatedAt: res.delivery?.updatedAt || new Date().toISOString(),
              }
            : row
        )
      );
      setSelectedRiderByDelivery((prev) => {
        const next = { ...prev };
        delete next[delivery.id];
        return next;
      });
      setStatusMsg(`Delivery ${delivery.orderId} ${action}ed.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : `Could not ${action} rider.`);
    } finally {
      setAssigningDeliveryId(null);
    }
  };

  const handleRiderStatus = async (rider: RiderRecord, status: RiderStatus) => {
    try {
      const res = await apiFetch<{ rider?: Partial<RiderRecord> }>(
        `/admin/v1/branches/${encodeURIComponent(rider.branchId)}/riders/${encodeURIComponent(rider.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      setRiders((prev) =>
        prev.map((row) =>
          row.id === rider.id && row.branchId === rider.branchId
            ? {
                ...row,
                ...(res.rider || {}),
                status: (res.rider?.status || status) as RiderStatus,
                available:
                  res.rider?.available !== undefined
                    ? res.rider.available
                    : status === "active"
                    ? row.available
                    : false,
                updatedAt: res.rider?.updatedAt || new Date().toISOString(),
              }
            : row
        )
      );
      setStatusMsg(`Rider status updated to ${status}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update rider.");
    }
  };

  const scopeSubtitle = formatBranchScopeSubtitle(branches, targetBranchIds);
  const permittedBranches = access.allowedBranchIds === null
    ? branches
    : branches.filter((b) => access.allowedBranchIds!.includes(b.id));

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-5">
      {/* Secondary Sidebar directly below main navigation */}
      <DeliveriesSidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        counts={{
          live: metrics.activeDeliveries + metrics.queuedOrders,
          queued: metrics.queuedOrders,
          riders: metrics.totalRiders,
        }}
      />

      {/* Main Operational Workspace */}
      <div className="min-w-0 flex-1 space-y-4">
        {/* Compact Operational Header */}
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="h-11 w-1 shrink-0 rounded-full bg-brand"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
                Delivery Operations
              </p>
              <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">
                Deliveries &amp; Riders
              </h1>
              <p className="mt-0.5 text-xs text-muted">
                Track deliveries, manage riders and configure branch delivery operations.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {access.isOwner && (
              <CustomSelect
                ariaLabel="Filter deliveries by branch"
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

            <button
              type="button"
              onClick={() => void reloadSilently()}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-semibold text-ink transition hover:bg-subtle"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-brand" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>
        </header>

        {partialWarning && (
          <div className="rounded-xl border border-[#F3D9B1] bg-[#FDF3E7] px-3.5 py-2 text-xs font-medium text-[#9E5705]">
            {partialWarning}
          </div>
        )}

        {/* Section Content */}
        {activeSection === "overview" && (
          <div className="space-y-4">
            <DeliveryMetricsStrip
              metrics={metrics}
              loading={loading}
              onOpenActive={() => {
                setQueueFilter("live");
                setActiveSection("live");
              }}
              onOpenQueued={() => {
                setAssignmentFilter("UNASSIGNED");
                setActiveSection("assignments");
              }}
              onOpenRiders={() => {
                setRiderStatusFilter("all");
                setActiveSection("riders");
              }}
              onOpenOnline={() => {
                setRiderStatusFilter("online");
                setActiveSection("riders");
              }}
            />

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <DeliveryQueueCard
                title="Delivery Queue"
                subtitle="Orders ready for rider assignment."
                deliveries={filteredQueueDeliveries}
                riders={riders}
                branches={branches}
                isAllBranchesView={isAllBranchesView}
                filter={queueFilter}
                onFilterChange={setQueueFilter}
                loading={loading}
                error={error}
                onRetry={() => void loadAll()}
                canAssign={permissions.canAssignDeliveries}
                selectedRiderByDelivery={selectedRiderByDelivery}
                onSelectRider={(deliveryId, riderId) =>
                  setSelectedRiderByDelivery((prev) => ({ ...prev, [deliveryId]: riderId }))
                }
                onAssign={handleAssign}
                assigningDeliveryId={assigningDeliveryId}
                onViewEvents={setEventsDelivery}
              />

              <RiderAvailabilityCard
                metrics={metrics}
                loading={loading}
                subtitle={scopeSubtitle}
                onFilterStatus={(status) => {
                  setRiderStatusFilter(status);
                  setActiveSection("riders");
                }}
              />
            </div>

            <BranchRidersTable
              riders={riders}
              branches={branches}
              targetBranchIds={targetBranchIds}
              activeCountsByBranchRider={activeCountsByBranchRider}
              canManageRiders={permissions.canManageRiders}
              onAddRider={() => setAddRiderOpen(true)}
              onEditRider={setEditingRider}
              onUpdateRiderStatus={handleRiderStatus}
              statusFilter={riderStatusFilter}
              onStatusFilterChange={setRiderStatusFilter}
            />
            <RiderCashHandoversCard
              branches={branches}
              targetBranchIds={targetBranchIds}
              canReview={permissions.canManageRiders}
              onNotify={setStatusMsg}
            />
            <RiderIssuesCard
              branches={branches}
              targetBranchIds={targetBranchIds}
              canManage={permissions.canManageRiders}
              onNotify={setStatusMsg}
            />
          </div>
        )}

        {activeSection === "live" && (
          <DeliveryQueueCard
            title="Live Deliveries"
            subtitle={scopeSubtitle}
            deliveries={filteredQueueDeliveries}
            riders={riders}
            branches={branches}
            isAllBranchesView={isAllBranchesView}
            filter={queueFilter}
            onFilterChange={setQueueFilter}
            loading={loading}
            error={error}
            onRetry={() => void loadAll()}
            canAssign={permissions.canAssignDeliveries}
            selectedRiderByDelivery={selectedRiderByDelivery}
            onSelectRider={(deliveryId, riderId) =>
              setSelectedRiderByDelivery((prev) => ({ ...prev, [deliveryId]: riderId }))
            }
            onAssign={handleAssign}
            assigningDeliveryId={assigningDeliveryId}
            onViewEvents={setEventsDelivery}
            emptyTitle="No matching deliveries"
            emptyDescription="Accepted delivery orders matching this filter will appear here."
          />
        )}

        {activeSection === "riders" && (
          <div className="space-y-4">
            <RiderAvailabilityCard
              metrics={metrics}
              loading={loading}
              subtitle={scopeSubtitle}
              onFilterStatus={setRiderStatusFilter}
            />
            <BranchRidersTable
              riders={riders}
              branches={branches}
              targetBranchIds={targetBranchIds}
              activeCountsByBranchRider={activeCountsByBranchRider}
              canManageRiders={permissions.canManageRiders}
              onAddRider={() => setAddRiderOpen(true)}
              onEditRider={setEditingRider}
              onUpdateRiderStatus={handleRiderStatus}
              statusFilter={riderStatusFilter}
              onStatusFilterChange={setRiderStatusFilter}
            />
            <RiderIssuesCard
              branches={branches}
              targetBranchIds={targetBranchIds}
              canManage={permissions.canManageRiders}
              onNotify={setStatusMsg}
            />
          </div>
        )}

        {activeSection === "assignments" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "UNASSIGNED", label: "Unassigned" },
                  { id: "ASSIGNED", label: "Assigned (Reassignable)" },
                  { id: "ACCEPTED", label: "Accepted (Reassignable)" },
                ] as const
              ).map((tab) => {
                const active = assignmentFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAssignmentFilter(tab.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-transparent bg-brand text-white"
                        : "border-border bg-white text-ink hover:bg-brand-soft/60"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <DeliveryQueueCard
              title="Delivery Assignments"
              subtitle="Assign online branch riders or reassign orders prior to pickup."
              deliveries={filteredAssignmentDeliveries}
              riders={riders}
              branches={branches}
              isAllBranchesView={isAllBranchesView}
              filter={assignmentFilter}
              onFilterChange={setAssignmentFilter}
              showFilterDropdown={false}
              loading={loading}
              error={error}
              onRetry={() => void loadAll()}
              canAssign={permissions.canAssignDeliveries}
              selectedRiderByDelivery={selectedRiderByDelivery}
              onSelectRider={(deliveryId, riderId) =>
                setSelectedRiderByDelivery((prev) => ({ ...prev, [deliveryId]: riderId }))
              }
              onAssign={handleAssign}
              assigningDeliveryId={assigningDeliveryId}
              onViewEvents={setEventsDelivery}
              emptyTitle={
                assignmentFilter === "UNASSIGNED"
                  ? "All deliveries are assigned"
                  : "No deliveries in this stage"
              }
              emptyDescription="Orders eligible for rider assignment or reassignment appear here."
            />
          </div>
        )}

        {activeSection === "settings" && (
          <DeliverySettingsPanel
            branches={branches}
            targetBranchIds={targetBranchIds}
            canManageSettings={permissions.canManageDeliverySettings}
            onSaved={refreshBranches}
            onNotify={setStatusMsg}
          />
        )}
      </div>

      {/* Add Rider Modal */}
      <AddRiderModal
        open={addRiderOpen}
        onClose={() => setAddRiderOpen(false)}
        branches={branches}
        targetBranchIds={targetBranchIds}
        singleBranchId={singleBranchId}
        onCreated={(rider) => {
          setRiders((prev) =>
            [...prev, rider].sort((a, b) => a.name.localeCompare(b.name))
          );
        }}
        onNotify={setStatusMsg}
      />

      {/* Edit Rider Modal */}
      <EditRiderModal
        rider={editingRider}
        branches={branches}
        onClose={() => setEditingRider(null)}
        onUpdated={(updated) => {
          setRiders((prev) =>
            prev
              .map((r) => (r.id === updated.id && r.branchId === updated.branchId ? updated : r))
              .sort((a, b) => a.name.localeCompare(b.name))
          );
        }}
        onNotify={setStatusMsg}
      />

      {/* Delivery Event History Modal */}
      <DeliveryEventsModal
        delivery={eventsDelivery}
        onClose={() => setEventsDelivery(null)}
      />
    </div>
  );
}
