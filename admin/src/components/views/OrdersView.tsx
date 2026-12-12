"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  StatusBadge,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch, formatInr, OrderRecord } from "@/lib/api";

const ORDER_STATUSES = [
  "ORDER_PLACED",
  "CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
];

export function OrdersView() {
  const { selectedBranchId, searchQuery, setStatusMsg } = useAdmin();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ orders: OrderRecord[] }>("/admin/orders");
      setOrders(data.orders || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const updateOrderStatus = async (orderId: string, status: string) => {
    try {
      const data = await apiFetch<{ order: OrderRecord }>(
        `/admin/orders/${encodeURIComponent(orderId)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? data.order : o)));
      setConfirmCancelId(null);
      setStatusMsg(`Order ${orderId} updated to ${status.replaceAll("_", " ")}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update order.");
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (selectedBranchId && o.branchId !== selectedBranchId) return false;
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.branchName.toLowerCase().includes(q)
      );
    });
  }, [orders, selectedBranchId, statusFilter, searchQuery]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Orders</h1>
          <p className="text-sm text-muted">
            Manage incoming pickup and delivery orders in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by order status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-ink outline-none"
          >
            <option value="ALL">All statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadOrders()}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      <SurfaceCard>
        <WidgetHeader
          title="Order Queue"
          subtitle={`${filtered.length} order(s) matching current filters`}
        />

        {loading ? (
          <DashboardSkeleton lines={6} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadOrders()} />
        ) : filtered.length === 0 ? (
          <DashboardEmptyState
            title="No orders found"
            description="Orders will appear here as customers place them."
          />
        ) : (
          <div className="divide-y divide-border">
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
                      {order.fulfillment}
                    </span>
                    <span className="text-xs text-muted">{order.branchName}</span>
                  </div>
                  <p className="text-xs text-ink">
                    <span className="font-semibold">{order.customerName}</span> ·{" "}
                    {order.customerPhone}
                    {order.deliveryAddress ? ` · ${order.deliveryAddress}` : ""}
                  </p>
                  <p className="text-xs text-muted">
                    {order.lines.map((l) => `${l.name} × ${l.quantity}`).join(", ")}
                  </p>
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

                  <select
                    aria-label={`Update status for ${order.id}`}
                    value={order.status}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next === "CANCELLED") {
                        setConfirmCancelId(order.id);
                      } else {
                        void updateOrderStatus(order.id, next);
                      }
                    }}
                    className="rounded-full border border-border bg-subtle px-3 py-1.5 text-xs font-semibold text-ink outline-none focus:border-brand"
                  >
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>

                  {confirmCancelId === order.id && (
                    <div className="flex items-center gap-2 rounded-full border border-[#F3C8CD] bg-[#FCECED] px-3 py-1">
                      <span className="text-[11px] font-semibold text-error">
                        Cancel order?
                      </span>
                      <button
                        type="button"
                        onClick={() => void updateOrderStatus(order.id, "CANCELLED")}
                        className="rounded-full bg-error px-2.5 py-0.5 text-[11px] font-semibold text-white"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(null)}
                        className="text-[11px] font-medium text-ink underline"
                      >
                        Keep
                      </button>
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
