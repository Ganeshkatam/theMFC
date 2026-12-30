"use client";

import React, { useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Users,
} from "lucide-react";
import { formatGenderLabel, type Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import {
  formatAgeSeconds,
  formatRelativeTimestamp,
  getRiderInitials,
  isRiderOnline,
  type RiderRecord,
  type RiderStatus,
} from "./deliveryTypes";

interface BranchRidersTableProps {
  riders: RiderRecord[];
  branches: Branch[];
  targetBranchIds: string[];
  activeCountsByBranchRider: Map<string, number>;
  canManageRiders: boolean;
  onAddRider: () => void;
  onEditRider?: (rider: RiderRecord) => void;
  onUpdateRiderStatus: (rider: RiderRecord, status: RiderStatus) => Promise<void>;
  statusFilter: "all" | "online" | "offline" | "inactive";
  onStatusFilterChange: (val: "all" | "online" | "offline" | "inactive") => void;
}

export function BranchRidersTable({
  riders,
  branches,
  targetBranchIds,
  activeCountsByBranchRider,
  canManageRiders,
  onAddRider,
  onEditRider,
  onUpdateRiderStatus,
  statusFilter,
  onStatusFilterChange,
}: BranchRidersTableProps) {
  const [branchTab, setBranchTab] = useState<string>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<RiderRecord | null>(null);

  const effectiveBranchTab =
    targetBranchIds.length > 1 && targetBranchIds.includes(branchTab)
      ? branchTab
      : targetBranchIds.length === 1
      ? targetBranchIds[0]
      : "all";

  const filteredRiders = useMemo(() => {
    return riders.filter((r) => {
      if (effectiveBranchTab !== "all" && r.branchId !== effectiveBranchTab) return false;
      if (statusFilter === "online") return isRiderOnline(r);
      if (statusFilter === "offline") return r.status === "active" && !isRiderOnline(r);
      if (statusFilter === "inactive") return r.status !== "active";
      return true;
    });
  }, [riders, effectiveBranchTab, statusFilter]);

  const handleAction = async (rider: RiderRecord, status: RiderStatus) => {
    const key = `${rider.branchId}:${rider.id}`;
    setBusyKey(key);
    try {
      await onUpdateRiderStatus(rider, status);
    } finally {
      setBusyKey(null);
      if (confirmRevoke?.id === rider.id) setConfirmRevoke(null);
    }
  };

  const renderStatusPill = (r: RiderRecord) => {
    if (r.status === "revoked") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FCECED] px-2.5 py-0.5 text-[11px] font-semibold text-[#991B1B]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#991B1B]" aria-hidden="true" />
          Revoked
        </span>
      );
    }
    if (r.status === "suspended") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF3E7] px-2.5 py-0.5 text-[11px] font-semibold text-[#9E5705]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#9E5705]" aria-hidden="true" />
          Suspended
        </span>
      );
    }
    const pState = r.presence?.state;
    if (pState === "ONLINE_AVAILABLE") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2.5 py-0.5 text-[11px] font-semibold text-success">
          <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
          Available
        </span>
      );
    }
    if (pState === "ONLINE_BUSY") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
          Delivering
        </span>
      );
    }
    if (pState === "CONNECTION_LOST") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FCECED] px-2.5 py-0.5 text-[11px] font-semibold text-[#991B1B]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
          Connection lost
        </span>
      );
    }
    if (pState === "LOCATION_STALE") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF3E7] px-2.5 py-0.5 text-[11px] font-semibold text-[#9E5705]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" aria-hidden="true" />
          Location stale
        </span>
      );
    }
    if (pState === "INACTIVE") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF2F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#64748B]" aria-hidden="true" />
          Inactive
        </span>
      );
    }
    const online = isRiderOnline(r);
    return online ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2.5 py-0.5 text-[11px] font-semibold text-success">
        <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
        Online
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-[#A8A29E]" aria-hidden="true" />
        Offline
      </span>
    );
  };

  const renderPresenceMeta = (r: RiderRecord) => {
    const p = r.presence;
    const hbLabel = p?.heartbeatAgeSec !== undefined && p?.heartbeatAgeSec !== null
      ? formatAgeSeconds(p.heartbeatAgeSec)
      : p?.lastHeartbeatAt
        ? formatRelativeTimestamp(p.lastHeartbeatAt)
        : "No signal";
    const locLabel = p?.locationFresh
      ? "Fresh"
      : p?.lastLocationAt
        ? "Stale"
        : "No fix";
    return (
      <div className="space-y-0.5 text-[11px]">
        <p className="tabular-nums text-ink">
          <span className="text-muted">Heartbeat: </span>
          {hbLabel}
        </p>
        <p>
          <span className="text-muted">Location: </span>
          <span
            className={
              p?.locationFresh
                ? "font-semibold text-success"
                : p?.lastLocationAt
                  ? "font-semibold text-[#9E5705]"
                  : "text-muted"
            }
          >
            {locLabel}
          </span>
        </p>
      </div>
    );
  };

  return (
    <section className="rounded-2xl border border-border bg-white p-5 shadow-[0_1px_6px_rgba(28,31,38,0.03)]">
      {/* Header row with branch tabs + Add Rider CTA */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Users className="h-4 w-4" aria-hidden={true} />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight text-ink">
              Branch Riders
            </h2>
            <p className="text-xs text-muted">
              Manage rider accounts and status by branch.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {targetBranchIds.length > 1 && (
            <div
              className="flex items-center gap-1 overflow-x-auto no-scrollbar"
              role="group"
              aria-label="Filter riders by branch"
            >
              <button
                type="button"
                aria-pressed={effectiveBranchTab === "all"}
                onClick={() => setBranchTab("all")}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  effectiveBranchTab === "all"
                    ? "border-transparent bg-brand text-white"
                    : "border-border bg-white text-ink hover:bg-brand-soft/50"
                }`}
              >
                All Branches
              </button>
              {targetBranchIds.map((bId) => {
                const active = effectiveBranchTab === bId;
                return (
                  <button
                    key={bId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBranchTab(bId)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-transparent bg-brand text-white"
                        : "border-border bg-white text-ink hover:bg-brand-soft/50"
                    }`}
                  >
                    {getBranchLabel(branches, bId)}
                  </button>
                );
              })}
            </div>
          )}

          {canManageRiders && (
            <button
              type="button"
              disabled={targetBranchIds.length === 0}
              onClick={onAddRider}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden={true} />
              Add Rider
            </button>
          )}
        </div>
      </div>

      {/* Compact status filter chips */}
      <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto border-b border-border/70 pb-3 no-scrollbar">
        {(
          [
            { id: "all", label: "All" },
            { id: "online", label: "Online" },
            { id: "offline", label: "Offline" },
            { id: "inactive", label: "Suspended / Revoked" },
          ] as const
        ).map((pill) => {
          const active = statusFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              aria-pressed={active}
              onClick={() => onStatusFilterChange(pill.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                active
                  ? "bg-ink text-white"
                  : "bg-subtle/80 text-muted hover:bg-subtle hover:text-ink"
              }`}
            >
              {pill.label}
            </button>
          );
        })}
        <span className="ml-auto shrink-0 pl-2 text-[11px] font-medium tabular-nums text-muted">
          {filteredRiders.length} {filteredRiders.length === 1 ? "rider" : "riders"}
        </span>
      </div>

      {/* Empty state */}
      {filteredRiders.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm font-bold text-ink">
            {riders.length === 0 ? "No riders added yet" : "No matching riders"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {riders.length === 0
              ? "Add a branch rider account to assign incoming delivery orders."
              : "Try changing the branch or availability filter."}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop structured table */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="py-3 pr-4">Rider</th>
                  <th className="py-3 pr-4">Contact</th>
                  <th className="py-3 pr-4">Branch</th>
                  <th className="py-3 pr-4">Presence</th>
                  <th className="py-3 pr-4">Signal &amp; Location</th>
                  <th className="py-3 pr-4 text-right">Current Delivery</th>
                  <th className="py-3 pr-4">Updated</th>
                  {canManageRiders && <th className="py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredRiders.map((r) => {
                  const key = `${r.branchId}:${r.id}`;
                  const activeCount = activeCountsByBranchRider.get(key) || 0;
                  const busy = busyKey === key;
                  return (
                    <tr key={key} className="transition hover:bg-page/45">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          {r.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={r.avatarUrl}
                              alt={r.name}
                              className="h-8 w-8 shrink-0 rounded-full border border-border object-cover"
                            />
                          ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">
                              {getRiderInitials(r.name)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <span className="block font-semibold text-ink">{r.name}</span>
                            <span className="block font-mono text-[10.5px] text-muted">
                              {r.riderCode || r.id}
                              {r.gender ? ` · ${formatGenderLabel(r.gender)}` : ""}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="space-y-0.5 text-muted">
                          <p className="flex items-center gap-1.5 text-ink">
                            <Mail className="h-3 w-3 shrink-0 text-muted" aria-hidden="true" />
                            <span className="truncate">{r.email}</span>
                          </p>
                          <p className="flex items-center gap-1.5 tabular-nums">
                            <Phone className="h-3 w-3 shrink-0 text-muted" aria-hidden="true" />
                            <span>{r.phone}</span>
                          </p>
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1 font-medium text-ink">
                          <MapPin className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                          {getBranchLabel(branches, r.branchId)}
                        </span>
                      </td>
                      <td className="py-3 pr-4">{renderStatusPill(r)}</td>
                      <td className="py-3 pr-4">{renderPresenceMeta(r)}</td>
                      <td className="py-3 pr-4 text-right font-bold tabular-nums text-ink">
                        {activeCount > 0 ? `In progress (${activeCount})` : "None"}
                      </td>
                      <td className="py-3 pr-4 text-muted">
                        {formatRelativeTimestamp(r.updatedAt)}
                      </td>
                      {canManageRiders && (
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {onEditRider && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onEditRider(r)}
                                className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:bg-subtle disabled:opacity-50"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                Edit
                              </button>
                            )}
                            {r.status !== "active" ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleAction(r, "active")}
                                className="inline-flex items-center gap-1 rounded-full border border-[#C9E7D4] bg-[#EAF6EE] px-3 py-1 text-[11px] font-semibold text-success transition hover:brightness-95 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                Activate
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleAction(r, "suspended")}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#F3C8CD] bg-white px-3 py-1 text-[11px] font-semibold text-[#991B1B] transition hover:bg-[#FCECED] disabled:opacity-50"
                                >
                                  <Ban className="h-3 w-3" aria-hidden="true" />
                                  Suspend
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmRevoke(r)}
                                  className="rounded-full border border-border bg-white px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-[#F3C8CD] hover:text-[#991B1B] disabled:opacity-50"
                                >
                                  Revoke
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & tablet compact rider cards */}
          <div className="divide-y divide-border/80 lg:hidden">
            {filteredRiders.map((r) => {
              const key = `${r.branchId}:${r.id}`;
              const activeCount = activeCountsByBranchRider.get(key) || 0;
              const busy = busyKey === key;
              return (
                <div key={key} className="space-y-2 py-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {r.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={r.avatarUrl}
                          alt={r.name}
                          className="h-8 w-8 shrink-0 rounded-full border border-border object-cover"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">
                          {getRiderInitials(r.name)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{r.name}</p>
                        <p className="font-mono text-[10.5px] text-muted">
                          {r.riderCode || r.id}
                          {r.gender ? ` · ${formatGenderLabel(r.gender)}` : ""}
                        </p>
                        <p className="flex items-center gap-1 text-[11px] text-muted">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {getBranchLabel(branches, r.branchId)}
                        </p>
                      </div>
                    </div>
                    {renderStatusPill(r)}
                  </div>

                  <div className="space-y-0.5 pl-10 text-[11px] text-muted">
                    <p className="truncate text-ink">{r.email}</p>
                    <p className="tabular-nums">
                      {r.phone} · Delivery:{" "}
                      <span className="font-bold text-ink">
                        {activeCount > 0 ? `In progress (${activeCount})` : "None"}
                      </span>
                    </p>
                    {renderPresenceMeta(r)}
                  </div>

                  {canManageRiders && (
                    <div className="flex flex-wrap gap-2 pl-10 pt-0.5">
                      {onEditRider && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onEditRider(r)}
                          className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1 text-[11px] font-semibold text-ink disabled:opacity-50"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          Edit
                        </button>
                      )}
                      {r.status !== "active" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAction(r, "active")}
                          className="rounded-full border border-[#C9E7D4] bg-[#EAF6EE] px-3 py-1 text-[11px] font-semibold text-success disabled:opacity-50"
                        >
                          Activate
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAction(r, "suspended")}
                            className="rounded-full border border-[#F3C8CD] bg-white px-3 py-1 text-[11px] font-semibold text-[#991B1B] disabled:opacity-50"
                          >
                            Suspend
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmRevoke(r)}
                            className="rounded-full border border-border bg-white px-3 py-1 text-[11px] font-semibold text-muted disabled:opacity-50"
                          >
                            Revoke
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Revoke confirmation dialog */}
      {confirmRevoke && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-rider-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setConfirmRevoke(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-border bg-white p-5 shadow-2xl">
            <h3 id="revoke-rider-title" className="text-base font-bold text-ink">
              Revoke rider access?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              This will immediately sign out <strong className="text-ink">{confirmRevoke.name}</strong>{" "}
              from the Rider app and deactivate their push notifications for{" "}
              <strong className="text-ink">{getBranchLabel(branches, confirmRevoke.branchId)}</strong>.
              You can reactivate them later.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRevoke(null)}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyKey === `${confirmRevoke.branchId}:${confirmRevoke.id}`}
                onClick={() => void handleAction(confirmRevoke, "revoked")}
                className="rounded-full bg-[#991B1B] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                Revoke Rider
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
