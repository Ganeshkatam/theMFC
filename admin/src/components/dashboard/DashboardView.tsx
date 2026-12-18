"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UtensilsCrossed } from "lucide-react";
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
  formatFirstName,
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
    setState((prev) => ({ ...prev, loading: true, error: "" }));

    apiFetch<T>(`${endpoint}?${queryStr}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setState({ data, loading: false, error: "" });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setState({
          data: null,
          loading: false,
          error: err instanceof Error ? err.message : "Failed to load widget.",
        });
      });

    return () => controller.abort();
  }, [endpoint, queryStr, enabled, nonce]);

  return { ...state, retry };
}

export function DashboardView() {
  const {
    user,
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

  const activeBranchLabel = selectedBranchId
    ? branches.find((b) => b.id === selectedBranchId)?.shortName || selectedBranchId
    : "All permitted branches";

  return (
    <div className="space-y-6">
      {/* Widget 1: Welcome Header & Period Selector */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="min-w-0">
          <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[30px]">
            Welcome back, {formatFirstName(user.name)}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Daily orders, pickup and delivery mix, and branch performance.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
          <div
            role="group"
            aria-label="Reporting period"
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card p-1"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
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
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  period === opt.id
                    ? "bg-brand text-white"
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
        </div>
      </div>

      {!customValid && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F4DEC0] bg-[#FDF3E7] px-4 py-3 text-xs font-medium text-warning"
        >
          Select a valid start and end date (start date must be on or before end date) to load analytics.
        </div>
      )}

      {/* Widget 2: KPI Row */}
      {overview.error ? (
        <DashboardErrorState message={overview.error} onRetry={overview.retry} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Known Order Subtotal"
            value={
              overview.data ? formatInr(overview.data.knownSubtotal.amountInr) : "₹—"
            }
            deltaPercent={overview.data?.knownSubtotal.deltaPercent}
            loading={overview.loading}
            tone="brand"
            subtitle={
              overview.data && overview.data.knownSubtotal.unlistedOrderCount > 0
                ? `Excludes ${overview.data.knownSubtotal.unlistedOrderCount} unlisted-rate order(s) & cancelled`
                : "Excludes cancelled orders & unlisted rates"
            }
          />
          <MetricCard
            label="Total Orders"
            value={overview.data ? String(overview.data.orders.total) : "—"}
            deltaPercent={overview.data?.orders.deltaPercent}
            loading={overview.loading}
            subtitle={
              overview.data && overview.data.orders.cancelledCount > 0
                ? `${overview.data.orders.cancelledCount} cancelled excluded`
                : "Valid orders in selected range"
            }
          />
          <MetricCard
            label="Active Orders"
            value={overview.data ? String(overview.data.activeOrders) : "—"}
            loading={overview.loading}
            subtitle="Placed, confirmed, preparing, or out"
          />
          <MetricCard
            label="Sold Out Items"
            value={overview.data ? String(overview.data.soldOutItems) : "—"}
            loading={overview.loading}
            tone={overview.data && overview.data.soldOutItems > 0 ? "warning" : "default"}
            subtitle={
              overview.data
                ? `Unavailable out of ${overview.data.totalMenuItems} menu items`
                : "Menu availability status"
            }
          />
        </div>
      )}

      {/* Row 2: Known Order Subtotal Trend + Orders by Fulfillment */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <SurfaceCard className="lg:col-span-2">
          <WidgetHeader
            title="Known Order Subtotal Trend"
            subtitle={
              trend.data
                ? `${trend.data.startDate} to ${trend.data.endDate} · Current vs previous period`
                : "Period comparison (INR)"
            }
            action={
              <div className="flex items-center gap-4 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-brand" />
                  Current
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-chart-purple" />
                  Previous
                </span>
              </div>
            }
          />

          {trend.loading ? (
            <DashboardSkeleton lines={5} />
          ) : trend.error ? (
            <DashboardErrorState message={trend.error} onRetry={trend.retry} />
          ) : !trend.data || trend.data.series.every((p) => p.currentSubtotalInr === 0 && p.previousSubtotalInr === 0) ? (
            <DashboardEmptyState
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

        <SurfaceCard>
          <WidgetHeader
            title="Orders by Fulfillment"
            subtitle="Actual pickup vs delivery split"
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

      {/* Row 3: Top-Selling Products + Category Performance */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SurfaceCard>
          <WidgetHeader
            title="Top-Selling Products"
            subtitle="Ranked by units sold from order snapshots"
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
            <div className="max-h-[320px] divide-y divide-border overflow-y-auto pr-1">
              {topProducts.data.items.map((item) => (
                <div
                  key={item.productId}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {item.name}
                    </p>
                    <p className="text-xs text-muted">
                      {item.unitsSold} units · {item.orderCount} order(s)
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold tabular-nums text-ink">
                      {item.knownSalesInr > 0
                        ? formatInr(item.knownSalesInr)
                        : "Unlisted rate"}
                    </p>
                    {item.deltaPercent !== null && (
                      <p
                        className={`text-[11px] font-medium tabular-nums ${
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
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard>
          <WidgetHeader
            title="Category Performance"
            subtitle="Known sales & units by menu category"
          />

          {categories.loading ? (
            <DashboardSkeleton lines={5} />
          ) : categories.error ? (
            <DashboardErrorState message={categories.error} onRetry={categories.retry} />
          ) : !categories.data || categories.data.items.length === 0 ? (
            <DashboardEmptyState
              title="No category sales in this range"
              description="Category performance appears once orders are recorded."
            />
          ) : (
            <div className="max-h-[320px] overflow-y-auto pr-1">
              <CategoryBars items={categories.data.items} />
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Row 4: Branch Performance + Upcoming Catering (Option A) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SurfaceCard>
          <WidgetHeader
            title="Branch Summary"
            subtitle="Orders and subtotals by branch"
            action={
              <Link
                href="/branches"
                className="inline-flex items-center rounded-full border border-border bg-subtle px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-brand-soft hover:text-brand"
              >
                Manage branches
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
            <div className="max-h-[260px] divide-y divide-border overflow-y-auto pr-1">
              {branchPerf.data.items.map((b) => (
                <div
                  key={b.branchId}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">{b.shortName}</p>
                    <p className="text-xs text-muted">{b.orderCount} valid orders</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold tabular-nums text-ink">
                      {formatInr(b.knownSubtotalInr)}
                    </p>
                    {b.deltaPercent !== null && (
                      <p
                        className={`text-[11px] font-medium tabular-nums ${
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
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard>
          <WidgetHeader
            title="Upcoming Catering"
            subtitle="Event bookings & bulk orders"
          />
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-subtle/40 px-4 py-10 text-center">
            <UtensilsCrossed className="h-6 w-6 text-muted" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-semibold text-ink">
              Catering management isn&apos;t available yet.
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted">
              Catering bookings will appear here once the dedicated catering domain module is enabled.
            </p>
          </div>
        </SurfaceCard>
      </div>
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
  const maxVal = Math.max(
    1,
    ...series.flatMap((p) => [p.currentSubtotalInr, p.previousSubtotalInr])
  );
  const w = 640;
  const h = 210;
  const padX = 16;
  const padY = 18;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const toCoords = (vals: number[]) =>
    vals.map((v, i) => {
      const x =
        series.length === 1
          ? padX + plotW / 2
          : padX + (i / (series.length - 1)) * plotW;
      const y = padY + plotH - (v / maxVal) * plotH;
      return { x, y };
    });

  const currPts = toCoords(series.map((s) => s.currentSubtotalInr));
  const prevPts = toCoords(series.map((s) => s.previousSubtotalInr));
  const pathFrom = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div>
      <div className="mb-2 flex min-h-6 items-center justify-between text-xs text-muted">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-3 rounded-full bg-subtle px-3 py-1 text-ink">
            <span className="font-semibold">{activePoint.bucketKey}</span>
            <span>Current: {formatInr(activePoint.currentSubtotalInr)}</span>
            <span>Prior: {formatInr(activePoint.previousSubtotalInr)}</span>
            <span>({activePoint.orderCount} orders)</span>
          </div>
        ) : (
          <span>Hover any point to inspect period values</span>
        )}
        <span className="tabular-nums">Peak: {formatInr(maxVal)}</span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-52 w-full overflow-visible"
        role="img"
        aria-label="Known order subtotal trend chart"
      >
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padY + plotH - ratio * plotH;
          return (
            <line
              key={ratio}
              x1={padX}
              x2={w - padX}
              y1={y}
              y2={y}
              stroke="#EBE5E3"
              strokeDasharray="4 4"
            />
          );
        })}

        <path
          d={pathFrom(prevPts)}
          fill="none"
          stroke="#B38AD9"
          strokeWidth="2.2"
          strokeDasharray="5 4"
        />
        <path
          d={pathFrom(currPts)}
          fill="none"
          stroke="#861D35"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {currPts.map((pt, idx) => (
          <g key={series[idx].bucketKey}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === idx ? 5.5 : 3.5}
              fill="#861D35"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
            <rect
              x={pt.x - 10}
              y={0}
              width={20}
              height={h}
              fill="transparent"
              onMouseEnter={() => onHover(idx)}
              onMouseLeave={() => onHover(null)}
            />
          </g>
        ))}
      </svg>

      <div className="mt-1 flex justify-between text-[11px] text-muted tabular-nums">
        <span>{series[0]?.label}</span>
        {series.length > 2 && <span>{series[Math.floor(series.length / 2)]?.label}</span>}
        <span>{series[series.length - 1]?.label}</span>
      </div>
    </div>
  );
}

function FulfillmentDonut({ data }: { data: AnalyticsFulfillment }) {
  const colors: Record<string, string> = {
    pickup: "#861D35",
    delivery: "#F1BF4C",
    other: "#B38AD9",
  };
  const r = 54;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
      <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
        <svg viewBox="0 0 140 140" className="h-36 w-36 -rotate-90" role="img" aria-label="Orders by fulfillment donut chart">
          <circle cx="70" cy="70" r={r} fill="none" stroke="#F4F0EF" strokeWidth="18" />
          {data.channels.map((ch) => {
            const len = data.totalOrders > 0 ? (ch.count / data.totalOrders) * c : 0;
            const dashOffset = -offset;
            offset += len;
            if (len <= 0) return null;
            return (
              <circle
                key={ch.channel}
                cx="70"
                cy="70"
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
          <p className="text-xl font-bold tabular-nums text-ink">{data.totalOrders}</p>
          <p className="text-[11px] font-medium text-muted">Orders</p>
        </div>
      </div>

      <div className="w-full space-y-2.5">
        {data.channels.map((ch) => (
          <div key={ch.channel} className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 font-medium text-ink">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: colors[ch.channel] || "#B38AD9" }}
              />
              {ch.label}
            </span>
            <span className="font-semibold tabular-nums text-ink">
              {ch.count} ({ch.percentage}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CategoryBars({ items }: { items: AnalyticsCategories["items"] }) {
  const maxSales = Math.max(1, ...items.map((i) => i.knownSalesInr));
  return (
    <div className="space-y-3.5">
      {items.map((cat) => {
        const pct = Math.max(4, Math.round((cat.knownSalesInr / maxSales) * 100));
        return (
          <div key={cat.categoryId} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">{cat.label}</span>
              <span className="tabular-nums text-muted">
                {formatInr(cat.knownSalesInr)} · {cat.unitsSold} units
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
