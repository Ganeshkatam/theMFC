"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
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

interface RiderRecord {
  id: string;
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
  const { branches, selectedBranchId, setStatusMsg } = useAdmin();
  const branchId = selectedBranchId || branches[0]?.id || "";
  const [riders, setRiders] = useState<RiderRecord[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [selectedRider, setSelectedRider] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");

  const loadAll = useCallback(async () => {
    if (!branchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [rRes, dRes] = await Promise.all([
        apiFetch<{ riders: RiderRecord[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/riders`
        ),
        apiFetch<{ deliveries: DeliveryRecord[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/deliveries`
        ),
      ]);
      setRiders(rRes.riders || []);
      setDeliveries(dRes.deliveries || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load deliveries.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void loadAll();
    if (!branchId) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadAll();
    }, 15_000);
    return () => window.clearInterval(id);
  }, [loadAll, branchId]);

  const handleCreateRider = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/admin/v1/branches/${encodeURIComponent(branchId)}/riders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, password }),
      });
      setName("");
      setEmail("");
      setPhone("");
      setPassword("");
      setStatusMsg("Rider account created.");
      await loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not create rider.");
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
        `/admin/v1/branches/${encodeURIComponent(branchId)}/deliveries/${encodeURIComponent(delivery.id)}/${action}`,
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

  const handleRiderStatus = async (riderId: string, status: "active" | "suspended" | "revoked") => {
    try {
      await apiFetch(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/riders/${encodeURIComponent(riderId)}`,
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
          title={`Branch Deliveries (${deliveries.length})`}
          subtitle={branchId ? `Branch: ${branchId}` : "Select a branch"}
        />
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
            {deliveries.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-ink">
                    {d.orderId}{" "}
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
                      {eligibleRiders.map((r) => (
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
            ))}
          </div>
        )}
      </SurfaceCard>

      <SurfaceCard>
        <WidgetHeader
          title={`Branch Riders (${riders.length})`}
          subtitle="Create and manage rider accounts for this branch"
        />
        <form onSubmit={handleCreateRider} className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            required
            placeholder="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="10-digit phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
          />
          <input
            required
            type="password"
            minLength={8}
            placeholder="Temp password (8+)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white"
          >
            Add Rider
          </button>
        </form>

        <div className="divide-y divide-border text-xs">
          {riders.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-semibold text-ink">
                  {r.name}{" "}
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
                    onClick={() => void handleRiderStatus(r.id, "active")}
                    className="rounded-lg border border-border px-2.5 py-1 font-semibold text-[#14663b]"
                  >
                    Activate
                  </button>
                )}
                {r.status === "active" && (
                  <button
                    type="button"
                    onClick={() => void handleRiderStatus(r.id, "suspended")}
                    className="rounded-lg border border-border px-2.5 py-1 font-semibold text-error"
                  >
                    Suspend
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </SurfaceCard>
    </div>
  );
}
