"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { StatusBadge, type BadgeStatus } from "@/components/ui/StatusBadge";
import { buildAuthHref } from "@/lib/safeRedirect";

interface OrderLineItem {
  productId: string;
  name: string;
  quantity: number;
  unitRate?: number | null;
  lineSubtotal?: number | null;
  packMultiplier?: number | null;
}

interface CustomerOrderItem {
  id: string;
  branchName?: string;
  fulfillment: string;
  paymentMethod?: string;
  paymentStatus?: string;
  couponCode?: string;
  discountAmountInr?: number;
  originalSubtotalInr?: number;
  payableTotalInr?: number;
  knownSubtotal: number;
  hasUnlistedRates?: boolean;
  status: string;
  lines?: OrderLineItem[];
  createdAt: string;
}

type StatusFilter = "all" | "active" | "completed" | "cancelled";

const COMPLETED_STATUSES = new Set(["COMPLETED", "DELIVERED", "HANDED_OVER"]);
const CANCELLED_STATUSES = new Set(["REJECTED", "CANCELLED"]);

function getFilterGroup(status: string): Exclude<StatusFilter, "all"> {
  const s = status.toUpperCase();
  if (COMPLETED_STATUSES.has(s)) return "completed";
  if (CANCELLED_STATUSES.has(s)) return "cancelled";
  return "active";
}

function getBadgeStatus(status: string): BadgeStatus {
  const s = status.toUpperCase();
  if (COMPLETED_STATUSES.has(s)) return "Success";
  if (CANCELLED_STATUSES.has(s)) return "Error";
  return "Warning";
}

