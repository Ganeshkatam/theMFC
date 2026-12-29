"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  CalendarClock,
  ClipboardList,
  Clock,
  Eye,
  IndianRupee,
  LayoutGrid,
  PackageX,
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
import {
  apiFetch,
  formatInr,
  type AnalyticsOverview,
  type OrderRecord,
} from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";

interface TicketSummary {
  id: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

interface DeliverySummary {
  id: string;
  status: string;
}

interface SessionSummary {
  id: string;
  status: string;
}

interface ReservationSummary {
  id: string;
  status: string;
}

interface CatalogueSummary {
  id: string;
  available?: boolean;
  effectiveAvailable?: boolean;
  stockQty?: number | null;
  effectiveStockQty?: number | null;
  effectiveLowStockThreshold?: number | null;
  lowStockThreshold?: number | null;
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
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [deliveries, setDeliveries] = useState<DeliverySummary[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [reservations, setReservations] = useState<ReservationSummary[]>([]);
  const [catalogue, setCatalogue] = useState<CatalogueSummary[]>([]);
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
      const [ordRes, ovRes, ktRes, delRes, sesRes, resvRes, catRes] = await Promise.all([
        apiFetch<{ orders: OrderRecord[] }>(
          `/admin/orders?branchId=${encodeURIComponent(branchId)}`
        ),
        apiFetch<AnalyticsOverview>(
          `/admin/analytics/overview?period=today&branchId=${encodeURIComponent(branchId)}`
        ).catch(() => null),
        apiFetch<{ tickets: TicketSummary[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/kitchen/tickets`
        ),
        apiFetch<{ deliveries: DeliverySummary[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/deliveries`
        ).catch(() => ({ deliveries: [] })),
        apiFetch<{ sessions: SessionSummary[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/sessions`
        ).catch(() => ({ sessions: [] })),
        apiFetch<{ reservations: ReservationSummary[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/reservations`
        ).catch(() => ({ reservations: [] })),
        apiFetch<{ items: CatalogueSummary[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue`
        ).catch(() => ({ items: [] })),
      ]);
      setOrders((ordRes.orders || []).filter((o) => o.branchId === branchId));
      setAnalytics(ovRes);
      setTickets(ktRes.tickets || []);
      setDeliveries(delRes.deliveries || []);
      setSessions((sesRes.sessions || []).filter((s) => s.status === "open"));
      setReservations(resvRes.reservations || []);
      setCatalogue(catRes.items || []);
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
  const acceptedOrders = orders.filter((o) => o.status === "ACCEPTED");
  const nowMs = Date.now();
  const delayedTickets = tickets.filter((t) => {
    if (t.status === "QUEUED" && t.createdAt) {
      return Math.floor((nowMs - new Date(t.createdAt).getTime()) / 60_000) >= 15;
    }
    if (t.status === "IN_PREPARATION" && t.updatedAt) {
      return Math.floor((nowMs - new Date(t.updatedAt).getTime()) / 60_000) >= 20;
    }
    return false;
  }).length;
  const activeKitchen = tickets.filter(
    (t) => t.status === "QUEUED" || t.status === "IN_PREPARATION"
  ).length;
  const activeDeliveries = deliveries.filter(
    (d) => !["DELIVERED", "CANCELLED", "FAILED"].includes(d.status)
  ).length;
  const pendingReservations = reservations.filter((r) => r.status === "pending").length;
  const confirmedReservations = reservations.filter((r) => r.status === "confirmed").length;
  const unavailableCount = catalogue.filter(
    (i) => !(i.effectiveAvailable ?? i.available ?? true)
  ).length;
  const lowOrOutStock = catalogue.filter((i) => {
    const qty = i.effectiveStockQty ?? i.stockQty;
    if (qty === null || qty === undefined) return false;
    const thr = i.effectiveLowStockThreshold ?? i.lowStockThreshold ?? 5;
    return qty <= thr;
  }).length;

  const alerts: { label: string; href: string; tone: "warn" | "danger" }[] = [];
  if (pendingOrders.length > 0) {
    alerts.push({
      label: `${pendingOrders.length} order(s) awaiting review`,
      href: "/manager/orders",
      tone: "warn",
    });
  }
  if (delayedTickets > 0) {
    alerts.push({
      label: `${delayedTickets} delayed kitchen ticket(s) (15m+)`,
      href: "/manager/kitchen-monitor",
      tone: "danger",
    });
  }
  if (pendingReservations > 0) {
    alerts.push({
      label: `${pendingReservations} reservation(s) pending approval`,
      href: "/manager/reservations",
      tone: "warn",
    });
  }
  if (lowOrOutStock > 0 || unavailableCount > 0) {
    alerts.push({
      label: `${lowOrOutStock} low/out-of-stock · ${unavailableCount} unavailable`,
      href: "/manager/catalog",
      tone: lowOrOutStock > 0 ? "danger" : "warn",
    });
  }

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
            Today&apos;s branch activity, kitchen pacing, reservations, stock alerts, and team controls.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle"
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
          {/* Operational Alerts Strip */}
          {alerts.length > 0 && (
            <section
              aria-label="Operational alerts"
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#F3D9B1] bg-[#FDF8F0] p-3.5"
            >
              <span className="inline-flex items-center gap-1.5 pr-1 text-[11px] font-bold uppercase tracking-[0.1em] text-[#9E5705]">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Action Needed
              </span>
              {alerts.map((a) => (
                <Link
                  key={a.label}
                  href={a.href}
                  className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold transition hover:opacity-90 ${
                    a.tone === "danger"
                      ? "bg-[#FCECED] text-error ring-1 ring-[#F3C8CD]"
                      : "bg-white text-[#9E5705] ring-1 ring-[#F3D9B1]"
                  }`}
                >
                  {a.label}
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              ))}
            </section>
          )}

          {/* Priority Branch KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            {[
              {
                label: "Today Subtotal",
                value: analytics ? formatInr(analytics.knownSubtotal.amountInr) : "—",
                sub: analytics ? `${analytics.orders.total} orders` : "Branch snapshot",
                href: "/manager/orders",
                icon: IndianRupee,
                accent: "text-brand",
              },
              {
                label: "Pending Review",
                value: String(pendingOrders.length),
                sub: `${acceptedOrders.length} accepted`,
                href: "/manager/orders",
                icon: ShoppingBag,
                accent: pendingOrders.length > 0 ? "text-brand" : "text-ink",
              },
              {
                label: "Kitchen Queue",
                value: String(activeKitchen),
                sub: delayedTickets > 0 ? `${delayedTickets} delayed` : "On schedule",
                href: "/manager/kitchen-monitor",
                icon: delayedTickets > 0 ? Clock : Eye,
                accent: delayedTickets > 0 ? "text-error" : "text-ink",
              },
              {
                label: "Open Tables",
                value: String(sessions.length),
                sub: "Live sessions",
                href: "/manager/tables",
                icon: LayoutGrid,
                accent: "text-ink",
              },
              {
                label: "Reservations",
                value: String(pendingReservations + confirmedReservations),
                sub: `${pendingReservations} pending`,
                href: "/manager/reservations",
                icon: CalendarClock,
                accent: pendingReservations > 0 ? "text-warning" : "text-ink",
              },
              {
                label: "Stock Issues",
                value: String(lowOrOutStock + unavailableCount),
                sub: `${activeDeliveries} active deliveries`,
                href: "/manager/catalog",
                icon: lowOrOutStock > 0 ? PackageX : Bike,
                accent: lowOrOutStock > 0 ? "text-error" : "text-ink",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.label}
                  href={card.href}
                  className="group rounded-2xl border border-border bg-white p-3.5 shadow-[0_1px_4px_rgba(28,31,38,0.03)] transition hover:border-brand/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 text-[10px] font-bold uppercase leading-tight tracking-[0.08em] text-muted">
                      {card.label}
                    </span>
                    <Icon className="h-3.5 w-3.5 shrink-0 text-brand/80" aria-hidden="true" />
                  </div>
                  <p className={`mt-2 text-2xl font-extrabold tabular-nums ${card.accent}`}>
                    {card.value}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-muted group-hover:text-brand">
                    {card.sub}
                  </p>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded-2xl border border-border bg-white p-5 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between gap-2">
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
                  View all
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
              <h2 className="text-sm font-bold text-ink">Branch Controls</h2>
              <p className="text-xs text-muted">Direct shortcuts scoped to {branchName}.</p>
              <div className="mt-3 space-y-2">
                {[
                  { href: "/manager/catalog", label: "Stock & Availability", icon: ClipboardList },
                  { href: "/manager/staff", label: "Branch Staff & Invites", icon: Users },
                  { href: "/manager/reservations", label: "Reservations Queue", icon: CalendarClock },
                  { href: "/manager/deliveries", label: "Deliveries & Riders", icon: Bike },
                  { href: "/manager/kitchen-monitor", label: "Kitchen Monitor (Read-Only)", icon: Eye },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="flex min-h-10 items-center justify-between rounded-xl border border-border bg-page px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-brand/40 hover:bg-brand-soft/40"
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
