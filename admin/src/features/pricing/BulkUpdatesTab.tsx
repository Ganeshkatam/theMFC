"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, Search } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardSkeleton,
  SurfaceCard,
} from "@/components/ui/SurfaceCard";
import { apiFetch, type Branch } from "@/lib/api";
import {
  computeBulkTargetRate,
  formatCategoryLabel,
  formatDeltaBadge,
  formatRate,
  type BranchCatalogueItem,
  type BulkAdjustmentMode,
  type BulkPricingResponse,
} from "./pricingTypes";

interface BulkUpdatesTabProps {
  branches: Branch[];
  isOwner: boolean;
  defaultBranchId: string;
  onNotify: (msg: string) => void;
  onApplied: () => void;
}

export function BulkUpdatesTab({
  branches,
  isOwner,
  defaultBranchId,
  onNotify,
  onApplied,
}: BulkUpdatesTabProps) {
  const [scope, setScope] = useState<"global" | "branch">(isOwner ? "global" : "branch");
  const [branchId, setBranchId] = useState(defaultBranchId || branches[0]?.id || "");
  const [items, setItems] = useState<BranchCatalogueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [mode, setMode] = useState<BulkAdjustmentMode>("inc_inr");
  const [valueInput, setValueInput] = useState("10");
  const [reason, setReason] = useState("");

  const [reviewing, setReviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [previewData, setPreviewData] = useState<BulkPricingResponse | null>(null);

  const loadSource = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    setPreviewData(null);
    setSelectedIds(new Set());
    try {
      if (scope === "global") {
        const res = await apiFetch<{ items: { id: string; name: string; category: string; rate: number | null; available: boolean }[] }>("/admin/catalog");
        setItems(
          (res.items || []).map((it) => ({
            id: it.id,
            name: it.name,
            category: it.category,
            globalRate: it.rate,
            globalAvailable: it.available,
            visible: true,
            available: it.available,
            rate: it.rate,
            priceSource: it.rate !== null ? "global-item-rate" : "unlisted",
            branchOverride: null,
          }))
        );
      } else if (branchId) {
        const res = await apiFetch<{ items: BranchCatalogueItem[] }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue`
        );
        setItems(res.items || []);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load items for bulk update.");
    } finally {
      setLoading(false);
    }
  }, [scope, branchId]);

  useEffect(() => {
    void loadSource();
  }, [loadSource]);

  const categories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (categoryFilter !== "all" && it.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        formatCategoryLabel(it.category).toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((it) => selectedIds.has(it.id));

  const toggleAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const it of filtered) next.delete(it.id);
      } else {
        for (const it of filtered) next.add(it.id);
      }
      return next;
    });
  };

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const buildUpdatesPayload = () => {
    const parsedVal = Number(valueInput);
    if (!Number.isFinite(parsedVal) || parsedVal < 0) {
      return { ok: false as const, error: "Enter a non-negative adjustment value." };
    }
    const chosen = items.filter((it) => selectedIds.has(it.id));
    if (chosen.length === 0) {
      return { ok: false as const, error: "Select at least one item to update." };
    }
    if (chosen.length > 200) {
      return { ok: false as const, error: "Bulk updates support up to 200 items at once." };
    }
    const updates: { entityType: "item"; id: string; rate: number | null }[] = [];
    for (const it of chosen) {
      const currentEffective = scope === "global" ? it.globalRate : it.rate;
      const target = computeBulkTargetRate(currentEffective, mode, parsedVal);
      if (target === null) {
        return {
          ok: false as const,
          error: `"${it.name}" has no base price to adjust relatively. Choose "Set exact ₹" or deselect it.`,
        };
      }
      updates.push({ entityType: "item", id: it.id, rate: target });
    }
    return { ok: true as const, updates };
  };

  const handleReview = async () => {
    setErrorMsg("");
    const built = buildUpdatesPayload();
    if (!built.ok) {
      setErrorMsg(built.error);
      return;
    }
    setReviewing(true);
    try {
      const data = await apiFetch<BulkPricingResponse>("/admin/v1/pricing/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          ...(scope === "branch" ? { branchId } : {}),
          dryRun: true,
          reason: reason.trim() || undefined,
          updates: built.updates,
        }),
      });
      setPreviewData(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not validate bulk update.");
    } finally {
      setReviewing(false);
    }
  };

  const handleApply = async () => {
    if (!previewData || previewData.summary.errors > 0 || applying) return;
    setApplying(true);
    setErrorMsg("");
    try {
      const updates = previewData.preview.map((row) => ({
        entityType: row.entityType,
        id: row.id,
        rate: row.nextRate,
      }));
      const res = await apiFetch<BulkPricingResponse>("/admin/v1/pricing/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          ...(scope === "branch" ? { branchId } : {}),
          dryRun: false,
          reason: reason.trim() || "Bulk price update",
          updates,
        }),
      });
      onNotify(`Applied ${res.appliedCount ?? 0} price update(s) atomically.`);
      setPreviewData(null);
      setReason("");
      await loadSource();
      onApplied();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Bulk update failed. No prices were changed.");
    } finally {
      setApplying(false);
    }
  };

  if (previewData) {
    return (
      <SurfaceCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="text-base font-bold text-ink">Review Bulk Price Changes</h2>
            <p className="text-xs text-muted">
              Scope:{" "}
              <strong className="text-ink">
                {previewData.scope === "global"
                  ? "Global Base Prices"
                  : branches.find((b) => b.id === previewData.branchId)?.shortName ||
                    previewData.branchId}
              </strong>{" "}
              · {previewData.summary.changed} changing · {previewData.summary.unchanged} unchanged
              {previewData.summary.errors > 0 ? ` · ${previewData.summary.errors} error(s)` : ""}
            </p>
          </div>
          <button
            type="button"
            disabled={applying}
            onClick={() => setPreviewData(null)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Selection
          </button>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {errorMsg}
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-subtle/50 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5 text-right">Current</th>
                <th className="px-4 py-2.5 text-right">New</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {previewData.preview.map((row) => {
                const delta = formatDeltaBadge(row.previousRate, row.nextRate);
                return (
                  <tr key={`${row.entityType}:${row.id}`}>
                    <td className="px-4 py-2.5 font-semibold text-ink">
                      {row.name}
                      {row.label ? ` · ${row.label}` : ""}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-muted">
                      {formatRate(row.previousRate)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-ink">
                      {formatRate(row.nextRate)}
                      {delta && (
                        <span className="ml-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand">
                          {delta}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.error ? (
                        <span className="font-semibold text-[#991B1B]">{row.error}</span>
                      ) : row.changed ? (
                        <span className="rounded-full bg-[#EAF6EE] px-2 py-0.5 text-[10px] font-semibold text-[#14663b]">
                          Will update
                        </span>
                      ) : (
                        <span className="text-muted">No change</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <p className="text-[11px] text-muted">
            Applied in one atomic database transaction. Historical orders remain unchanged.
          </p>
          <button
            type="button"
            disabled={
              applying || previewData.summary.errors > 0 || previewData.summary.changed === 0
            }
            onClick={() => void handleApply()}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-45"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {applying ? "Applying…" : `Apply ${previewData.summary.changed} Change(s)`}
          </button>
        </div>
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-4">
      <SurfaceCard className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 text-xs">
          <div>
            <label className="mb-1.5 block font-semibold text-ink">Target Scope</label>
            <CustomSelect
              variant="field"
              ariaLabel="Bulk update scope"
              value={scope === "global" ? "global" : `branch:${branchId}`}
              onChange={(val) => {
                if (val === "global") setScope("global");
                else {
                  setScope("branch");
                  setBranchId(val.replace(/^branch:/, ""));
                }
              }}
              options={[
                ...(isOwner ? [{ value: "global", label: "Global Base Prices" }] : []),
                ...branches.map((b) => ({
                  value: `branch:${b.id}`,
                  label: `Branch: ${b.shortName || b.name}`,
                })),
              ]}
            />
          </div>

          <div>
            <label className="mb-1.5 block font-semibold text-ink">Adjustment Mode</label>
            <CustomSelect
              variant="field"
              ariaLabel="Adjustment mode"
              value={mode}
              onChange={(val) => setMode(val as BulkAdjustmentMode)}
              options={[
                { value: "inc_inr", label: "Increase by ₹" },
                { value: "dec_inr", label: "Decrease by ₹" },
                { value: "inc_pct", label: "Increase by %" },
                { value: "dec_pct", label: "Decrease by %" },
                { value: "exact", label: "Set exact ₹" },
              ]}
            />
          </div>

          <div>
            <label htmlFor="bulk-value-input" className="mb-1.5 block font-semibold text-ink">
              Value ({mode.includes("pct") ? "%" : "₹"})
            </label>
            <input
              id="bulk-value-input"
              type="number"
              min={0}
              step="any"
              value={valueInput}
              onChange={(e) => setValueInput(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-card px-3.5 text-sm tabular-nums text-ink outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="bulk-reason-input" className="mb-1.5 block font-semibold text-ink">
              Audit Reason (optional)
            </label>
            <input
              id="bulk-reason-input"
              type="text"
              maxLength={500}
              placeholder="e.g. Seasonal menu revision"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-card px-3.5 text-sm text-ink outline-none focus:border-brand"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="text-xs text-muted">
            <strong className="text-ink">{selectedIds.size}</strong> item(s) selected · Max 200 per batch
          </p>
          <button
            type="button"
            disabled={reviewing || selectedIds.size === 0}
            onClick={() => void handleReview()}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-45"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            {reviewing ? "Validating…" : "Review Changes"}
          </button>
        </div>
      </SurfaceCard>

      <SurfaceCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleAllFiltered}
              className="h-4 w-4 accent-brand"
            />
            Select all filtered ({filtered.length})
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-8 items-center rounded-full border border-border bg-subtle/50 px-3">
              <Search className="mr-1.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search…"
                className="w-36 bg-transparent text-xs text-ink outline-none"
              />
            </div>
            {categories.length > 0 && (
              <CustomSelect
                ariaLabel="Filter bulk items by category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: "all", label: "All categories" },
                  ...categories.map((c) => ({ value: c, label: formatCategoryLabel(c) })),
                ]}
              />
            )}
          </div>
        </div>

        {loading ? (
          <div className="p-5">
            <DashboardSkeleton lines={5} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-5">
            <DashboardEmptyState
              title="No matching items"
              description="Try another search or category."
            />
          </div>
        ) : (
          <div className="max-h-[480px] divide-y divide-border overflow-y-auto text-xs">
            {filtered.map((it) => {
              const checked = selectedIds.has(it.id);
              const curRate = scope === "global" ? it.globalRate : it.rate;
              return (
                <label
                  key={it.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition hover:bg-subtle/40 sm:px-5 ${
                    checked ? "bg-brand-soft/35" : ""
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(it.id)}
                      className="h-4 w-4 shrink-0 accent-brand"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {it.name}
                      </span>
                      <span className="block text-[11px] text-muted">
                        {formatCategoryLabel(it.category)}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-ink">
                    {formatRate(curRate)}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
