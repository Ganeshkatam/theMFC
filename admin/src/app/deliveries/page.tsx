"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MapPin, Plus, RefreshCw, X } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import {
  apiFetch,
  formatPaymentMethod,
  formatPaymentStatus,
  PaymentMethod,
  PaymentStatus,
  paymentStatusBadgeClass,
} from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";
import {
  formatBranchScopeSubtitle,
  getBranchLabel,
  mergeBranchResults,
  resolveTargetBranchIds,
} from "@/lib/branchScope";

interface RiderRecord {
  id: string;
  branchId: string;
  name: string;
  email: string;
  phone: string;
  status: "active" | "suspended" | "revoked";
  available?: boolean;
}

interface QueueOrderLine {
  productId: string;
  name: string;
  quantity: number;
  unit: string;
  lineSubtotal: number | null;
}

interface DeliveryRecord {
  id: string;
  orderId: string;
  branchId: string;
  status: string;
  currentRiderId: string | null;
  riderName: string | null;
  riderPhone: string | null;
  customerName: string | null;
  customerPhone: string | null;
  deliveryAddress: string | null;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  knownSubtotal: number | null;
  hasUnlistedRates: boolean;
  instructions: string | null;
  lines: QueueOrderLine[];
}

export default function DeliveriesPage() {
  const { user, branches, selectedBranchId, setStatusMsg } = useAdmin();
  const allowedBranchIds = useMemo(() => resolveAdminAccess(user).allowedBranchIds, [user]);
  const targetBranchIds = useMemo(
    () => resolveTargetBranchIds(selectedBranchId, branches, allowedBranchIds),
    [selectedBranchId, branches, allowedBranchIds]
  );
  const isAllBranchesView = targetBranchIds.length > 1;
  const [riders, setRiders] = useState<RiderRecord[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [selectedRider, setSelectedRider] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [partialWarning, setPartialWarning] = useState("");

  const [riderBranchId, setRiderBranchId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [unlockAutofill, setUnlockAutofill] = useState(false);
  const [addRiderOpen, setAddRiderOpen] = useState(false);
  const [creatingRider, setCreatingRider] = useState(false);
  const [riderFormError, setRiderFormError] = useState("");

  const singleBranchId = targetBranchIds.length === 1 ? targetBranchIds[0] : "";
  const activeBranchObj = singleBranchId
    ? branches.find((b) => b.id === singleBranchId) ?? null
    : null;

  const closeAddRiderModal = useCallback(() => {
    setAddRiderOpen(false);
    setRiderFormError("");
    setUnlockAutofill(false);
  }, []);

  const openAddRiderModal = () => {
    setRiderBranchId(singleBranchId || "");
    setName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setRiderFormError("");
    setUnlockAutofill(false);
    setAddRiderOpen(true);
  };

  useEffect(() => {
    if (!addRiderOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAddRiderModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addRiderOpen, closeAddRiderModal]);

  const loadAll = useCallback(async () => {
    if (targetBranchIds.length === 0) {
      setRiders([]);
      setDeliveries([]);
      setPartialWarning("");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setPartialWarning("");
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
      const rMerged = mergeBranchResults(targetBranchIds, rSettled, "Failed to load riders.");
      const dMerged = mergeBranchResults(targetBranchIds, dSettled, "Failed to load deliveries.");
      const failedSet = new Set([...rMerged.failedBranchIds, ...dMerged.failedBranchIds]);
      if (
        rMerged.failedBranchIds.length === targetBranchIds.length &&
        dMerged.failedBranchIds.length === targetBranchIds.length
      ) {
        setRiders([]);
        setDeliveries([]);
        setError(dMerged.firstError || rMerged.firstError || "Failed to load deliveries.");
      } else {
        setRiders(rMerged.items);
        setDeliveries(dMerged.items);
        if (failedSet.size > 0) {
          const names = [...failedSet].map((id) => getBranchLabel(branches, id)).join(", ");
          setPartialWarning(`Could not load full delivery data for: ${names}.`);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load deliveries.");
    } finally {
      setLoading(false);
    }
  }, [targetBranchIds, branches]);

  useEffect(() => {
    void loadAll();
    if (targetBranchIds.length === 0) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadAll();
    }, 15_000);
    return () => window.clearInterval(id);
  }, [loadAll, targetBranchIds]);

  const handleCreateRider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingRider) return;
    const destinationBranchId = singleBranchId || riderBranchId;
    if (!destinationBranchId) {
      setRiderFormError("Select a branch for this rider.");
      return;
    }
    setCreatingRider(true);
    setRiderFormError("");
    try {
      await apiFetch(`/admin/v1/branches/${encodeURIComponent(destinationBranchId)}/riders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, password }),
      });
      setName("");
      setEmail("");
      setPhone("");
      setPassword("");
      closeAddRiderModal();
      setStatusMsg("Rider account created.");
      await loadAll();
    } catch (err) {
      setRiderFormError(err instanceof Error ? err.message : "Could not create rider.");
    } finally {
      setCreatingRider(false);
    }
  };

  const handleAssign = async (delivery: DeliveryRecord) => {
    const riderId = selectedRider[delivery.id];
    if (!riderId) {
      setStatusMsg("Select an eligible online rider first.");
      return;
    }
    const action = delivery.currentRiderId ? "reassign" : "assign";
    try {
      await apiFetch(
        `/admin/v1/branches/${encodeURIComponent(delivery.branchId)}/deliveries/${encodeURIComponent(delivery.id)}/${action}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ riderId }),
        }
      );
      setStatusMsg(`Delivery ${delivery.orderId} ${action}ed.`);
      await loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : `Could not ${action} rider.`);
    }
  };

  const handleRiderStatus = async (rider: RiderRecord, status: "active" | "suspended" | "revoked") => {
    try {
      await apiFetch(
        `/admin/v1/branches/${encodeURIComponent(rider.branchId)}/riders/${encodeURIComponent(rider.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      setStatusMsg(`Rider status updated to ${status}.`);
      await loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update rider.");
    }
  };

  const eligibleRiders = riders.filter((r) => r.status === "active" && r.available !== false);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Deliveries & Riders</h1>
          <p className="text-sm text-muted">
            Manage branch delivery partners and manually assign online riders.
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
          title={isAllBranchesView ? `Deliveries (${deliveries.length})` : `Branch Deliveries (${deliveries.length})`}
          subtitle={formatBranchScopeSubtitle(branches, targetBranchIds)}
        />
        {partialWarning && (
          <div className="mb-4 rounded-xl border border-[#F3D9B1] bg-[#FDF3E7] px-3.5 py-2 text-xs font-medium text-[#9e5705]">
            {partialWarning}
          </div>
        )}
        {loading ? (
          <DashboardSkeleton lines={4} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadAll()} />
        ) : deliveries.length === 0 ? (
          <DashboardEmptyState
            title="No deliveries yet"
            description="Accepted delivery orders appear here for rider assignment."
          />
        ) : (
          <div className="divide-y divide-border">
            {deliveries.map((d) => {
              const branchEligibleRiders = eligibleRiders.filter(
                (r) => r.branchId === d.branchId
              );
              return (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-ink">
                    {d.orderId}{" "}
                    {isAllBranchesView && (
                      <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-border bg-page px-2 py-0.5 text-[10px] font-semibold text-ink">
                        <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden="true" />
                        {getBranchLabel(branches, d.branchId)}
                      </span>
                    )}
                    <span className="ml-1 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold">
                      {d.status}
                    </span>
                    {d.knownSubtotal !== null && d.knownSubtotal > 0 && (
                      <span className="ml-2 text-xs font-semibold tabular-nums text-brand">
                        ₹{d.knownSubtotal}{d.hasUnlistedRates ? "+" : ""}
                      </span>
                    )}
                    <span className="ml-2 rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold text-ink">
                      {formatPaymentMethod(d.paymentMethod || "cod")}
                    </span>
                    <span
                      className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${paymentStatusBadgeClass(d.paymentStatus)}`}
                    >
                      {formatPaymentStatus(d.paymentStatus)}
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    {d.customerName || "Customer"}
                    {d.customerPhone ? ` · ${d.customerPhone}` : ""} ·{" "}
                    {d.riderName ? `Assigned: ${d.riderName}` : "Unassigned"}
                    {d.deliveryAddress ? ` · ${d.deliveryAddress}` : ""}
                  </p>
                  {d.lines && d.lines.length > 0 && (
                    <p className="text-[11px] text-ink">
                      {d.lines.map((l) => `${l.quantity} × ${l.name}`).join(", ")}
                    </p>
                  )}
                  {d.instructions && (
                    <p className="text-[11px] italic text-muted">
                      Note: {d.instructions}
                    </p>
                  )}
                </div>
                {d.status !== "DELIVERED" && (
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedRider[d.id] || ""}
                      onChange={(e) =>
                        setSelectedRider((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                      className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs"
                    >
                      <option value="">Choose rider…</option>
                      {branchEligibleRiders.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.available ? "Online" : "Active"})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleAssign(d)}
                      className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      {d.currentRiderId ? "Reassign" : "Assign"}
                    </button>
                  </div>
                )}
              </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>

      <SurfaceCard>
        <WidgetHeader
          title={isAllBranchesView ? `Riders (${riders.length})` : `Branch Riders (${riders.length})`}
          subtitle={
            activeBranchObj
              ? `Create and manage rider accounts for ${activeBranchObj.shortName || activeBranchObj.name}`
              : isAllBranchesView
              ? formatBranchScopeSubtitle(branches, targetBranchIds)
              : "Create and manage rider accounts for this branch"
          }
          action={
            <button
              type="button"
              disabled={targetBranchIds.length === 0}
              onClick={openAddRiderModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Rider
            </button>
          }
        />

        {riders.length === 0 ? (
          <DashboardEmptyState
            title="No riders added yet"
            description="Add a branch rider account to assign incoming delivery orders."
          />
        ) : (
          <div className="divide-y divide-border text-xs">
            {riders.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-semibold text-ink">
                    {r.name}{" "}
                    {isAllBranchesView && (
                      <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-border bg-page px-2 py-0.5 text-[10px] font-semibold text-ink">
                        <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden="true" />
                        {getBranchLabel(branches, r.branchId)}
                      </span>
                    )}
                    <span className="ml-1 text-muted">
                      ({r.status} · {r.available ? "Online" : "Offline"})
                    </span>
                  </p>
                  <p className="text-muted">
                    {r.email} · {r.phone}
                  </p>
                </div>
                <div className="flex gap-2">
                  {r.status !== "active" && (
                    <button
                      type="button"
                      onClick={() => void handleRiderStatus(r, "active")}
                      className="rounded-lg border border-border px-2.5 py-1 font-semibold text-[#14663b]"
                    >
                      Activate
                    </button>
                  )}
                  {r.status === "active" && (
                    <button
                      type="button"
                      onClick={() => void handleRiderStatus(r, "suspended")}
                      className="rounded-lg border border-border px-2.5 py-1 font-semibold text-error"
                    >
                      Suspend
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Centered Modal: Add Rider */}
      {addRiderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-rider-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={closeAddRiderModal}
          />
          <form
            onSubmit={handleCreateRider}
            autoComplete="off"
            className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 id="add-rider-title" className="text-lg font-bold text-ink">
                  Add Rider
                </h2>
                <p className="text-xs text-muted">
                  {activeBranchObj
                    ? `Branch: ${activeBranchObj.shortName || activeBranchObj.name}`
                    : "Choose which branch this rider belongs to"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={closeAddRiderModal}
                className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {riderFormError && (
              <div className="mt-4 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs font-medium text-[#991B1B]">
                {riderFormError}
              </div>
            )}

            <div className="mt-4 space-y-3 text-xs">
              {!singleBranchId && (
                <label className="block">
                  <span className="font-semibold text-ink">Branch *</span>
                  <select
                    required
                    value={riderBranchId}
                    onChange={(e) => setRiderBranchId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  >
                    <option value="">Select branch…</option>
                    {targetBranchIds.map((bId) => (
                      <option key={bId} value={bId}>
                        {getBranchLabel(branches, bId)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block">
                <span className="font-semibold text-ink">Full name *</span>
                <input
                  required
                  name="new_rider_full_name"
                  autoComplete="off"
                  placeholder="Enter rider's full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Email *</span>
                <input
                  required
                  name="new_rider_email"
                  type="email"
                  autoComplete="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  readOnly={!unlockAutofill}
                  onFocus={() => setUnlockAutofill(true)}
                  onPointerDown={() => setUnlockAutofill(true)}
                  placeholder="rider@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Mobile number *</span>
                <input
                  required
                  name="new_rider_phone"
                  autoComplete="off"
                  placeholder="10-digit phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Temporary password *</span>
                <input
                  required
                  name="new_rider_temp_password"
                  type="password"
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  readOnly={!unlockAutofill}
                  onFocus={() => setUnlockAutofill(true)}
                  onPointerDown={() => setUnlockAutofill(true)}
                  minLength={8}
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={closeAddRiderModal}
                className="rounded-full border border-border bg-card px-5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingRider}
                className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                {creatingRider ? "Creating…" : "Add Rider"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
