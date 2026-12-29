"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Plus, RefreshCw, Search } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { resolveAdminAccess } from "@/lib/authz";
import { getBranchLabel } from "@/lib/branchScope";
import {
  loadScopedOrders,
  resolveOrderTargetBranches,
} from "@/features/orders/ordersLoader";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  StatusBadge,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import {
  apiFetch,
  formatInr,
  formatPaymentMethod,
  formatPaymentStatus,
  FulfillmentType,
  OrderRecord,
  paymentStatusBadgeClass,
} from "@/lib/api";

const ORDER_STATUSES = ["SUBMITTED", "ACCEPTED", "REJECTED"] as const;

export function OrdersView({
  newOrderHref,
}: {
  newOrderHref?: string;
} = {}) {
  const { user, branches, selectedBranchId, searchQuery, setStatusMsg } = useAdmin();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const canReviewOrders = access.canReviewOrders;
  const targetScope = useMemo(
    () =>
      resolveOrderTargetBranches({
        isOwner: access.isOwner,
        selectedBranchId,
        branches,
        allowedBranchIds: access.allowedBranchIds,
      }),
    [access.isOwner, selectedBranchId, branches, access.allowedBranchIds]
  );
  const scopeKey = `${targetScope.mode}:${targetScope.branchIds.join(",")}:${targetScope.unauthorized}`;
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [partialWarning, setPartialWarning] = useState("");
  const [localSearch, setLocalSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [fulfillmentFilter, setFulfillmentFilter] = useState<"ALL" | FulfillmentType>("ALL");
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [collectingOrderId, setCollectingOrderId] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    hasLoadedRef.current = false;
  }, [scopeKey]);

  const loadOrders = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (!hasLoadedRef.current) {
      setLoading(true);
      setError("");
    }
    setPartialWarning("");

    const result = await loadScopedOrders({
      target: targetScope,
      signal: controller.signal,
      fetcher: (url, init) => apiFetch<{ orders: OrderRecord[] }>(url, init),
    });

    if (result.aborted) return;

    if (result.unauthorized) {
      setOrders([]);
      setError(result.firstError || "No authorized branch access for orders.");
      setLoading(false);
      return;
    }

    if (
      result.failedBranchIds.length > 0 &&
      !result.partial
    ) {
      if (!hasLoadedRef.current) {
        setOrders([]);
        setError(result.firstError || "Failed to load orders.");
      } else {
        setPartialWarning(result.firstError || "Could not refresh orders.");
      }
    } else {
      setOrders(result.orders);
      setError("");
      hasLoadedRef.current = true;
      if (result.partial) {
        const names = result.failedBranchIds
          .map((id) => getBranchLabel(branches, id))
          .join(", ");
        setPartialWarning(`Incomplete results — could not load orders for: ${names}.`);
      } else {
        setPartialWarning("");
      }
    }
    setLoading(false);
  }, [targetScope, branches]);

  useEffect(() => {
    void loadOrders();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadOrders]);

  const updateOrderStatus = async (
    orderId: string,
    status: "ACCEPTED" | "REJECTED",
    expectedStatus: string,
    reason?: string
  ) => {
    try {
      const data = await apiFetch<{ order: OrderRecord }>(
        `/admin/orders/${encodeURIComponent(orderId)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status,
            expectedStatus,
            ...(status === "REJECTED"
              ? { reason: (reason || "Unable to fulfill").trim() }
              : {}),
          }),
        }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? data.order : o)));
      setConfirmCancelId(null);
      setRejectReason("");
      setStatusMsg(`Order ${orderId} updated to ${status}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update order.");
    }
  };

  const collectCounterPayment = async (order: OrderRecord) => {
    if (collectingOrderId === order.id) return;
    setCollectingOrderId(order.id);
    try {
      const data = await apiFetch<{ order: OrderRecord; amountInr: number }>(
        `/admin/v1/branches/${encodeURIComponent(order.branchId)}/orders/${encodeURIComponent(order.id)}/payment/collect`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      if (data.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? data.order : o)));
      }
      setStatusMsg(`Marked order ${order.id} paid (₹${data.amountInr} at counter).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not record payment.");
    } finally {
      setCollectingOrderId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return orders.filter((o) => {
      if (selectedBranchId && o.branchId !== selectedBranchId) return false;
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (fulfillmentFilter !== "ALL" && o.fulfillment !== fulfillmentFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.branchName.toLowerCase().includes(q) ||
        o.lines.some((l) => l.name.toLowerCase().includes(q))
      );
    });
  }, [orders, selectedBranchId, localSearch, searchQuery, statusFilter, fulfillmentFilter]);

  const hasActiveFilters =
    Boolean(localSearch.trim()) ||
    statusFilter !== "ALL" ||
    fulfillmentFilter !== "ALL";

  const clearFilters = () => {
    setLocalSearch("");
    setStatusFilter("ALL");
    setFulfillmentFilter("ALL");
  };

  const statusCounts = useMemo(() => {
    const counts = { ALL: 0, SUBMITTED: 0, ACCEPTED: 0, REJECTED: 0 };
    for (const o of orders) {
      if (selectedBranchId && o.branchId !== selectedBranchId) continue;
      counts.ALL += 1;
      if (o.status === "SUBMITTED") counts.SUBMITTED += 1;
      else if (o.status === "ACCEPTED") counts.ACCEPTED += 1;
      else if (o.status === "REJECTED") counts.REJECTED += 1;
    }
    return counts;
  }, [orders, selectedBranchId]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/80 pb-4">
        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-brand">
            Live Operations
          </p>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.025em] text-ink">
            Orders
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage incoming pickup, dine-in, and delivery orders in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {newOrderHref && access.canCreateAssistedOrder && (
            <Link
              href={newOrderHref}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-brand-hover"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Order
            </Link>
          )}
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-ink shadow-[0_1px_2px_rgba(28,31,38,0.04)] transition hover:border-border-strong hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Quick workload status tabs */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter orders by status">
        {(
          [
            { id: "ALL", label: "All Orders", count: statusCounts.ALL },
            { id: "SUBMITTED", label: "Submitted", count: statusCounts.SUBMITTED },
            { id: "ACCEPTED", label: "Accepted", count: statusCounts.ACCEPTED },
            { id: "REJECTED", label: "Rejected", count: statusCounts.REJECTED },
          ] as const
        ).map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              aria-pressed={active}
              className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? "border-brand bg-brand text-white shadow-xs"
                  : "border-border bg-white text-ink hover:border-border-strong hover:bg-subtle/60"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  active
                    ? "bg-white/25 text-white"
                    : tab.id === "SUBMITTED" && tab.count > 0
                    ? "bg-[#FDF3E7] text-warning"
                    : "bg-subtle text-muted"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      <SurfaceCard>
        {partialWarning && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[#F3D9B1] bg-[#FDF3E7] px-3.5 py-2 text-xs font-medium text-[#9e5705]"
          >
            {partialWarning}
          </div>
        )}
        <WidgetHeader
          title="Order Queue"
          subtitle={`${filtered.length} order(s) matching current filters`}
          action={
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="flex min-w-0 flex-1 items-center rounded-full border border-border bg-subtle px-3 py-1.5 sm:flex-initial">
                <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Search ID, customer, item…"
                  aria-label="Search orders"
                  className="w-full min-w-0 bg-transparent text-xs text-ink outline-none sm:w-44"
                />
              </div>
              <CustomSelect
                ariaLabel="Filter by fulfillment"
                value={fulfillmentFilter}
                onChange={(val) =>
                  setFulfillmentFilter(val as "ALL" | FulfillmentType)
                }
                options={[
                  { value: "ALL", label: "All fulfillment" },
                  { value: "pickup", label: "Pickup" },
                  { value: "delivery", label: "Delivery" },
                  { value: "dine_in", label: "Dine-In" },
                ]}
              />
              <CustomSelect
                ariaLabel="Filter by order status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "ALL", label: "All statuses" },
                  ...ORDER_STATUSES.map((s) => ({
                    value: s,
                    label: s.replaceAll("_", " "),
                  })),
                ]}
              />
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft"
                >
                  Clear filters
                </button>
              )}
            </div>
          }
        />

        {loading ? (
          <DashboardSkeleton lines={6} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadOrders()} />
        ) : filtered.length === 0 ? (
          <DashboardEmptyState
            title={orders.length === 0 ? "No orders yet" : "No matching orders"}
            description={
              orders.length === 0
                ? "Customer pickup and delivery orders will appear here."
                : "Try another search term, fulfillment, or status filter."
            }
            action={
              orders.length > 0 && hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-brand hover:bg-brand-soft"
                >
                  Clear filters
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="max-h-[540px] divide-y divide-border overflow-y-auto pr-1">
            {filtered.map((order) => (
              <div
                key={order.id}
                className="flex flex-col justify-between gap-4 py-4 first:pt-0 last:pb-0 lg:flex-row lg:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-ink">{order.id}</span>
                    <StatusBadge status={order.status} />
                    <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-medium capitalize text-muted">
                      {order.fulfillment.replaceAll("_", " ")}
                    </span>
                    <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                      {formatPaymentMethod(
                        order.paymentMethod ||
                          (order.fulfillment === "delivery" ? "cod" : "pay_at_counter")
                      )}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${paymentStatusBadgeClass(order.paymentStatus)}`}
                    >
                      {formatPaymentStatus(order.paymentStatus)}
                    </span>
                    <span className="text-xs text-muted">{order.branchName}</span>
                  </div>
                  <p className="text-xs text-ink">
                    <span className="font-semibold">{order.customerName}</span> ·{" "}
                    {order.customerPhone}
                    {order.deliveryAddress ? ` · ${order.deliveryAddress}` : ""}
                    {order.fulfillment === "dine_in" && order.dineInSessionId
                      ? ` · Session ${order.dineInSessionId}`
                      : ""}
                  </p>
                  <p className="text-xs text-muted">
                    {order.lines.map((l) => `${l.name} × ${l.quantity}`).join(", ")}
                  </p>
                  {order.instructions && (
                    <p className="text-[11px] italic text-muted">
                      Note: {order.instructions}
                    </p>
                  )}
                  {order.rejectionReason && (
                    <p className="text-[11px] font-semibold text-error">
                      Rejected: {order.rejectionReason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-left lg:text-right">
                    <p className="text-sm font-bold tabular-nums text-ink">
                      {formatInr(order.knownSubtotal)}
                    </p>
                    {order.hasUnlistedRates && (
                      <p className="text-[11px] text-warning">+ unlisted-rate items</p>
                    )}
                  </div>

                  {order.status === "SUBMITTED" ? (
                    !canReviewOrders ? (
                      <span className="rounded-full bg-[#FDF3E7] px-3 py-1 text-[11px] font-semibold text-[#9E5705]">
                        Awaiting review
                      </span>
                    ) : confirmCancelId === order.id ? (
                      <div className="flex flex-wrap items-center gap-2 rounded-full border border-[#F3C8CD] bg-[#FCECED] px-3 py-1">
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Rejection reason…"
                          aria-label="Rejection reason"
                          className="w-36 bg-transparent text-[11px] text-ink outline-none placeholder:text-error/70"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void updateOrderStatus(
                              order.id,
                              "REJECTED",
                              order.status,
                              rejectReason || "Unable to fulfill"
                            )
                          }
                          className="rounded-full bg-error px-2.5 py-0.5 text-[11px] font-semibold text-white"
                        >
                          Confirm Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmCancelId(null);
                            setRejectReason("");
                          }}
                          className="text-[11px] font-medium text-ink underline"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void updateOrderStatus(order.id, "ACCEPTED", order.status)
                          }
                          className="min-h-9 rounded-full bg-[#14663b] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmCancelId(order.id);
                            setRejectReason("");
                          }}
                          className="min-h-9 rounded-full border border-[#F3C8CD] bg-[#FCECED] px-4 py-1.5 text-xs font-semibold text-error hover:opacity-90"
                        >
                          Reject
                        </button>
                      </div>
                    )
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      {order.status === "ACCEPTED" &&
                        order.paymentMethod === "pay_at_counter" &&
                        order.paymentStatus !== "paid" && (
                          order.hasUnlistedRates || order.knownSubtotal <= 0 ? (
                            <span className="rounded-full bg-[#FDF3E7] px-3 py-1 text-[11px] font-semibold text-[#9e5705]">
                              Unresolved pricing
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={collectingOrderId === order.id}
                              onClick={() => void collectCounterPayment(order)}
                              className="min-h-9 rounded-full bg-[#14663b] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                            >
                              {collectingOrderId === order.id
                                ? "Saving…"
                                : `Mark Paid (${formatInr(order.knownSubtotal)})`}
                            </button>
                          )
                        )}
                      {order.paidAt && (
                        <span className="text-[11px] font-medium text-[#14663b]">
                          Paid {new Date(order.paidAt).toLocaleTimeString()}
                        </span>
                      )}
                      <span className="text-[11px] font-medium text-muted">
                        Final ({order.status})
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