function formatStatusLabel(status: string): string {
  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatFulfillment(mode: string): string {
  if (mode === "dine_in") return "Dine-In";
  if (mode === "pickup") return "Pickup";
  if (mode === "delivery") return "Delivery";
  return formatStatusLabel(mode);
}

function formatPayment(method?: string, status?: string): string {
  const methodLabel =
    method === "cod"
      ? "Cash on Delivery"
      : method === "pay_at_counter"
        ? "Pay at Counter"
        : "";
  if (!methodLabel) return "";
  if (!status) return methodLabel;
  return `${methodLabel} (${formatStatusLabel(status)})`;
}

function formatOrderDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function getOrderCounts(lines: OrderLineItem[] = []): {
  uniqueProducts: number;
  totalQty: number;
} {
  const ids = new Set<string>();
  let totalQty = 0;
  for (const line of lines) {
    if (line.productId) ids.add(line.productId);
    totalQty += Number(line.quantity) || 0;
  }
  return { uniqueProducts: ids.size, totalQty };
}

export function OrdersClient() {
  const router = useRouter();
  const { customer, loading, authedFetch } = useCustomerAuth();
  const [orders, setOrders] = useState<CustomerOrderItem[]>([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!loading && !customer) {
      router.replace(buildAuthHref("/login", "/orders"));
    }
  }, [loading, customer, router]);

  const loadOrders = useCallback(async () => {
    if (!customer) return;
    setFetching(true);
    setError(null);
    try {
      const res = await authedFetch("/customer/orders?limit=100");
      if (res.status === 401) {
        router.replace(buildAuthHref("/login", "/orders", { reason: "session-expired" }));
        return;
      }
      if (!res.ok) {
        setError("We could not load your orders right now. Please try again.");
        return;
      }
      const data = (await res.json()) as { orders?: CustomerOrderItem[] };
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setError("Couldn't load your orders right now. Please try again.");
    } finally {
      setFetching(false);
    }
  }, [authedFetch, customer, router]);

  useEffect(() => {
    setOrders([]);
    if (customer) {
      void loadOrders();
    }
  }, [customer?.id, loadOrders]);

  const counts = useMemo(() => {
    const out = { all: orders.length, active: 0, completed: 0, cancelled: 0 };
    for (const o of orders) {
      out[getFilterGroup(o.status)] += 1;
    }
    return out;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (filter !== "all" && getFilterGroup(order.status) !== filter) {
        return false;
      }
      if (!q) return true;
      if (order.id.toLowerCase().includes(q)) return true;
      if (order.branchName?.toLowerCase().includes(q)) return true;
      return (order.lines ?? []).some((l) => l.name.toLowerCase().includes(q));
    });
  }, [orders, filter, query]);

  if (loading || !customer) {
    return (
      <div className="min-h-[65vh] bg-[#FFF9F3] px-4 py-16">
        <div className="mx-auto max-w-5xl rounded-2xl border border-[#EFE3D7] bg-white p-8 text-center text-sm text-grey">
          {loading ? "Loading your orders…" : "Taking you to sign in…"}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] bg-[#FFF9F3] py-10 sm:py-14">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EBDCCB] pb-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-charcoal">
              <Package className="h-4 w-4 text-saffron" aria-hidden="true" />
              Order History
            </p>
            <span
              aria-hidden="true"
              className="mt-2 block h-[3px] w-10 rounded-full bg-saffron"
            />
            <h1 className="mt-3 font-serif text-3xl font-bold tracking-tight text-charcoal sm:text-4xl">
              Your <span className="text-saffron">Orders</span>
            </h1>
            <p className="mt-1.5 text-sm text-grey">
              Follow live status updates and review past orders linked to your account.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadOrders()}
              disabled={fetching}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E6D5C5] bg-white px-4 text-xs font-bold text-charcoal transition hover:border-saffron hover:text-saffron disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <Link
              href="/menu"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-saffron px-4 text-xs font-bold text-white transition hover:bg-saffron-deep"
            >
              <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
              Order Food
            </Link>
          </div>
        </div>

        {/* Filters & search */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Filter orders by status"
            className="no-scrollbar flex gap-2 overflow-x-auto overscroll-x-contain pb-1 sm:pb-0"
          >
            {(
              [
                { id: "all", label: `All (${counts.all})` },
                { id: "active", label: `Active (${counts.active})` },
                { id: "completed", label: `Completed (${counts.completed})` },
                { id: "cancelled", label: `Cancelled (${counts.cancelled})` },
              ] as const
            ).map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  aria-pressed={active}
                  className={`min-h-[38px] shrink-0 rounded-full px-4 text-xs font-bold transition ${
                    active
                      ? "bg-saffron text-white"
                      : "border border-[#E6D5C5] bg-white text-charcoal hover:border-saffron/60"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <label className="relative flex w-full items-center sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-saffron"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order ID or dish..."
              aria-label="Search orders"
              className="h-10 w-full rounded-xl border border-[#E6D5C5] bg-white pl-9 pr-3 text-xs font-medium text-charcoal placeholder:text-grey/80 outline-none transition focus:border-saffron"
            />
          </label>
        </div>

        {/* Content */}
        <div className="mt-6 space-y-4">
          {error ? (
            <div
              role="alert"
              className="flex flex-col items-center rounded-2xl border border-[#F3C8CD] bg-white px-6 py-14 text-center"
            >
              <AlertCircle className="h-7 w-7 text-error" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-charcoal">{error}</p>
              <button
                type="button"
                onClick={() => void loadOrders()}
                className="mt-4 inline-flex min-h-[40px] items-center rounded-xl bg-saffron px-5 text-xs font-bold text-white hover:bg-saffron-deep"
              >
                Try Again
              </button>
            </div>
          ) : fetching && orders.length === 0 ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading orders">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-2xl border border-[#EFE3D7] bg-white/80"
                />
              ))}
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#DFCBB8] bg-white/80 px-6 py-16 text-center">
              <ShoppingBag className="h-8 w-8 text-saffron/70" aria-hidden="true" />
              <h2 className="mt-3 font-serif text-2xl font-bold text-charcoal">
                {orders.length === 0 ? "No orders yet" : "No matching orders"}
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-grey">
                {orders.length === 0
                  ? "When you place an order with MFC, it will appear right here for easy tracking."
                  : "Try clearing your search or choosing another status filter."}
              </p>
              <Link
                href="/menu"
                className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-saffron px-6 text-sm font-bold text-white transition hover:bg-saffron-deep"
              >
                Browse Menu
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const { uniqueProducts, totalQty } = getOrderCounts(order.lines);
              const total = order.payableTotalInr ?? order.knownSubtotal;
              const dateLabel = formatOrderDate(order.createdAt);
              const paymentLabel = formatPayment(order.paymentMethod, order.paymentStatus);
              const lines = order.lines ?? [];
              const previewLines = lines.slice(0, 3);
              const extraLines = Math.max(0, lines.length - previewLines.length);

              return (
                <article
                  key={order.id}
                  className="rounded-2xl border border-[#EFE3D7] bg-white p-5 shadow-[0_6px_18px_rgba(24,24,27,0.04)] transition hover:border-saffron/45"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-mono text-sm font-bold text-charcoal sm:text-base">
                          {order.id}
                        </h2>
                        <StatusBadge
                          status={getBadgeStatus(order.status)}
                          label={formatStatusLabel(order.status)}
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-grey">
                        <span>{formatFulfillment(order.fulfillment)}</span>
                        {order.branchName ? ` · ${order.branchName}` : ""}
                        {dateLabel ? ` · ${dateLabel}` : ""}
                      </p>
                      {paymentLabel && (
                        <p className="mt-0.5 text-xs text-grey">{paymentLabel}</p>
                      )}
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-lg font-extrabold tabular-nums text-charcoal">
                        ₹{total}
                        {order.hasUnlistedRates ? "+" : ""}
                      </p>
                      {order.discountAmountInr && order.discountAmountInr > 0 ? (
                        <p className="text-[11px] font-semibold text-leaf tabular-nums">
                          {order.couponCode ? `${order.couponCode} · ` : ""}
                          Saved ₹{order.discountAmountInr}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {lines.length > 0 && (
                    <div className="mt-4 rounded-xl border border-[#F3E9DE] bg-[#FFFBF7] px-3.5 py-2.5">
                      <ul className="space-y-1 text-xs text-[#4A3B33]">
                        {previewLines.map((line, idx) => (
                          <li
                            key={`${order.id}-${line.productId}-${line.packMultiplier ?? 1}-${idx}`}
                            className="flex items-center justify-between gap-3"
                          >
                            <span className="truncate">
                              <span className="font-bold text-charcoal tabular-nums">
                                {line.quantity}×
                              </span>{" "}
                              {line.name}
                              {line.packMultiplier && line.packMultiplier > 1
                                ? ` (Pack of ${line.packMultiplier})`
                                : ""}
                            </span>
                            {typeof line.lineSubtotal === "number" && (
                              <span className="shrink-0 font-semibold tabular-nums text-charcoal">
                                ₹{line.lineSubtotal}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                      {extraLines > 0 && (
                        <p className="mt-1.5 text-[11px] font-medium text-grey">
                          + {extraLines} more line item{extraLines === 1 ? "" : "s"}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3E9DE] pt-3.5">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-grey">
                      {uniqueProducts > 0 && (
                        <span>
                          <strong className="font-semibold text-charcoal tabular-nums">
                            {uniqueProducts}
                          </strong>{" "}
                          {uniqueProducts === 1 ? "product" : "products"}
                        </span>
                      )}
                      {totalQty > 0 && (
                        <span>
                          <strong className="font-semibold text-charcoal tabular-nums">
                            {totalQty}
                          </strong>{" "}
                          {totalQty === 1 ? "unit" : "units"}
                        </span>
                      )}
                    </div>

                    <Link
                      href={`/orders/${encodeURIComponent(order.id)}`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-saffron px-4 text-xs font-bold text-white transition hover:bg-saffron-deep"
                    >
                      <span>Track Order</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
