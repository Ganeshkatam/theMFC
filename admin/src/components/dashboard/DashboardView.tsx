"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Box,
  Clock,
  ConciergeBell,
  FileSpreadsheet,
  IndianRupee,
  Layers,
  PieChart,
  ShoppingBag,
  Store,
  Utensils,
} from "lucide-react";
import { DateRangePicker } from "@/components/ui/DateRangePicker";
import { useAdmin } from "@/components/AdminProvider";
import { MetricCard } from "@/components/ui/MetricCard";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import {
  AnalyticsBranches,
  AnalyticsCategories,
  AnalyticsFulfillment,
  AnalyticsOverview,
  AnalyticsTopProducts,
  AnalyticsTrend,
  apiFetch,
  buildAnalyticsQuery,
  DashboardPeriod,
  formatInr,
} from "@/lib/api";

interface WidgetState<T> {
  data: T | null;
  loading: boolean;
  error: string;
}

const PERIOD_OPTIONS: { id: DashboardPeriod; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "last_7_days", label: "7 days" },
  { id: "last_30_days", label: "30 days" },
  { id: "custom", label: "Custom" },
];

const PERIOD_LABELS: Record<DashboardPeriod, string> = {
  today: "Today",
  last_7_days: "Last 7 days",
  last_30_days: "Last 30 days",
  custom: "Custom range",
};

