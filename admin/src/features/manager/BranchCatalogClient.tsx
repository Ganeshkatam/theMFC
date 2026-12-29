"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, RefreshCw, Search, X } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import { apiFetch, formatInr } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";

interface BranchCatItem {
  id: string;
  name: string;
  category: string;
  rate?: number | null;
  available?: boolean;
  globalRate: number | null;
  globalAvailable: boolean;
  effectiveRate: number | null;
  effectiveAvailable: boolean;
  effectiveStockQty?: number | null;
  branchAvailableOverride?: boolean | null;
  stockQty?: number | null;
  lowStockThreshold?: number | null;
  effectiveLowStockThreshold?: number | null;
}

function normalizeBranchCatItem(raw: BranchCatItem): BranchCatItem {
  const rawRate = raw.effectiveRate ?? raw.rate ?? raw.globalRate ?? null;
  const effectiveRate =
    typeof rawRate === "number" && Number.isFinite(rawRate) ? rawRate : null;
  const effectiveAvailable = Boolean(
    raw.effectiveAvailable ?? raw.available ?? raw.globalAvailable ?? false
  );
  const effectiveStockQty = raw.effectiveStockQty ?? raw.stockQty ?? null;
  const effectiveLowStockThreshold =
    raw.effectiveLowStockThreshold ?? raw.lowStockThreshold ?? 5;
  return {
    ...raw,
    effectiveRate,
    effectiveAvailable,
    effectiveStockQty,
    effectiveLowStockThreshold,
  };
}

function formatEffectivePrice(rate: number | null | undefined): string {
  return typeof rate === "number" && Number.isFinite(rate)
    ? formatInr(rate)
    : "Unlisted";
}

type StockFilter = "all" | "available" | "unavailable" | "low_or_out";

