"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Download,
  IndianRupee,
  RefreshCw,
  ShoppingBag,
  Store,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { DateRangePicker } from "@/components/ui/DateRangePicker";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import {
  apiFetch,
  buildAnalyticsQuery,
  formatInr,
  type AnalyticsBranches,
  type AnalyticsCategories,
  type AnalyticsFulfillment,
  type AnalyticsOverview,
  type AnalyticsTopProducts,
  type DashboardPeriod,
} from "@/lib/api";
import { buildCsvDocument, downloadCsvFile } from "@/lib/csvExport";

const PERIODS: { id: DashboardPeriod; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "last_7_days", label: "7 days" },
  { id: "last_30_days", label: "30 days" },
  { id: "custom", label: "Custom" },
];

interface ReportData {
  overview: AnalyticsOverview | null;
  branches: AnalyticsBranches | null;
  fulfillment: AnalyticsFulfillment | null;
  topProducts: AnalyticsTopProducts | null;
  categories: AnalyticsCategories | null;
}

export function OwnerReportsView() {
  const {
    selectedBranchId,
    period,
    setPeriod,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    setStatusMsg,
  } = useAdmin();

  const customValid = period !== "custom" || (Boolean(startDate) && Boolean(endDate) && startDate <= endDate);
  const queryStr = buildAnalyticsQuery({
    period,
    branchId: selectedBranchId,
    startDate,
    endDate,
  });

  const [data, setData] = useState<ReportData>({
    overview: null,
    branches: null,
    fulfillment: null,
    topProducts: null,
    categories: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!customValid) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    Promise.all([
      apiFetch<AnalyticsOverview>(`/admin/analytics/overview?${queryStr}`, { signal: controller.signal }),
      apiFetch<AnalyticsBranches>(`/admin/analytics/branches?${queryStr}`, { signal: controller.signal }),
      apiFetch<AnalyticsFulfillment>(`/admin/analytics/fulfillment?${queryStr}`, { signal: controller.signal }),
      apiFetch<AnalyticsTopProducts>(`/admin/analytics/top-products?${queryStr}`, { signal: controller.signal }),
      apiFetch<AnalyticsCategories>(`/admin/analytics/categories?${queryStr}`, { signal: controller.signal }),
    ])
      .then(([overview, branches, fulfillment, topProducts, categories]) => {
        if (!controller.signal.aborted) {
          setData({ overview, branches, fulfillment, topProducts, categories });
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Failed to load business reports.");
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [queryStr, customValid, nonce]);

  const exportBranchCsv = () => {
    const items = data.branches?.items || [];
    if (items.length === 0) {
      setStatusMsg("No branch rows available to export.");
      return;
    }
    const csv = buildCsvDocument(
      ["Branch ID", "Branch Name", "Orders", "Known Subtotal (INR)", "Previous Period (INR)", "Delta %"],
      items.map((b) => [
        b.branchId,
        b.shortName || b.branchName,
        b.orderCount,
        b.knownSubtotalInr,
        b.previousSubtotalInr,
        b.deltaPercent !== null ? b.deltaPercent.toFixed(1) : "",
      ])
    );
    downloadCsvFile(`mfc-branch-report-${period}.csv`, csv);
    setStatusMsg("Downloaded branch performance CSV.");
  };

  const exportProductsCsv = () => {
    const items = data.topProducts?.items || [];
    if (items.length === 0) {
      setStatusMsg("No product rows available to export.");
      return;
    }
    const csv = buildCsvDocument(
      ["Product ID", "Dish Name", "Units Sold", "Orders", "Known Sales (INR)", "Delta %"],
      items.map((p) => [
        p.productId,
        p.name,
        p.unitsSold,
        p.orderCount,
        p.knownSalesInr,
        p.deltaPercent !== null ? p.deltaPercent.toFixed(1) : "",
      ])
    );
    downloadCsvFile(`mfc-product-report-${period}.csv`, csv);
    setStatusMsg("Downloaded top products CSV.");
  };

  const branchRows = data.branches?.items || [];
  const channelRows = data.fulfillment?.channels || [];
  const productRows = data.topProducts?.items || [];
  const categoryRows = data.categories?.items || [];

  const renderDelta = (pct: number | null | undefined) => {
    if (pct === null || pct === undefined || Number.isNaN(pct)) {
      return <span className="text-[11px] text-muted">—</span>;
    }
    const positive = pct >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
          positive ? "text-[#14663b]" : "text-error"
        }`}
      >
        {positive ? (
          <TrendingUp className="h-3 w-3" aria-hidden="true" />
        ) : (
          <TrendingDown className="h-3 w-3" aria-hidden="true" />
        )}
        {positive ? "+" : ""}
        {pct.toFixed(1)}%
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header + Period Controls + CSV Exports */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-white p-5 lg:flex-row lg:items-center">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            Financial &amp; Operational Reports
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Business Performance &amp; Exports
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            PostgreSQL-verified revenue, branch comparison, fulfillment mix, and downloadable CSV reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Report period"
            className="flex items-center gap-1 rounded-full border border-border bg-page p-1"
          >
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={period === p.id}
                onClick={() => setPeriod(p.id)}
                className={`min-h-8 rounded-full px-3 text-xs font-semibold transition ${
                  period === p.id
                    ? "bg-brand text-white"
                    : "text-muted hover:text-ink"
                }`}
              >
                {p.label}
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

          <button
            type="button"
            onClick={reload}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-semibold text-ink hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {!customValid && (
        <div role="alert" className="rounded-xl border border-[#F4DEC0] bg-[#FDF3E7] px-4 py-3 text-xs font-medium text-warning">
          Select a valid start and end date (start date must be on or before end date).
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-border bg-white p-6">
          <DashboardSkeleton lines={6} />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-border bg-white p-6">
          <DashboardErrorState message={error} onRetry={reload} />
        </div>
      ) : (
        <>
          {/* Compact Executive Summary Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                <span>Known Subtotal</span>
                <IndianRupee className="h-4 w-4 text-brand" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
                {data.overview ? formatInr(data.overview.knownSubtotal.amountInr) : "—"}
              </p>
              <div className="mt-1">{renderDelta(data.overview?.knownSubtotal.deltaPercent)}</div>
            </div>

            <div className="rounded-2xl border border-border bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                <span>Total Orders</span>
                <ShoppingBag className="h-4 w-4 text-brand" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
                {data.overview?.orders.total ?? 0}
              </p>
              <div className="mt-1 flex items-center gap-2">
                {renderDelta(data.overview?.orders.deltaPercent)}
                {(data.overview?.orders.cancelledCount ?? 0) > 0 && (
                  <span className="text-[11px] text-error">
                    {data.overview?.orders.cancelledCount} rejected
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                <span>Avg Order Value</span>
                <Store className="h-4 w-4 text-brand" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
                {data.overview && data.overview.orders.total > 0
                  ? formatInr(
                      Math.round(
                        data.overview.knownSubtotal.amountInr / data.overview.orders.total
                      )
                    )
                  : "₹0"}
              </p>
              <p className="mt-1 text-[11px] text-muted">Known-rate average</p>
            </div>

            <div className="rounded-2xl border border-border bg-white p-4">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                <span>Sold-Out Items</span>
                <Store className="h-4 w-4 text-muted" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
                {data.overview?.soldOutItems ?? 0}
                <span className="ml-1 text-sm font-semibold text-muted">
                  / {data.overview?.totalMenuItems ?? 0}
                </span>
              </p>
              <p className="mt-1 text-[11px] text-muted">Current menu snapshot</p>
            </div>
          </div>

          {/* Branch Comparison Table + CSV Export */}
          <section className="rounded-2xl border border-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-ink">Branch Comparison</h2>
                <p className="text-xs text-muted">
                  Orders and known-rate revenue across participating MFC branches.
                </p>
              </div>
              <button
                type="button"
                onClick={exportBranchCsv}
                disabled={branchRows.length === 0}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-page px-3.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                Export CSV
              </button>
            </div>

            {branchRows.length === 0 ? (
              <div className="p-5">
                <DashboardEmptyState
                  title="No branch data in selected period"
                  description="Try choosing a wider date range."
                />
              </div>
            ) : (
              <>
                <ul className="divide-y divide-border md:hidden">
                  {branchRows.map((b) => (
                    <li key={b.branchId} className="flex items-center justify-between gap-3 p-4 text-xs">
                      <div>
                        <p className="text-sm font-bold text-ink">{b.shortName || b.branchName}</p>
                        <p className="text-[11px] text-muted">{b.orderCount} orders</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-extrabold tabular-nums text-ink">
                          {formatInr(b.knownSubtotalInr)}
                        </p>
                        {renderDelta(b.deltaPercent)}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="border-b border-border bg-page text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                      <tr>
                        <th className="px-5 py-3">Branch</th>
                        <th className="px-5 py-3 text-right">Orders</th>
                        <th className="px-5 py-3 text-right">Known Subtotal</th>
                        <th className="px-5 py-3 text-right">Previous Period</th>
                        <th className="px-5 py-3 text-right">Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {branchRows.map((b) => (
                        <tr key={b.branchId} className="hover:bg-page/60">
                          <td className="px-5 py-3 font-semibold text-ink">
                            {b.shortName || b.branchName}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums">{b.orderCount}</td>
                          <td className="px-5 py-3 text-right font-bold tabular-nums text-ink">
                            {formatInr(b.knownSubtotalInr)}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-muted">
                            {formatInr(b.previousSubtotalInr)}
                          </td>
                          <td className="px-5 py-3 text-right">{renderDelta(b.deltaPercent)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Fulfillment Mix & Category Performance */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-border bg-white p-5">
              <h2 className="text-sm font-bold text-ink">Fulfillment Mix</h2>
              <p className="text-xs text-muted">
                Distribution across Pickup, Delivery, and other channels.
              </p>
              {channelRows.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted">No orders in range.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {channelRows.map((c) => (
                    <li key={c.channel} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between font-semibold">
                        <span className="capitalize text-ink">{c.label}</span>
                        <span className="tabular-nums text-muted">
                          {c.count} ({c.percentage.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-subtle">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${Math.min(100, Math.max(0, c.percentage))}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-white p-5">
              <h2 className="text-sm font-bold text-ink">Category Sales</h2>
              <p className="text-xs text-muted">Top categories by known-rate revenue.</p>
              {categoryRows.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted">No category data in range.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border text-xs">
                  {categoryRows.slice(0, 6).map((cat) => (
                    <li key={cat.categoryId} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-semibold text-ink">{cat.label}</p>
                        <p className="text-[11px] text-muted">{cat.unitsSold} units</p>
                      </div>
                      <span className="font-bold tabular-nums text-ink">
                        {formatInr(cat.knownSalesInr)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Top Products Table + CSV Export */}
          <section className="rounded-2xl border border-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-ink">Top Selling Dishes</h2>
                <p className="text-xs text-muted">
                  Ranked by units sold with period-over-period trend.
                </p>
              </div>
              <button
                type="button"
                onClick={exportProductsCsv}
                disabled={productRows.length === 0}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-page px-3.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                Export CSV
              </button>
            </div>
            {productRows.length === 0 ? (
              <div className="p-5">
                <DashboardEmptyState
                  title="No dish sales in selected period"
                  description="Try choosing a wider date range."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="border-b border-border bg-page text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                    <tr>
                      <th className="px-5 py-3">Dish</th>
                      <th className="px-5 py-3 text-right">Units Sold</th>
                      <th className="px-5 py-3 text-right">Orders</th>
                      <th className="px-5 py-3 text-right">Known Sales</th>
                      <th className="px-5 py-3 text-right">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {productRows.map((p) => (
                      <tr key={p.productId} className="hover:bg-page/60">
                        <td className="px-5 py-3 font-semibold text-ink">{p.name}</td>
                        <td className="px-5 py-3 text-right tabular-nums">{p.unitsSold}</td>
                        <td className="px-5 py-3 text-right tabular-nums text-muted">
                          {p.orderCount}
                        </td>
                        <td className="px-5 py-3 text-right font-bold tabular-nums text-ink">
                          {formatInr(p.knownSalesInr)}
                          {p.hasUnlistedRates ? "+" : ""}
                        </td>
                        <td className="px-5 py-3 text-right">{renderDelta(p.deltaPercent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
