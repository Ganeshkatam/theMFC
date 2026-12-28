"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bike,
  ClipboardList,
  Eye,
  LayoutGrid,
  RefreshCw,
  ShoppingBag,
  Users,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardErrorState,
  DashboardSkeleton,
  StatusBadge,
} from "@/components/ui/SurfaceCard";
import { apiFetch, formatInr, type OrderRecord } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";

interface TicketSummary {
  id: string;
  status: string;
}

interface DeliverySummary {
  id: string;
  status: string;
}

interface SessionSummary {
  id: string;
  status: string;
}

export function BranchManagerOverview() {
  const { user, branches, selectedBranchId } = useAdmin();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const branchId = useMemo(() => {
    if (
      selectedBranchId &&
      (access.allowedBranchIds === null || access.allowedBranchIds.includes(selectedBranchId))
    ) {
      return selectedBranchId;
    }
    return access.defaultBranchId || branches[0]?.id || "";
  }, [selectedBranchId, access.allowedBranchIds, access.defaultBranchId, branches]);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [deliveries, setDeliveries] = useState<DeliverySummary[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!branchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [ordRes, ktRes, delRes, sesRes] = await Promise.all([
        apiFetch<{ orders: OrderRecord[] }>("/admin/orders"),
        apiFetch<{ tickets: TicketSummary[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/kitchen/tickets`
        ),
        apiFetch<{ deliveries: DeliverySummary[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/deliveries`
        ).catch(() => ({ deliveries: [] })),
        apiFetch<{ sessions: SessionSummary[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/sessions`
        ).catch(() => ({ sessions: [] })),
      ]);
      setOrders((ordRes.orders || []).filter((o) => o.branchId === branchId));
      setTickets(ktRes.tickets || []);
      setDeliveries(delRes.deliveries || []);
      setSessions((sesRes.sessions || []).filter((s) => s.status === "open"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load branch overview.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const branchName = branches.find((b) => b.id === branchId)?.shortName || branchId;
  const pendingOrders = orders.filter((o) => o.status === "SUBMITTED");
  const activeKitchen = tickets.filter(
    (t) => t.status === "QUEUED" || t.status === "IN_PREPARATION"
  ).length;
  const activeDeliveries = deliveries.filter(
    (d) => !["DELIVERED", "CANCELLED", "FAILED"].includes(d.status)
  ).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            Branch Operations Overview
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            {branchName || "Your Branch"}
          </h1>
          <p className="text-xs text-muted">
            Live queue status, table occupancy, and branch coordination.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-border bg-white p-5">
          <DashboardSkeleton lines={5} />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-border bg-white p-5">
          <DashboardErrorState message={error} onRetry={() => void load()} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "Pending Review",
                value: pendingOrders.length,
                href: "/manager/orders",
                icon: ShoppingBag,
                accent: pendingOrders.length > 0 ? "text-brand" : "text-ink",
              },
              {
                label: "Active Kitchen",
                value: activeKitchen,
                href: "/manager/kitchen-monitor",
                icon: Eye,
                accent: "text-ink",
              },
              {
                label: "Open Tables",
                value: sessions.length,
                href: "/manager/tables",
                icon: LayoutGrid,
                accent: "text-ink",
              },
              {
                label: "Active Deliveries",
                value: activeDeliveries,
                href: "/manager/deliveries",
                icon: Bike,
                accent: "text-ink",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.label}
                  href={card.href}
                  className="group rounded-2xl border border-border bg-white p-4 shadow-[0_1px_4px_rgba(28,31,38,0.03)] transition hover:border-brand/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 text-[11px] font-bold uppercase leading-tight tracking-[0.08em] text-muted">
                      {card.label}
                    </span>
                    <Icon className="h-4 w-4 shrink-0 text-brand/80" aria-hidden="true" />
                  </div>
                  <p className={`mt-2 text-2xl font-extrabold tabular-nums ${card.accent}`}>
                    {card.value}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-muted group-hover:text-brand">
                    Open <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded-2xl border border-border bg-white p-5 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-ink">
                    Orders Awaiting Review ({pendingOrders.length})
                  </h2>
                  <p className="text-xs text-muted">
                    Accept or reject incoming orders for {branchName}.
                  </p>
                </div>
                <Link
                  href="/manager/orders"
                  className="inline-flex min-h-9 shrink-0 items-center whitespace-nowrap px-1 text-xs font-semibold text-brand hover:underline"
                >
                  View all →
                </Link>
              </div>
              {pendingOrders.length === 0 ? (
                <p className="rounded-xl bg-page px-4 py-8 text-center text-xs text-muted">
                  All incoming orders have been reviewed.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {pendingOrders.slice(0, 6).map((o) => (
                    <li
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-ink">{o.id}</span>
                          <StatusBadge status={o.status} />
                          <span className="capitalize text-muted">
                            {o.fulfillment.replaceAll("_", " ")}
                          </span>
                        </div>
                        <p className="mt-0.5 text-muted">
                          {o.customerName} · {o.lines.length} item(s)
                        </p>
                      </div>
                      <span className="font-bold tabular-nums text-ink">
                        {formatInr(o.knownSubtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-white p-5">
              <h2 className="text-sm font-bold text-ink">Branch Management</h2>
              <p className="text-xs text-muted">Direct shortcuts scoped to {branchName}.</p>
              <div className="mt-3 space-y-2">
                {[
                  { href: "/manager/catalog", label: "Stock & Availability", icon: ClipboardList },
                  { href: "/manager/staff", label: "Branch Staff & Invites", icon: Users },
                  { href: "/manager/kitchen-monitor", label: "Kitchen Monitor (Read-Only)", icon: Eye },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="flex items-center justify-between rounded-xl border border-border bg-page px-3.5 py-2.5 text-xs font-semibold text-ink transition hover:border-brand/40 hover:bg-brand-soft/40"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Icon className="h-4 w-4 text-brand" aria-hidden="true" />
                        {link.label}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
