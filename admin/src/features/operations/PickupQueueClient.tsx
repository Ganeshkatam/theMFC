"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapPin, RefreshCw } from "lucide-react";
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

interface QueueOrderLine {
  productId: string;
  name: string;
  quantity: number;
  unit: string;
  lineSubtotal: number | null;
}

interface PickupItem {
  id: string;
  orderId: string;
  branchId: string;
  customerName: string | null;
  customerPhone: string | null;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paidAt?: string | null;
  paymentCollectedAmountInr?: number | null;
  knownSubtotal: number | null;
  hasUnlistedRates: boolean;
  instructions: string | null;
  lines: QueueOrderLine[];
  kitchenStatus: string;
  status: string;
  createdAt: string;
}

export function PickupQueueClient() {
  const { user, branches, selectedBranchId, setStatusMsg } = useAdmin();
  const allowedBranchIds = useMemo(() => resolveAdminAccess(user).allowedBranchIds, [user]);
  const targetBranchIds = useMemo(
    () => resolveTargetBranchIds(selectedBranchId, branches, allowedBranchIds),
    [selectedBranchId, branches, allowedBranchIds]
  );
  const isAllBranchesView = targetBranchIds.length > 1;
  const [queue, setQueue] = useState<PickupItem[]>([]);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [collectingOrderId, setCollectingOrderId] = useState<string | null>(null);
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

  const loadQueue = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (targetBranchIds.length === 0) {
        setQueue([]);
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
        const settled = await Promise.allSettled(
          targetBranchIds.map(async (bId) => {
            const data = await apiFetch<{ queue: PickupItem[] }>(
              `/admin/v1/branches/${encodeURIComponent(bId)}/pickup-queue`
            );
            return (data.queue || []).map((q) => ({ ...q, branchId: q.branchId || bId }));
          })
        );
        const merged = mergeBranchResults(
          targetBranchIds,
          settled,
          "Failed to load pickup queue."
        );
        if (merged.failedBranchIds.length === targetBranchIds.length) {
          if (!silent || !hasLoadedRef.current) {
            setQueue([]);
            setError(merged.firstError || "Failed to load pickup queue.");
          }
        } else {
          const sorted = [...merged.items].sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
          setQueue(sorted);
          setError("");
          hasLoadedRef.current = true;
          if (merged.failedBranchIds.length > 0) {
            const names = merged.failedBranchIds
              .map((id) => getBranchLabel(branches, id))
              .join(", ");
            setPartialWarning(`Could not load pickup queue for: ${names}.`);
          } else {
            setPartialWarning("");
          }
        }
      } catch (err) {
        if (!silent || !hasLoadedRef.current) {
          setError(err instanceof Error ? err.message : "Failed to load pickup queue.");
        }
      } finally {
        inFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [targetBranchIds, branches]
  );

  useEffect(() => {
    void loadQueue();
    if (targetBranchIds.length === 0) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadQueue({ silent: true });
    }, 15_000);
    return () => window.clearInterval(id);
  }, [loadQueue, targetBranchIds]);

  const completeHandover = async (item: PickupItem) => {
    const verificationCode = (codes[item.orderId] || "").trim();
    if (!/^\d{6}$/.test(verificationCode)) {
      setStatusMsg("Enter the customer's 6-digit verification code.");
      return;
    }
    try {
      await apiFetch(
        `/admin/v1/branches/${encodeURIComponent(item.branchId)}/pickup/${encodeURIComponent(item.orderId)}/handover`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ verificationCode }),
        }
      );
      setQueue((prev) => prev.filter((q) => q.orderId !== item.orderId));
      setStatusMsg(`Pickup order ${item.orderId} handed over successfully.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Handover verification failed.");
    }
  };

  const collectCounterPayment = async (item: PickupItem) => {
    if (collectingOrderId === item.orderId) return;
    setCollectingOrderId(item.orderId);
    try {
      const res = await apiFetch<{ amountInr: number; paidAt: string }>(
        `/admin/v1/branches/${encodeURIComponent(item.branchId)}/orders/${encodeURIComponent(item.orderId)}/payment/collect`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      setQueue((prev) =>
        prev.map((q) =>
          q.orderId === item.orderId
            ? {
                ...q,
                paymentStatus: "paid",
                paidAt: res.paidAt,
                paymentCollectedAmountInr: res.amountInr,
              }
            : q
        )
      );
      setStatusMsg(`Recorded counter payment of ₹${res.amountInr} for ${item.orderId}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not record payment.");
    } finally {
      setCollectingOrderId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Pickup Handover</h1>
          <p className="text-sm text-muted">
            Verify the customer&apos;s 6-digit code to complete counter handover.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue({ silent: true })}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-brand" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      <SurfaceCard>
        <WidgetHeader
          title={`Ready Pickup Queue (${queue.length})`}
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
          <DashboardErrorState message={error} onRetry={() => void loadQueue()} />
        ) : queue.length === 0 ? (
          <DashboardEmptyState
            title="No pickup orders waiting"
            description="Orders ready for counter collection will appear here."
          />
        ) : (
          <div className="divide-y divide-border">
            {queue.map((item) => (
              <div
                key={item.orderId}
                className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-ink">
                    {item.orderId}
                    {isAllBranchesView && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-border bg-page px-2 py-0.5 text-[10px] font-semibold text-ink">
                        <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden="true" />
                        {getBranchLabel(branches, item.branchId)}
                      </span>
                    )}
                    {item.knownSubtotal !== null && item.knownSubtotal > 0 && (
                      <span className="ml-2 text-xs font-semibold tabular-nums text-brand">
                        ₹{item.knownSubtotal}{item.hasUnlistedRates ? "+" : ""}
                      </span>
                    )}
                    <span className="ml-2 rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold text-ink">
                      {formatPaymentMethod(item.paymentMethod || "pay_at_counter")}
                    </span>
                    <span
                      className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${paymentStatusBadgeClass(item.paymentStatus)}`}
                    >
                      {formatPaymentStatus(item.paymentStatus)}
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    {item.customerName || "Customer"}
                    {item.customerPhone ? ` · ${item.customerPhone}` : ""} · Kitchen:{" "}
                    {item.kitchenStatus || item.status || "READY"}
                  </p>
                  {item.lines && item.lines.length > 0 && (
                    <p className="text-[11px] text-ink">
                      {item.lines.map((l) => `${l.quantity} × ${l.name}`).join(", ")}
                    </p>
                  )}
                  {item.instructions && (
                    <p className="text-[11px] italic text-muted">
                      Note: {item.instructions}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {item.paymentMethod !== "cod" && item.paymentStatus !== "paid" && (
                    item.hasUnlistedRates || !item.knownSubtotal || item.knownSubtotal <= 0 ? (
                      <span className="rounded-lg bg-[#FDF3E7] px-2.5 py-1.5 text-[11px] font-semibold text-[#9e5705]">
                        Unresolved pricing
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={collectingOrderId === item.orderId}
                        onClick={() => void collectCounterPayment(item)}
                        className="min-h-9 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {collectingOrderId === item.orderId
                          ? "Saving…"
                          : `Mark Paid (₹${item.knownSubtotal})`}
                      </button>
                    )
                  )}
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    aria-label={`6-digit handover code for ${item.orderId}`}
                    placeholder="6-digit code"
                    value={codes[item.orderId] || ""}
                    onChange={(e) =>
                      setCodes((prev) => ({ ...prev, [item.orderId]: e.target.value }))
                    }
                    className="h-9 w-32 rounded-lg border border-border bg-card px-3 py-1.5 text-xs tracking-widest text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => void completeHandover(item)}
                    className="min-h-9 rounded-lg bg-[#14663b] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Complete Handover
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