export function BranchCatalogClient() {
  const { user, branches, selectedBranchId, setStatusMsg } = useAdmin();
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

  const [items, setItems] = useState<BranchCatItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkReason, setBulkReason] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  // Stock editor modal state
  const [editing, setEditing] = useState<BranchCatItem | null>(null);
  const [trackStock, setTrackStock] = useState(false);
  const [stockQtyInput, setStockQtyInput] = useState("");
  const [thresholdInput, setThresholdInput] = useState("5");
  const [reasonInput, setReasonInput] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!branchId) {
      setItems([]);
      setSelectedIds(new Set());
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ items: BranchCatItem[] }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue`
      );
      setItems((res.items || []).map(normalizeBranchCatItem));
      setSelectedIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load branch catalogue.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleAvailability = async (item: BranchCatItem) => {
    if (!branchId || !access.canManageBranchCatalog || busyId === item.id) return;
    setBusyId(item.id);
    const next = !item.effectiveAvailable;
    try {
      const res = await apiFetch<{ item?: BranchCatItem }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue/items/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ available: next }),
        }
      );
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? normalizeBranchCatItem({
                ...it,
                ...(res.item || {}),
                effectiveAvailable: res.item?.effectiveAvailable ?? res.item?.available ?? next,
              })
            : it
        )
      );
      setStatusMsg(`${item.name} marked ${next ? "available" : "unavailable"} at ${branchId}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update item availability.");
    } finally {
      setBusyId(null);
    }
  };

  const openStockModal = (item: BranchCatItem) => {
    const qty = item.stockQty ?? item.effectiveStockQty ?? null;
    const threshold = item.lowStockThreshold ?? item.effectiveLowStockThreshold ?? 5;
    setEditing(item);
    setTrackStock(qty !== null && qty !== undefined);
    setStockQtyInput(qty !== null && qty !== undefined ? String(qty) : "0");
    setThresholdInput(String(threshold ?? 5));
    setReasonInput("");
    setSaveError("");
  };

  const closeStockModal = () => {
    if (saving) return;
    setEditing(null);
    setSaveError("");
  };

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeStockModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const handleSaveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !branchId) return;
    setSaveError("");

    let nextStockQty: number | null = null;
    let nextThreshold: number | undefined = undefined;

    if (trackStock) {
      const parsedQty = Number(stockQtyInput);
      if (!Number.isInteger(parsedQty) || parsedQty < 0 || parsedQty > 100000) {
        setSaveError("Stock quantity must be a whole number between 0 and 100,000.");
        return;
      }
      const parsedThreshold = Number(thresholdInput);
      if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 10000) {
        setSaveError("Low-stock threshold must be a whole number between 0 and 10,000.");
        return;
      }
      nextStockQty = parsedQty;
      nextThreshold = parsedThreshold;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        stockQty: nextStockQty,
        ...(nextThreshold !== undefined ? { lowStockThreshold: nextThreshold } : {}),
        ...(reasonInput.trim() ? { reason: reasonInput.trim() } : {}),
      };
      const res = await apiFetch<{ item?: BranchCatItem }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue/items/${encodeURIComponent(editing.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      setItems((prev) =>
        prev.map((it) =>
          it.id === editing.id
            ? normalizeBranchCatItem({
                ...it,
                ...(res.item || {}),
                stockQty: res.item?.stockQty ?? nextStockQty,
                effectiveStockQty: res.item?.effectiveStockQty ?? res.item?.stockQty ?? nextStockQty,
                lowStockThreshold:
                  res.item?.lowStockThreshold ?? nextThreshold ?? it.lowStockThreshold,
                effectiveLowStockThreshold:
                  res.item?.effectiveLowStockThreshold ??
                  res.item?.lowStockThreshold ??
                  nextThreshold ??
                  it.effectiveLowStockThreshold,
              })
            : it
        )
      );
      setStatusMsg(
        nextStockQty === null
          ? `${editing.name} set to unlimited stock at ${branchId}.`
          : `${editing.name} stock updated to ${nextStockQty} at ${branchId}.`
      );
      setEditing(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not update stock settings.");
    } finally {
      setSaving(false);
    }
  };

  const getStockBadge = (item: BranchCatItem) => {
    const qty = item.effectiveStockQty ?? null;
    if (qty === null || qty === undefined) {
      return { label: "Unlimited", cls: "bg-subtle text-muted", isLowOrOut: false };
    }
    const threshold = item.effectiveLowStockThreshold ?? item.lowStockThreshold ?? 5;
    if (qty <= 0) {
      return { label: "Out of stock (0)", cls: "bg-[#FCECED] text-error", isLowOrOut: true };
    }
    if (qty <= threshold) {
      return { label: `Low (${qty})`, cls: "bg-[#FDF3E7] text-[#9E5705]", isLowOrOut: true };
    }
    return { label: `${qty} in stock`, cls: "bg-[#EAF6EE] text-[#14663b]", isLowOrOut: false };
  };

  const counts = useMemo(() => {
    let available = 0;
    let unavailable = 0;
    let lowOrOut = 0;
    for (const i of items) {
      if (i.effectiveAvailable) available += 1;
      else unavailable += 1;
      const qty = i.effectiveStockQty ?? null;
      const thr = i.effectiveLowStockThreshold ?? i.lowStockThreshold ?? 5;
      if (qty !== null && qty !== undefined && qty <= thr) lowOrOut += 1;
    }
    return { all: items.length, available, unavailable, lowOrOut };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (stockFilter === "available" && !i.effectiveAvailable) return false;
      if (stockFilter === "unavailable" && i.effectiveAvailable) return false;
      if (stockFilter === "low_or_out") {
        const qty = i.effectiveStockQty ?? null;
        const thr = i.effectiveLowStockThreshold ?? i.lowStockThreshold ?? 5;
        if (qty === null || qty === undefined || qty > thr) return false;
      }
      if (!q) return true;
      return i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q);
    });
  }, [items, search, stockFilter]);

  const branchName = branches.find((b) => b.id === branchId)?.shortName || branchId;

  const visibleIds = useMemo(() => filtered.map((i) => i.id), [filtered]);
  const selectedVisibleCount = useMemo(
    () => visibleIds.filter((id) => selectedIds.has(id)).length,
    [visibleIds, selectedIds]
  );
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;

  const toggleSelectItem = (itemId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const id of visibleIds) next.delete(id);
      } else {
        for (const id of visibleIds) next.add(id);
      }
      return next;
    });
  };

  const applyBulkAction = async (
    payload: { available?: boolean | null; visible?: boolean },
    label: string
  ) => {
    if (!branchId || !access.canManageBranchCatalog || bulkBusy || selectedIds.size === 0) return;
    const itemIds = Array.from(selectedIds);
    setBulkBusy(true);
    try {
      await apiFetch(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue/bulk-inventory`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemIds,
            ...payload,
            ...(bulkReason.trim() ? { reason: bulkReason.trim() } : {}),
          }),
        }
      );
      setStatusMsg(`Updated ${itemIds.length} dish(es): ${label} at ${branchName}.`);
      setBulkReason("");
      await load();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Bulk update failed.");
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            Branch Inventory
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Stock &amp; Availability · {branchName}
          </h1>
          <p className="text-xs text-muted">
            Manage availability, stock counts, and low-stock alerts for your assigned branch.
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

      {/* Filter pills + search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filter branch stock"
          className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar"
        >
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "available", label: `Available (${counts.available})` },
              { id: "unavailable", label: `Unavailable (${counts.unavailable})` },
              { id: "low_or_out", label: `Low / Out (${counts.lowOrOut})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              aria-pressed={stockFilter === pill.id}
              onClick={() => setStockFilter(pill.id)}
              className={`inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition ${
                stockFilter === pill.id
                  ? "border-brand bg-brand text-white"
                  : "border-border bg-white text-ink hover:bg-subtle"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex h-10 w-full items-center rounded-xl border border-border bg-white px-3 lg:w-72">
          <Search className="mr-2 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dishes…"
            aria-label="Search branch dishes"
            className="w-full bg-transparent text-xs outline-none"
          />
        </div>
      </div>

      {/* Bulk Update Action Bar */}
      {access.canManageBranchCatalog && selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Bulk inventory updates"
          className="flex flex-col gap-3 rounded-2xl border border-brand/30 bg-brand-soft/60 p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="inline-flex min-h-7 items-center rounded-full bg-brand px-2.5 font-bold text-white tabular-nums">
              {selectedIds.size} selected
            </span>
            <input
              type="text"
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              placeholder="Optional note (e.g. evening rush, restocked)…"
              aria-label="Optional reason for bulk stock update"
              className="h-9 w-full min-w-[200px] rounded-xl border border-border bg-white px-3 text-xs text-ink outline-none focus:border-brand sm:w-64"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void applyBulkAction({ available: true }, "marked available")}
              className="inline-flex min-h-9 items-center rounded-full bg-success px-3.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              Mark Available
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void applyBulkAction({ available: false }, "marked unavailable")}
              className="inline-flex min-h-9 items-center rounded-full bg-error px-3.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              Mark Unavailable
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void applyBulkAction({ available: null }, "reset to global availability")}
              className="inline-flex min-h-9 items-center rounded-full border border-border bg-white px-3 text-xs font-semibold text-ink transition hover:bg-subtle disabled:opacity-50"
            >
              Reset to Global
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void applyBulkAction({ visible: false }, "hidden at branch")}
              className="inline-flex min-h-9 items-center rounded-full border border-border bg-white px-3 text-xs font-semibold text-ink transition hover:bg-subtle disabled:opacity-50"
            >
              Hide
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void applyBulkAction({ visible: true }, "shown at branch")}
              className="inline-flex min-h-9 items-center rounded-full border border-border bg-white px-3 text-xs font-semibold text-ink transition hover:bg-subtle disabled:opacity-50"
            >
              Show
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setSelectedIds(new Set())}
              className="inline-flex min-h-9 items-center rounded-full px-2.5 text-xs font-semibold text-muted transition hover:text-ink disabled:opacity-50"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-white">
        {loading ? (
          <div className="p-5">
            <DashboardSkeleton lines={6} />
          </div>
        ) : error ? (
          <div className="p-5">
            <DashboardErrorState message={error} onRetry={() => void load()} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-5">
            <DashboardEmptyState
              title="No matching dishes"
              description="Try clearing the search query or switching the stock filter."
            />
          </div>
        ) : (
          <>
            {/* Mobile cards — availability toggle & stock edit stay immediately accessible */}
            <ul className="divide-y divide-border md:hidden">
              {filtered.map((item) => {
                const badge = getStockBadge(item);
                const checked = selectedIds.has(item.id);
                return (
                  <li key={item.id} className={`space-y-3 p-4 ${checked ? "bg-brand-soft/30" : ""}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {access.canManageBranchCatalog && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectItem(item.id)}
                            aria-label={`Select ${item.name}`}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-border-strong accent-brand"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                          <p className="mt-0.5 text-[11px] capitalize text-muted">
                            {item.category} ·{" "}
                            <span className="font-bold tabular-nums text-ink">
                              {formatEffectivePrice(item.effectiveRate)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.effectiveAvailable}
                        aria-label={`Toggle availability for ${item.name}`}
                        disabled={busyId === item.id || !access.canManageBranchCatalog}
                        onClick={() => void toggleAvailability(item)}
                        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
                          item.effectiveAvailable ? "bg-success" : "bg-border-strong"
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition ${
                            item.effectiveAvailable ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      {access.canManageBranchCatalog && (
                        <button
                          type="button"
                          onClick={() => openStockModal(item)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-page px-3 text-xs font-semibold text-ink hover:bg-subtle"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit Stock
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-border bg-page text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                  <tr>
                    {access.canManageBranchCatalog && (
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          aria-label="Select all visible dishes"
                          className="h-4 w-4 rounded border-border-strong accent-brand"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3">Dish</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Effective Price</th>
                    <th className="px-4 py-3">Stock Status</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => {
                    const badge = getStockBadge(item);
                    const checked = selectedIds.has(item.id);
                    return (
                      <tr key={item.id} className={checked ? "bg-brand-soft/30" : "hover:bg-page/60"}>
                        {access.canManageBranchCatalog && (
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelectItem(item.id)}
                              aria-label={`Select ${item.name}`}
                              className="h-4 w-4 rounded border-border-strong accent-brand"
                            />
                          </td>
                        )}
                        <td className="px-4 py-3 font-semibold text-ink">{item.name}</td>
                        <td className="px-4 py-3 capitalize text-muted">{item.category}</td>
                        <td className="px-4 py-3 font-bold tabular-nums text-ink">
                          {formatEffectivePrice(item.effectiveRate)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={item.effectiveAvailable}
                            aria-label={`Toggle availability for ${item.name}`}
                            disabled={busyId === item.id || !access.canManageBranchCatalog}
                            onClick={() => void toggleAvailability(item)}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
                              item.effectiveAvailable ? "bg-success" : "bg-border-strong"
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition ${
                                item.effectiveAvailable ? "translate-x-6" : "translate-x-1"
                              }`}
                            />
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {access.canManageBranchCatalog && (
                            <button
                              type="button"
                              onClick={() => openStockModal(item)}
                              className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-white px-3 text-[11px] font-semibold text-ink hover:bg-subtle"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              Edit Stock
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Stock Editor Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={closeStockModal} />
          <form
            onSubmit={(e) => void handleSaveStock(e)}
            className="relative z-10 w-full max-w-md space-y-4 rounded-2xl border border-border bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 id="stock-modal-title" className="text-base font-bold text-ink">
                  Edit Stock · {editing.name}
                </h2>
                <p className="text-xs text-muted">Scoped strictly to {branchName}</p>
              </div>
              <button
                type="button"
                aria-label="Close stock editor"
                onClick={closeStockModal}
                className="rounded-full p-1.5 text-muted hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-page p-3">
              <div>
                <p className="text-xs font-semibold text-ink">Track stock count</p>
                <p className="text-[11px] text-muted">
                  Disable to allow unlimited orders when available.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={trackStock}
                aria-label="Track stock count"
                onClick={() => setTrackStock((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                  trackStock ? "bg-brand" : "bg-border-strong"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition ${
                    trackStock ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {trackStock && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="branch-stock-qty" className="mb-1 block font-semibold text-ink">
                    Current Stock Qty
                  </label>
                  <input
                    id="branch-stock-qty"
                    type="number"
                    min={0}
                    max={100000}
                    required
                    value={stockQtyInput}
                    onChange={(e) => setStockQtyInput(e.target.value)}
                    className="h-10 w-full rounded-xl border border-border bg-white px-3 text-xs tabular-nums outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="branch-low-threshold" className="mb-1 block font-semibold text-ink">
                    Low-Stock Alert At
                  </label>
                  <input
                    id="branch-low-threshold"
                    type="number"
                    min={0}
                    max={10000}
                    required
                    value={thresholdInput}
                    onChange={(e) => setThresholdInput(e.target.value)}
                    className="h-10 w-full rounded-xl border border-border bg-white px-3 text-xs tabular-nums outline-none focus:border-brand"
                  />
                </div>
              </div>
            )}

            <div className="text-xs">
              <label htmlFor="branch-stock-reason" className="mb-1 block font-semibold text-ink">
                Reason (optional audit note)
              </label>
              <input
                id="branch-stock-reason"
                type="text"
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="Morning prep count, restock, wastage…"
                className="h-10 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-brand"
              />
            </div>

            {saveError && (
              <p className="rounded-xl bg-[#FCECED] px-3 py-2 text-xs font-medium text-error">
                {saveError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={closeStockModal}
                disabled={saving}
                className="min-h-10 rounded-xl border border-border bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-10 rounded-xl bg-brand px-5 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save Stock"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