function useAnalyticsWidget<T>(
  endpoint: string,
  queryStr: string,
  enabled: boolean
): WidgetState<T> & { retry: () => void } {
  const [state, setState] = useState<WidgetState<T>>({
    data: null,
    loading: true,
    error: "",
  });
  const [nonce, setNonce] = useState(0);

  const retry = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState((prev) => ({
      ...prev,
      // Only show skeleton on initial load; keep previous data visible during silent updates
      loading: prev.data === null,
      error: prev.data === null ? "" : prev.error,
    }));

    apiFetch<T>(`${endpoint}?${queryStr}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setState({ data, loading: false, error: "" });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          data: prev.data,
          loading: false,
          error:
            prev.data === null
              ? err instanceof Error
                ? err.message
                : "Failed to load widget."
              : "",
        }));
      });

    return () => controller.abort();
  }, [endpoint, queryStr, enabled, nonce]);

  return { ...state, retry };
}

export function DashboardView() {
  const {
    branches,
    selectedBranchId,
    period,
    setPeriod,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
  } = useAdmin();

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const customValid =
    period !== "custom" ||
    (Boolean(startDate) && Boolean(endDate) && startDate <= endDate);

  const queryStr = buildAnalyticsQuery({
    period,
    branchId: selectedBranchId,
    startDate,
    endDate,
  });

  const activeBranchLabel = selectedBranchId
    ? branches.find((b) => b.id === selectedBranchId)?.shortName || selectedBranchId
    : "All branches";

  const overview = useAnalyticsWidget<AnalyticsOverview>(
    "/admin/analytics/overview",
    queryStr,
    customValid
  );
  const trend = useAnalyticsWidget<AnalyticsTrend>(
    "/admin/analytics/subtotal-trend",
    queryStr,
    customValid
  );
  const fulfillment = useAnalyticsWidget<AnalyticsFulfillment>(
    "/admin/analytics/fulfillment",
    queryStr,
    customValid
  );
  const topProducts = useAnalyticsWidget<AnalyticsTopProducts>(
    "/admin/analytics/top-products",
    queryStr,
    customValid
  );
  const categories = useAnalyticsWidget<AnalyticsCategories>(
    "/admin/analytics/categories",
    queryStr,
    customValid
  );
  const branchPerf = useAnalyticsWidget<AnalyticsBranches>(
    "/admin/analytics/branches",
    queryStr,
    customValid
  );

  return (
    <div className="space-y-6">
      {/* Executive Overview Header */}
      <section className="flex flex-col justify-between gap-4 border-b border-border/80 pb-5 lg:flex-row lg:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand">
              Manikanta Food Court
            </p>
            <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-brand">
              Owner
            </span>
          </div>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[34px]">
            Business Overview
          </h1>
          <p className="mt-1 text-sm text-muted">
            Executive workspace ·{" "}
            <span className="font-semibold text-ink">{activeBranchLabel}</span> ·{" "}
            <span>{PERIOD_LABELS[period]}</span>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
          <div
            role="group"
            aria-label="Reporting period"
            className="no-scrollbar inline-flex max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-full border border-border bg-white p-1 shadow-[0_2px_10px_rgba(28,31,38,0.04)]"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={period === opt.id}
                onClick={() => {
                  if (opt.id === "custom" && (!startDate || !endDate)) {
                    const end = new Date();
                    const start = new Date();
                    start.setDate(end.getDate() - 6);
                    const fmt = (d: Date) =>
                      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
                        2,
                        "0"
                      )}-${String(d.getDate()).padStart(2, "0")}`;
                    setStartDate(fmt(start));
                    setEndDate(fmt(end));
                  }
                  setPeriod(opt.id);
                }}
                className={`inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition ${
                  period === opt.id
                    ? "bg-brand text-white shadow-xs"
                    : "text-muted hover:bg-subtle hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {period === "custom" && (
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              onApply={(s, e) => {
                setStartDate(s);
                setEndDate(e);
              }}
            />
          )}

          <Link
            href="/owner/reports"
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-semibold text-ink shadow-[0_2px_8px_rgba(28,31,38,0.03)] transition hover:border-brand/40 hover:bg-brand-soft/40 hover:text-brand"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            Reports
          </Link>
        </div>
      </section>

      {!customValid && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F4DEC0] bg-[#FDF3E7] px-4 py-3 text-xs font-medium text-warning"
        >
          Select a valid start and end date (start date must be on or before end date) to load analytics.
        </div>
      )}

      {/* Priority KPI Row */}
      {overview.error ? (
        <DashboardErrorState message={overview.error} onRetry={overview.retry} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Known Subtotal"
            value={
              overview.data ? formatInr(overview.data.knownSubtotal.amountInr) : "₹—"
            }
            deltaPercent={overview.data?.knownSubtotal.deltaPercent}
            icon={<IndianRupee className="h-4.5 w-4.5" />}
            watermark={<Utensils className="h-16 w-16" />}
            loading={overview.loading}
            tone="brand"
            subtitle={
              overview.data && overview.data.knownSubtotal.unlistedOrderCount > 0
                ? `Verified order snapshots · excl. ${overview.data.knownSubtotal.unlistedOrderCount} unlisted`
                : "Verified order snapshots · excl. rejected"
            }
          />
          <MetricCard
            label="Total Orders"
            value={overview.data ? String(overview.data.orders.total) : "—"}
            deltaPercent={overview.data?.orders.deltaPercent}
            icon={<ShoppingBag className="h-4.5 w-4.5" />}
            watermark={<ShoppingBag className="h-16 w-16" />}
            loading={overview.loading}
            subtitle={
              overview.data && overview.data.orders.cancelledCount > 0
                ? `Selected period · ${overview.data.orders.cancelledCount} rejected excluded`
                : "Selected period"
            }
          />
          <Link
            href="/owner/orders"
            className="block rounded-[20px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <MetricCard
              label="Active Orders"
              value={overview.data ? String(overview.data.activeOrders) : "—"}
              icon={<Clock className="h-4.5 w-4.5" />}
              watermark={<ConciergeBell className="h-16 w-16" />}
              loading={overview.loading}
              tone={overview.data && overview.data.activeOrders > 0 ? "success" : "default"}
              subtitle="Submitted or accepted · view queue →"
            />
          </Link>
          <Link
            href="/owner/catalog"
            className="block rounded-[20px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <MetricCard
              label="Sold-Out Items"
              value={overview.data ? String(overview.data.soldOutItems) : "—"}
              icon={<AlertTriangle className="h-4.5 w-4.5" />}
              watermark={<Box className="h-16 w-16" />}
              loading={overview.loading}
              tone={overview.data && overview.data.soldOutItems > 0 ? "warning" : "default"}
              subtitle={
                overview.data
                  ? `Current menu snapshot · of ${overview.data.totalMenuItems} items`
                  : "Current menu snapshot"
              }
            />
          </Link>
        </div>
      )}

      {/* Business Performance: Subtotal Trend (8) + Fulfilment Mix (4) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SurfaceCard className="lg:col-span-8">
          <WidgetHeader
            icon={<BarChart3 className="h-4 w-4" />}
            title="Order Subtotal Trend"
            subtitle={
              trend.data
                ? `${trend.data.startDate} to ${trend.data.endDate} · Known subtotal (INR)`
                : "Current vs previous period (INR)"
            }
            action={
              <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-brand" aria-hidden="true" />
                  Current
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-chart-purple" aria-hidden="true" />
                  Previous
                </span>
              </div>
            }
          />

          {trend.loading ? (
            <DashboardSkeleton lines={6} />
          ) : trend.error ? (
            <DashboardErrorState message={trend.error} onRetry={trend.retry} />
          ) : !trend.data ||
            trend.data.series.every(
              (p) => p.currentSubtotalInr === 0 && p.previousSubtotalInr === 0
            ) ? (
            <DashboardEmptyState
              icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
              title="No order subtotals in this range"
              description="Select a different branch or date range to view order trends."
            />
          ) : (
            <SubtotalTrendChart
              series={trend.data.series}
              hoveredIdx={hoveredIdx}
              onHover={setHoveredIdx}
            />
          )}
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-4">
          <WidgetHeader
            icon={<PieChart className="h-4 w-4" />}
            title="Fulfilment Mix"
            subtitle="Pickup, delivery & other orders"
          />

          {fulfillment.loading ? (
            <DashboardSkeleton lines={5} />
          ) : fulfillment.error ? (
            <DashboardErrorState message={fulfillment.error} onRetry={fulfillment.retry} />
          ) : !fulfillment.data || fulfillment.data.totalOrders === 0 ? (
            <DashboardEmptyState
              title="No orders in this range"
              description="Pickup and delivery splits appear once orders are placed."
            />
          ) : (
            <FulfillmentDonut data={fulfillment.data} />
          )}
        </SurfaceCard>
      </div>

      {/* Operational Comparison: Branch Performance (5) + Top-Selling Dishes (7) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SurfaceCard className="lg:col-span-5">
          <WidgetHeader
            icon={<Store className="h-4 w-4" />}
            title="Branch Performance"
            subtitle="Known subtotal & orders by branch"
            action={
              <Link
                href="/owner/branches"
                className="inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border bg-subtle px-3 text-xs font-semibold text-ink transition hover:bg-brand-soft hover:text-brand"
              >
                Branches
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            }
          />

          {branchPerf.loading ? (
            <DashboardSkeleton lines={4} />
          ) : branchPerf.error ? (
            <DashboardErrorState message={branchPerf.error} onRetry={branchPerf.retry} />
          ) : !branchPerf.data || branchPerf.data.items.length === 0 ? (
            <DashboardEmptyState
              title="No branch records in scope"
              description="Switch the branch filter or date range to view branch performance."
            />
          ) : (
            <div className="space-y-3">
              {(() => {
                const items = [...branchPerf.data.items].sort(
                  (a, b) => b.knownSubtotalInr - a.knownSubtotalInr
                );
                const totalSub = items.reduce((s, item) => s + item.knownSubtotalInr, 0);
                const maxSub = Math.max(1, ...items.map((item) => item.knownSubtotalInr));
                return items.map((b, idx) => {
                  const barPct = Math.max(
                    b.knownSubtotalInr > 0 ? 5 : 0,
                    Math.round((b.knownSubtotalInr / maxSub) * 100)
                  );
                  const sharePct =
                    totalSub > 0 ? ((b.knownSubtotalInr / totalSub) * 100).toFixed(0) : "0";
                  return (
                    <div
                      key={b.branchId}
                      className="rounded-xl border border-border bg-[#FAF8F5] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold tabular-nums ${
                                idx === 0
                                  ? "bg-brand text-white"
                                  : "bg-white text-muted ring-1 ring-border"
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <p className="truncate text-sm font-bold text-ink">
                              {b.shortName || b.branchName}
                            </p>
                          </div>
                          <p className="mt-1 pl-7 text-xs text-muted">
                            {b.orderCount} orders · {sharePct}% share
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-base font-extrabold tabular-nums text-ink">
                            {formatInr(b.knownSubtotalInr)}
                          </p>
                          {b.deltaPercent !== null && (
                            <p
                              className={`text-[11px] font-semibold tabular-nums ${
                                b.deltaPercent >= 0 ? "text-success" : "text-error"
                              }`}
                            >
                              {b.deltaPercent >= 0
                                ? `+${b.deltaPercent}%`
                                : `${b.deltaPercent}%`}{" "}
                              vs prior
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-border/60">
                        <div
                          className="h-full rounded-full bg-brand transition-all duration-300"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-7">
          <WidgetHeader
            icon={<Award className="h-4 w-4" />}
            title="Top-Selling Dishes"
            subtitle="Ranked by units sold from verified order snapshots"
            action={
              <Link
                href="/owner/reports"
                className="inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap px-1 text-xs font-semibold text-brand transition hover:underline"
              >
                View reports
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            }
          />

          {topProducts.loading ? (
            <DashboardSkeleton lines={5} />
          ) : topProducts.error ? (
            <DashboardErrorState message={topProducts.error} onRetry={topProducts.retry} />
          ) : !topProducts.data || topProducts.data.items.length === 0 ? (
            <DashboardEmptyState
              title="No product sales in this range"
              description="Top-selling items appear once orders are recorded."
            />
          ) : (
            <div className="divide-y divide-border/80">
              {(() => {
                const visible = topProducts.data.items.slice(0, 7);
                const maxUnits = Math.max(1, ...visible.map((i) => i.unitsSold));
                return visible.map((item, idx) => {
                  const pct = Math.max(4, Math.round((item.unitsSold / maxUnits) * 100));
                  return (
                    <div
                      key={item.productId}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold tabular-nums ${
                            idx === 0
                              ? "bg-brand text-white"
                              : idx < 3
                              ? "bg-brand-soft text-brand"
                              : "bg-subtle text-muted"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-ink">
                              {item.name}
                            </p>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <div className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-subtle sm:w-32">
                              <div
                                className="h-full rounded-full bg-brand/80"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="truncate text-[11px] text-muted tabular-nums">
                              {item.unitsSold} units · {item.orderCount} orders
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-3 pl-10 sm:block sm:pl-0 sm:text-right">
                        <p className="text-sm font-bold tabular-nums text-ink">
                          {item.knownSalesInr > 0
                            ? formatInr(item.knownSalesInr)
                            : "Unlisted rate"}
                        </p>
                        {item.deltaPercent !== null && (
                          <p
                            className={`text-[11px] font-semibold tabular-nums ${
                              item.deltaPercent >= 0 ? "text-success" : "text-error"
                            }`}
                          >
                            {item.deltaPercent >= 0
                              ? `+${item.deltaPercent}%`
                              : `${item.deltaPercent}%`}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Category Performance */}
      <SurfaceCard>
        <WidgetHeader
          icon={<Layers className="h-4 w-4" />}
          title="Category Performance"
          subtitle="Known-rate sales & units across menu categories"
        />

        {categories.loading ? (
          <DashboardSkeleton lines={4} />
        ) : categories.error ? (
          <DashboardErrorState message={categories.error} onRetry={categories.retry} />
        ) : !categories.data || categories.data.items.length === 0 ? (
          <DashboardEmptyState
            title="No category sales in this range"
            description="Category performance appears once orders are recorded."
          />
        ) : (
          <CategoryBars items={categories.data.items} />
        )}
      </SurfaceCard>
    </div>
  );
}

function SubtotalTrendChart({
  series,
  hoveredIdx,
  onHover,
}: {
  series: AnalyticsTrend["series"];
  hoveredIdx: number | null;
  onHover: (idx: number | null) => void;
}) {
  const gradientId = useId();
  const maxVal = Math.max(
    1,
    ...series.flatMap((p) => [p.currentSubtotalInr, p.previousSubtotalInr])
  );
  const w = 720;
  const h = 250;
  const padLeft = 56;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 18;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  const toCoords = (vals: number[]) =>
    vals.map((v, i) => {
      const x =
        series.length === 1
          ? padLeft + plotW / 2
          : padLeft + (i / (series.length - 1)) * plotW;
      const y = padTop + plotH - (v / maxVal) * plotH;
      return { x, y };
    });

  const currPts = toCoords(series.map((s) => s.currentSubtotalInr));
  const prevPts = toCoords(series.map((s) => s.previousSubtotalInr));
  const linePath = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  const areaPath =
    currPts.length > 0
      ? `${linePath(currPts)} L${currPts[currPts.length - 1].x.toFixed(1)},${(
          padTop + plotH
        ).toFixed(1)} L${currPts[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : "";

  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : null;
  const yTicks = [0, 0.5, 1];
  const labelIndices =
    series.length <= 5
      ? series.map((_, i) => i)
      : [0, Math.floor((series.length - 1) / 3), Math.floor(((series.length - 1) * 2) / 3), series.length - 1];

  return (
    <div>
      <div className="mb-3 flex min-h-7 flex-wrap items-center justify-between gap-2 text-xs text-muted">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-3 rounded-full border border-border bg-[#FAF8F5] px-3 py-1 text-ink">
            <span className="font-bold">{activePoint.label || activePoint.bucketKey}</span>
            <span className="font-semibold text-brand tabular-nums">
              Current: {formatInr(activePoint.currentSubtotalInr)}
            </span>
            <span className="tabular-nums text-muted">
              Prior: {formatInr(activePoint.previousSubtotalInr)}
            </span>
            <span className="tabular-nums text-muted">({activePoint.orderCount} orders)</span>
          </div>
        ) : (
          <span>Hover or focus any data point to inspect period values</span>
        )}
        <span className="font-medium tabular-nums">Peak: {formatInr(maxVal)}</span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-56 w-full overflow-visible sm:h-64"
        role="img"
        aria-label="Known order subtotal trend comparing current and previous period"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F05A0A" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#F05A0A" stopOpacity="0" />
          </linearGradient>
        </defs>

        {yTicks.map((ratio) => {
          const y = padTop + plotH - ratio * plotH;
          const val = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={w - padRight}
                y1={y}
                y2={y}
                stroke="#E6E8EC"
                strokeDasharray={ratio === 0 ? undefined : "4 4"}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#5C6270"
                className="tabular-nums"
              >
                {val >= 1000 ? `₹${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k` : `₹${val}`}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}

        <path
          d={linePath(prevPts)}
          fill="none"
          stroke="#B38AD9"
          strokeWidth="2.2"
          strokeDasharray="5 4"
        />
        <path
          d={linePath(currPts)}
          fill="none"
          stroke="#F05A0A"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {currPts.map((pt, idx) => (
          <g key={series[idx].bucketKey}>
            {hoveredIdx === idx && (
              <line
                x1={pt.x}
                x2={pt.x}
                y1={padTop}
                y2={padTop + plotH}
                stroke="#F05A0A"
                strokeOpacity="0.25"
                strokeDasharray="3 3"
              />
            )}
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === idx ? 5.5 : 3.5}
              fill="#F05A0A"
              stroke="#FFFFFF"
              strokeWidth="1.8"
            />
            <rect
              x={pt.x - 16}
              y={0}
              width={32}
              height={h}
              fill="transparent"
              tabIndex={0}
              aria-label={`${series[idx].label}: current ${formatInr(series[idx].currentSubtotalInr)}, previous ${formatInr(series[idx].previousSubtotalInr)}, ${series[idx].orderCount} orders`}
              onFocus={() => onHover(idx)}
              onBlur={() => onHover(null)}
              onMouseEnter={() => onHover(idx)}
              onMouseLeave={() => onHover(null)}
            />
          </g>
        ))}
      </svg>

      <div
        className="mt-1 flex justify-between text-[11px] font-medium text-muted tabular-nums"
        style={{ paddingLeft: "7.5%" }}
      >
        {[...new Set(labelIndices)].map((i) => (
          <span key={series[i]?.bucketKey ?? i}>{series[i]?.label}</span>
        ))}
      </div>
    </div>
  );
}

function FulfillmentDonut({ data }: { data: AnalyticsFulfillment }) {
  const colors: Record<string, string> = {
    pickup: "#F05A0A",
    delivery: "#F1BF4C",
    other: "#B38AD9",
  };
  const r = 56;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
        <svg
          viewBox="0 0 144 144"
          className="h-40 w-40 -rotate-90"
          role="img"
          aria-label="Orders by fulfilment donut chart"
        >
          <circle cx="72" cy="72" r={r} fill="none" stroke="#F4F4F5" strokeWidth="18" />
          {data.channels.map((ch) => {
            const len = data.totalOrders > 0 ? (ch.count / data.totalOrders) * c : 0;
            const dashOffset = -offset;
            offset += len;
            if (len <= 0) return null;
            return (
              <circle
                key={ch.channel}
                cx="72"
                cy="72"
                r={r}
                fill="none"
                stroke={colors[ch.channel] || "#B38AD9"}
                strokeWidth="18"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="absolute text-center">
          <p className="text-2xl font-extrabold tabular-nums text-ink">{data.totalOrders}</p>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
            Orders
          </p>
        </div>
      </div>

      <div className="w-full space-y-2.5 border-t border-border/80 pt-3.5">
        {data.channels.map((ch) => (
          <div key={ch.channel} className="space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold text-ink">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: colors[ch.channel] || "#B38AD9" }}
                  aria-hidden="true"
                />
                {ch.label}
              </span>
              <span className="font-bold tabular-nums text-ink">
                {ch.count}
                <span className="ml-1 font-medium text-muted">({ch.percentage}%)</span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, Math.max(ch.count > 0 ? 3 : 0, ch.percentage))}%`,
                  backgroundColor: colors[ch.channel] || "#B38AD9",
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CategoryBars({ items }: { items: AnalyticsCategories["items"] }) {
  const maxSales = Math.max(1, ...items.map((i) => i.knownSalesInr));
  const totalSales = items.reduce((s, i) => s + i.knownSalesInr, 0);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {items.map((cat) => {
        const pct = Math.max(
          cat.knownSalesInr > 0 ? 4 : 0,
          Math.round((cat.knownSalesInr / maxSales) * 100)
        );
        const share =
          totalSales > 0 ? ((cat.knownSalesInr / totalSales) * 100).toFixed(0) : "0";
        return (
          <div key={cat.categoryId} className="space-y-1.5 rounded-xl bg-[#FAF8F5] p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-bold text-ink">{cat.label}</span>
              <span className="shrink-0 font-bold tabular-nums text-ink">
                {formatInr(cat.knownSalesInr)}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white ring-1 ring-border/60">
              <div
                className="h-full rounded-full bg-brand transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-[11px] text-muted tabular-nums">
              {cat.unitsSold} units · {share}% of category subtotal
            </p>
          </div>
        );
      })}
    </div>
  );
}
