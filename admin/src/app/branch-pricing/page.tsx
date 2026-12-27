"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Layers,
  MapPin,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";

interface BranchItemOverride {
  id: number;
  branchId: string;
  menuItemId: string;
  overrideRate: number | null;
  available: boolean | null;
  visible: boolean;
  updatedBy: string | null;
  updatedAt: string;
}

interface BranchCatalogueItem {
  id: string;
  name: string;
  category: string;
  globalRate: number | null;
  globalAvailable: boolean;
  visible: boolean;
  /** Effective availability (globalAvailable && branchOverride.available !== false && visible). */
  available: boolean;
  /** Effective rate (branchOverride.overrideRate ?? globalRate). */
  rate: number | null;
  priceSource: "branch-item-override" | "global-item-rate" | "unlisted";
  branchOverride: BranchItemOverride | null;
}

type StatusFilter = "all" | "override" | "global" | "unavailable";

const PAGE_SIZE = 20;

function formatRate(val: number | null): string {
  return val !== null ? `₹${val}` : "—";
}

function formatCategoryLabel(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDeltaBadge(globalRate: number | null, branchRate: number | null): string | null {
  if (globalRate === null || branchRate === null || globalRate === branchRate) return null;
  const diff = branchRate - globalRate;
  return diff > 0 ? `+₹${diff}` : `-₹${Math.abs(diff)}`;
}

export default function BranchPricingPage() {
  const { branches, selectedBranchId, setStatusMsg } = useAdmin();
  const [localBranchId, setLocalBranchId] = useState<string | null>(null);
  const branchId = localBranchId || selectedBranchId || branches[0]?.id || "";
  const activeBranchObj = branches.find((b) => b.id === branchId) ?? null;

  const [items, setItems] = useState<BranchCatalogueItem[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());

  // Edit Price Modal
  const [editingItem, setEditingItem] = useState<BranchCatalogueItem | null>(null);
  const [modalRateInput, setModalRateInput] = useState("");
  const [modalError, setModalError] = useState("");
  const [modalSaving, setModalSaving] = useState(false);

  const hasLoadedBranchRef = useRef<string | null>(null);

  const loadCatalogue = useCallback(async (isManualRefresh = false) => {
    if (!branchId) {
      setLoading(false);
      return;
    }
    const isSameBranchLoaded = hasLoadedBranchRef.current === branchId;
    if (!isSameBranchLoaded) {
      setLoading(true);
      setError("");
    } else if (isManualRefresh) {
      setRefreshing(true);
    }
    try {
      const data = await apiFetch<{ items: BranchCatalogueItem[] }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue`
      );
      setItems(data.items || []);
      setError("");
      hasLoadedBranchRef.current = branchId;
    } catch (err) {
      if (!isSameBranchLoaded) {
        setError(err instanceof Error ? err.message : "Failed to load branch pricing.");
      } else {
        setStatusMsg(err instanceof Error ? err.message : "Could not refresh branch pricing.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [branchId, setStatusMsg]);

  useEffect(() => {
    setEditingItem(null);
    setModalError("");
    setPage(1);
    void loadCatalogue(false);
  }, [loadCatalogue]);

  useEffect(() => {
    if (!editingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditingItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingItem]);

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, statusFilter]);

  const saveOverride = async (
    item: BranchCatalogueItem,
    rateOverride?: number | null,
    available?: boolean | null
  ): Promise<boolean> => {
    if (rateOverride !== undefined && rateOverride !== null) {
      if (!Number.isInteger(rateOverride) || rateOverride < 0) {
        setStatusMsg("Override price must be a non-negative whole number.");
        return false;
      }
    }
    if (savingIds.has(item.id)) return false;
    setSavingIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
    try {
      const data = await apiFetch<{
        override: BranchItemOverride;
        item?: BranchCatalogueItem;
      }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue/items/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(rateOverride !== undefined ? { overrideRate: rateOverride } : {}),
            ...(available !== undefined ? { available } : {}),
            reason: "Admin branch override",
          }),
        }
      );
      setItems((prev) =>
        prev.map((row) => {
          if (row.id !== item.id) return row;
          if (data.item) return { ...row, ...data.item };
          const nextOverride = data.override ?? row.branchOverride;
          const nextRate = nextOverride?.overrideRate ?? row.globalRate;
          const nextAvailable =
            row.globalAvailable &&
            nextOverride?.visible !== false &&
            nextOverride?.available !== false;
          const nextPriceSource =
            nextOverride?.overrideRate !== null && nextOverride?.overrideRate !== undefined
              ? "branch-item-override"
              : row.globalRate !== null
                ? "global-item-rate"
                : "unlisted";
          return {
            ...row,
            branchOverride: nextOverride,
            rate: nextRate,
            available: nextAvailable,
            visible: nextOverride?.visible !== false,
            priceSource: nextPriceSource,
          };
        })
      );
      setStatusMsg(
        rateOverride === null
          ? `Reset ${item.name} to global rate.`
          : `Updated branch override for ${item.name}.`
      );
      return true;
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not save override.");
      return false;
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const categories = useMemo(() => {
    const unique = Array.from(new Set(items.map((it) => it.category).filter(Boolean)));
    return unique.sort((a, b) => a.localeCompare(b));
  }, [items]);

  const counts = useMemo(() => {
    let overrides = 0;
    let global = 0;
    let unavailable = 0;
    let restricted = 0;
    for (const it of items) {
      if (it.priceSource === "branch-item-override") overrides += 1;
      else global += 1;
      if (!it.globalAvailable || !it.visible) restricted += 1;
      else if (!it.available) unavailable += 1;
    }
    return {
      total: items.length,
      overrides,
      global,
      unavailable,
      restricted,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (categoryFilter !== "all" && it.category !== categoryFilter) return false;
      if (statusFilter === "override" && it.priceSource !== "branch-item-override") return false;
      if (statusFilter === "global" && it.priceSource === "branch-item-override") return false;
      if (statusFilter === "unavailable" && it.available) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        formatCategoryLabel(it.category).toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter, statusFilter]);

  const hasFilters =
    Boolean(search.trim()) || categoryFilter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setStatusFilter("all");
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);
  const rangeStart = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filtered.length);

  const openPriceModal = (it: BranchCatalogueItem) => {
    const savedOverrideRate = it.branchOverride?.overrideRate ?? null;
    setEditingItem(it);
    setModalRateInput(savedOverrideRate !== null ? String(savedOverrideRate) : "");
    setModalError("");
  };

  const submitPriceModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || modalSaving) return;
    const raw = modalRateInput.trim();
    const parsed = raw === "" ? null : Number(raw);
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 0)) {
      setModalError("Enter a non-negative whole number (₹), or leave blank to use the global rate.");
      return;
    }
    setModalSaving(true);
    setModalError("");
    const ok = await saveOverride(editingItem, parsed);
    setModalSaving(false);
    if (ok) {
      setEditingItem(null);
    } else {
      setModalError("Could not save branch override. Please try again.");
    }
  };

  const resetToGlobal = async () => {
    if (!editingItem || modalSaving) return;
    setModalSaving(true);
    setModalError("");
    const ok = await saveOverride(editingItem, null);
    setModalSaving(false);
    if (ok) {
      setEditingItem(null);
    } else {
      setModalError("Could not reset price override.");
    }
  };

  const branchLabel = activeBranchObj?.shortName || activeBranchObj?.name || branchId || "Select a branch";

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header + Branch Switcher */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            Branch Pricing
          </p>
          <h1 className="text-[24px] font-extrabold tracking-[-0.02em] text-ink sm:text-[28px]">
            Branch Pricing Overrides
          </h1>
          <p className="mt-0.5 text-xs text-muted sm:text-sm">
            Override global prices or toggle availability strictly for{" "}
            <strong className="font-semibold text-ink">{branchLabel}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {branches.length > 1 && branches.length <= 3 ? (
            <div
              role="group"
              aria-label="Select branch"
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1 shadow-xs"
            >
              {branches.map((b) => {
                const active = b.id === branchId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLocalBranchId(b.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-brand text-white shadow-xs"
                        : "text-ink hover:bg-subtle"
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {b.shortName || b.name}
                  </button>
                );
              })}
            </div>
          ) : branches.length > 3 ? (
            <CustomSelect
              ariaLabel="Select branch for pricing overrides"
              value={branchId}
              onChange={(val) => setLocalBranchId(val)}
              icon={<MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />}
              options={branches.map((b) => ({ value: b.id, label: b.shortName || b.name }))}
            />
          ) : null}

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadCatalogue(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-xs font-semibold text-ink transition hover:bg-subtle disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`rounded-2xl border bg-card p-3.5 text-left transition sm:p-4 ${
            statusFilter === "all"
              ? "border-brand/50 ring-1 ring-brand/15"
              : "border-border hover:border-border-strong"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Total Items</span>
            <Layers className="h-4 w-4 text-muted" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-ink">
            {loading ? "—" : counts.total}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("override")}
          className={`rounded-2xl border bg-card p-3.5 text-left transition sm:p-4 ${
            statusFilter === "override"
              ? "border-brand/50 ring-1 ring-brand/15"
              : "border-border hover:border-border-strong"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Custom Overrides</span>
            <Sparkles className="h-4 w-4 text-brand" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-brand">
            {loading ? "—" : counts.overrides}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("unavailable")}
          className={`rounded-2xl border bg-card p-3.5 text-left transition sm:p-4 ${
            statusFilter === "unavailable"
              ? "border-brand/50 ring-1 ring-brand/15"
              : "border-border hover:border-border-strong"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Branch Unavailable</span>
            <Ban className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#991B1B]">
            {loading ? "—" : counts.unavailable}
          </p>
        </button>

        <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Global / Hidden</span>
            <Tag className="h-4 w-4 text-muted" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-ink">
            {loading ? "—" : counts.restricted}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filter items by override status"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
        >
          {(
            [
              { id: "all", label: `All (${counts.total})` },
              { id: "override", label: `Overrides (${counts.overrides})` },
              { id: "global", label: `Global Rate (${counts.global})` },
              { id: "unavailable", label: `Unavailable (${counts.unavailable + counts.restricted})` },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-brand text-white"
                    : "border border-border bg-card text-ink hover:bg-subtle"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 flex-1 items-center rounded-full border border-border bg-card px-3 sm:w-56 sm:flex-none">
            <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item or category…"
              className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-muted/80"
            />
          </div>

          {categories.length > 0 && (
            <CustomSelect
              ariaLabel="Filter by category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: "all", label: "All categories" },
                ...categories.map((cat) => ({ value: cat, label: formatCategoryLabel(cat) })),
              ]}
            />
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Catalogue Table (Desktop) & Cards (Mobile) */}
      <SurfaceCard className="overflow-hidden p-0">
        {loading ? (
          <div className="p-5">
            <DashboardSkeleton lines={6} />
          </div>
        ) : error ? (
          <div className="p-5">
            <DashboardErrorState message={error} onRetry={() => void loadCatalogue(true)} />
          </div>
        ) : pagedItems.length === 0 ? (
          <div className="p-5">
            <DashboardEmptyState
              title="No matching items"
              description="Try a different search query, category, or status filter."
              action={
                hasFilters ? (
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
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-subtle/50 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    <th className="px-5 py-3">Item</th>
                    <th className="px-4 py-3 text-right">Global Rate</th>
                    <th className="px-4 py-3 text-right">Branch Rate</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Availability</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pagedItems.map((it) => {
                    const isOverride = it.priceSource === "branch-item-override";
                    const delta = isOverride ? formatDeltaBadge(it.globalRate, it.rate) : null;
                    const branchExplicitlyDisabled = it.branchOverride?.available === false;
                    const toggleTarget = branchExplicitlyDisabled ? true : false;
                    const locked = !it.globalAvailable || !it.visible;
                    const busy = savingIds.has(it.id);

                    return (
                      <tr key={it.id} className="transition-colors hover:bg-subtle/30">
                        <td className="px-5 py-3.5">
                          <p className="text-sm font-semibold text-ink">{it.name}</p>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {formatCategoryLabel(it.category)}
                            {!it.globalAvailable
                              ? " · Sold out globally"
                              : !it.visible
                                ? " · Hidden in branch"
                                : ""}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium tabular-nums text-muted">
                          {formatRate(it.globalRate)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className="text-sm font-bold tabular-nums text-ink">
                            {formatRate(it.rate)}
                          </span>
                          {delta && (
                            <span className="ml-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-brand">
                              {delta}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isOverride
                                ? "bg-brand-soft text-brand"
                                : "bg-subtle text-muted"
                            }`}
                          >
                            {isOverride ? "Branch override" : "Global rate"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={it.available}
                              aria-label={`Toggle availability for ${it.name}`}
                              disabled={locked || busy}
                              onClick={() => void saveOverride(it, undefined, toggleTarget)}
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 ${
                                it.available ? "bg-[#16A34A]" : "bg-border-strong"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform motion-reduce:transition-none ${
                                  it.available ? "translate-x-4" : "translate-x-0"
                                }`}
                              />
                            </button>
                            <span
                              className={`whitespace-nowrap text-[11px] font-semibold ${
                                locked
                                  ? "text-muted"
                                  : it.available
                                    ? "text-[#14663b]"
                                    : "text-[#991B1B]"
                              }`}
                            >
                              {!it.globalAvailable
                                ? "Global Sold Out"
                                : !it.visible
                                  ? "Hidden"
                                  : it.available
                                    ? "Available"
                                    : "Unavailable"}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openPriceModal(it)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-brand/50 hover:bg-brand-soft/45 hover:text-brand"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Edit Price
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-border md:hidden">
              {pagedItems.map((it) => {
                const isOverride = it.priceSource === "branch-item-override";
                const delta = isOverride ? formatDeltaBadge(it.globalRate, it.rate) : null;
                const branchExplicitlyDisabled = it.branchOverride?.available === false;
                const toggleTarget = branchExplicitlyDisabled ? true : false;
                const locked = !it.globalAvailable || !it.visible;
                const busy = savingIds.has(it.id);

                return (
                  <div key={it.id} className="space-y-3 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink">{it.name}</p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {formatCategoryLabel(it.category)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isOverride
                            ? "bg-brand-soft text-brand"
                            : "bg-subtle text-muted"
                        }`}
                      >
                        {isOverride ? "Override" : "Global"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-border bg-subtle/40 px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Global Rate
                        </p>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-muted">
                          {formatRate(it.globalRate)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border bg-card px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Branch Rate
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold tabular-nums text-ink">
                          {formatRate(it.rate)}
                          {delta && (
                            <span className="ml-1 rounded-full bg-brand-soft px-1.5 py-0.5 text-[9px] font-bold text-brand">
                              {delta}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={it.available}
                          aria-label={`Toggle availability for ${it.name}`}
                          disabled={locked || busy}
                          onClick={() => void saveOverride(it, undefined, toggleTarget)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 ${
                            it.available ? "bg-[#16A34A]" : "bg-border-strong"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform motion-reduce:transition-none ${
                              it.available ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                        <span
                          className={`text-[11px] font-semibold ${
                            locked
                              ? "text-muted"
                              : it.available
                                ? "text-[#14663b]"
                                : "text-[#991B1B]"
                          }`}
                        >
                          {!it.globalAvailable
                            ? "Global Sold Out"
                            : !it.visible
                              ? "Hidden"
                              : it.available
                                ? "Available"
                                : "Unavailable"}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => openPriceModal(it)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        Edit Price
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </SurfaceCard>

      {/* Pagination */}
      {!loading && !error && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 text-xs text-muted shadow-xs">
          <span className="tabular-nums">
            Showing {rangeStart}–{rangeEnd} of {filtered.length} · Page {safePage}/{totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-full border border-border bg-card px-3.5 py-1.5 font-semibold text-ink transition hover:bg-subtle disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-full border border-border bg-card px-3.5 py-1.5 font-semibold text-ink transition hover:bg-subtle disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Centered Modal: Edit Branch Price Override */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={() => setEditingItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-branch-price-title"
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="edit-branch-price-title"
                  className="truncate text-base font-bold text-ink"
                >
                  {editingItem.name}
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  {branchLabel} · {formatCategoryLabel(editingItem.category)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditingItem(null)}
                className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitPriceModal} className="space-y-4 px-5 py-5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-border bg-subtle/40 px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                    Global Rate
                  </p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-ink">
                    {formatRate(editingItem.globalRate)}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-card px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                    Current Override
                  </p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-brand">
                    {editingItem.branchOverride?.overrideRate !== null &&
                    editingItem.branchOverride?.overrideRate !== undefined
                      ? `₹${editingItem.branchOverride.overrideRate}`
                      : "None"}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="branch-override-rate-input"
                  className="mb-1.5 block text-xs font-semibold text-ink"
                >
                  Branch Override Price (₹)
                </label>
                <input
                  id="branch-override-rate-input"
                  type="number"
                  min={0}
                  step={1}
                  autoFocus
                  placeholder={
                    editingItem.globalRate !== null
                      ? `Leave blank for ₹${editingItem.globalRate}`
                      : "Leave blank for unlisted"
                  }
                  value={modalRateInput}
                  onChange={(e) => {
                    setModalRateInput(e.target.value);
                    setModalError("");
                  }}
                  className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm tabular-nums text-ink outline-none focus:border-brand"
                />
                <p className="mt-1 text-[11px] text-muted">
                  Applies only to {branchLabel}. Leave blank to inherit the global rate.
                </p>
              </div>

              {modalError && (
                <p className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 font-medium text-[#991B1B]">
                  {modalError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                {editingItem.branchOverride?.overrideRate !== null &&
                editingItem.branchOverride?.overrideRate !== undefined ? (
                  <button
                    type="button"
                    disabled={modalSaving}
                    onClick={() => void resetToGlobal()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-semibold text-muted transition hover:bg-subtle hover:text-ink disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset to Global
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={modalSaving}
                    onClick={() => setEditingItem(null)}
                    className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={modalSaving}
                    className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {modalSaving ? "Saving…" : "Save Price"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
