"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Ban,
  History,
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
import { resolveAdminAccess } from "@/lib/authz";
import { useScrollLoadMore } from "@/lib/useProgressiveItems";

const BRANCH_CATALOGUE_LIMIT = 80;

interface BranchCatalogueSummary {
  total: number;
  overrides: number;
  global: number;
  unavailable: number;
  restricted: number;
}
import { BasePricingTab } from "@/features/pricing/BasePricingTab";
import { BulkUpdatesTab } from "@/features/pricing/BulkUpdatesTab";
import { PriceHistoryTab } from "@/features/pricing/PriceHistoryTab";
import {
  formatCategoryLabel,
  formatDeltaBadge,
  formatRate,
  type BranchCatalogueItem,
  type BranchItemOverride,
  type BranchVariantOverride,
  type PricingVariant,
} from "@/features/pricing/pricingTypes";

type PricingTab = "overrides" | "base" | "bulk" | "history";
type StatusFilter = "all" | "override" | "global" | "unavailable";

const TABS: { id: PricingTab; label: string; icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }> }[] = [
  { id: "overrides", label: "Branch Overrides", icon: MapPin },
  { id: "base", label: "Base Pricing", icon: Tag },
  { id: "bulk", label: "Bulk Updates", icon: Layers },
  { id: "history", label: "Price History", icon: History },
];

function BranchPricingInner() {
  const { user, branches, selectedBranchId, setStatusMsg } = useAdmin();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOwner = user.role === "owner";
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const permittedBranches = useMemo(
    () =>
      access.allowedBranchIds === null
        ? branches
        : branches.filter((b) => access.allowedBranchIds!.includes(b.id)),
    [branches, access.allowedBranchIds]
  );

  const visibleTabs = useMemo(
    () => (isOwner ? TABS : TABS.filter((t) => t.id !== "base")),
    [isOwner]
  );

  const rawTab = (searchParams.get("tab") || "overrides") as PricingTab;
  const activeTab: PricingTab = visibleTabs.some((t) => t.id === rawTab) ? rawTab : "overrides";

  const setActiveTab = (tab: PricingTab) => {
    const basePath = pathname || "/branch-pricing";
    router.replace(tab === "overrides" ? basePath : `${basePath}?tab=${tab}`);
  };

  const [localBranchId, setLocalBranchId] = useState<string | null>(null);
  const preferredBranchId =
    selectedBranchId &&
    (access.allowedBranchIds === null || access.allowedBranchIds.includes(selectedBranchId))
      ? selectedBranchId
      : "";
  const branchId =
    (localBranchId && permittedBranches.some((b) => b.id === localBranchId) ? localBranchId : "") ||
    preferredBranchId ||
    access.defaultBranchId ||
    permittedBranches[0]?.id ||
    "";
  const activeBranchObj = permittedBranches.find((b) => b.id === branchId) ?? null;

  const [items, setItems] = useState<BranchCatalogueItem[]>([]);
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [serverSummary, setServerSummary] = useState<BranchCatalogueSummary | null>(null);
  const [totalItemsCount, setTotalItemsCount] = useState(0);
  const [hasMoreItems, setHasMoreItems] = useState(false);
  const [nextItemsOffset, setNextItemsOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [historyRefreshToken, setHistoryRefreshToken] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());

  // Edit Price Modal (supports item + branch variant overrides)
  const [editingItem, setEditingItem] = useState<BranchCatalogueItem | null>(null);
  const [modalRateInput, setModalRateInput] = useState("");
  const [modalReasonInput, setModalReasonInput] = useState("");
  const [variantDrafts, setVariantDrafts] = useState<Record<number, string>>({});
  const [modalError, setModalError] = useState("");
  const [modalSaving, setModalSaving] = useState(false);
  const [savingVariantId, setSavingVariantId] = useState<number | null>(null);

  const hasLoadedBranchRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = search.trim();
    const t = window.setTimeout(() => setDebouncedSearch(trimmed), trimmed ? 140 : 0);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadCatalogue = useCallback(
    async (isManualRefresh = false, append = false, offset = 0) => {
      if (!branchId) {
        setLoading(false);
        return;
      }
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const isSameBranchLoaded = hasLoadedBranchRef.current === branchId;
      if (append) {
        setLoadingMore(true);
      } else if (isManualRefresh && isSameBranchLoaded) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setError("");
      }
      try {
        const params = new URLSearchParams();
        params.set("limit", String(BRANCH_CATALOGUE_LIMIT));
        params.set("offset", String(offset));
        if (debouncedSearch) params.set("q", debouncedSearch);
        if (categoryFilter !== "all") params.set("category", categoryFilter);
        if (statusFilter !== "all") params.set("status", statusFilter);

        const data = await apiFetch<{
          categories?: string[];
          items: BranchCatalogueItem[];
          pagination?: { total: number; offset: number; limit: number; hasMore: boolean; nextOffset: number };
          summary?: BranchCatalogueSummary;
        }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue?${params.toString()}`,
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;

        if (Array.isArray(data.categories)) {
          setAllCategories(data.categories);
        }
        if (data.summary) setServerSummary(data.summary);

        const incoming = data.items || [];
        if (append) {
          setItems((prev) => {
            const seen = new Set(prev.map((i) => i.id));
            return [...prev, ...incoming.filter((i) => !seen.has(i.id))];
          });
        } else {
          setItems(incoming);
        }
        if (data.pagination) {
          setTotalItemsCount(data.pagination.total);
          setHasMoreItems(data.pagination.hasMore);
          setNextItemsOffset(data.pagination.nextOffset);
        } else {
          setTotalItemsCount(incoming.length);
          setHasMoreItems(false);
          setNextItemsOffset(incoming.length);
        }
        setError("");
        hasLoadedBranchRef.current = branchId;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!append && !isSameBranchLoaded) {
          setError(err instanceof Error ? err.message : "Failed to load branch pricing.");
        } else if (!append) {
          setStatusMsg(err instanceof Error ? err.message : "Could not refresh branch pricing.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [branchId, debouncedSearch, categoryFilter, statusFilter, setStatusMsg]
  );

  const loadMoreItems = useCallback(() => {
    if (!hasMoreItems || loadingMore || loading) return;
    void loadCatalogue(false, true, nextItemsOffset);
  }, [hasMoreItems, loadingMore, loading, loadCatalogue, nextItemsOffset]);

  const itemsSentinelRef = useScrollLoadMore({
    hasMore: hasMoreItems,
    loading: loading || loadingMore,
    onLoadMore: loadMoreItems,
  });

  useEffect(() => {
    setEditingItem(null);
    setModalError("");
    void loadCatalogue(false, false, 0);
    return () => {
      abortRef.current?.abort();
    };
  }, [loadCatalogue]);

  useEffect(() => {
    if (!editingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditingItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingItem]);

  const saveOverride = async (
    item: BranchCatalogueItem,
    rateOverride?: number | null,
    available?: boolean | null,
    reason?: string | null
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
            reason: reason?.trim() || "Admin branch override",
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
      setHistoryRefreshToken((n) => n + 1);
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

  const saveVariantOverride = async (item: BranchCatalogueItem, variant: PricingVariant) => {
    const raw = (variantDrafts[variant.id] ?? "").trim();
    const parsed = raw === "" ? null : Number(raw);
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 0)) {
      setModalError(`Variant "${variant.label}" override must be a non-negative whole number.`);
      return;
    }
    setSavingVariantId(variant.id);
    setModalError("");
    try {
      const res = await apiFetch<{ override: BranchVariantOverride }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue/variants/${encodeURIComponent(String(variant.id))}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            overrideRate: parsed,
            reason: modalReasonInput.trim() || "Admin branch variant override",
          }),
        }
      );
      setItems((prev) =>
        prev.map((row) => {
          if (row.id !== item.id || !Array.isArray(row.variants)) return row;
          const nextVariants = row.variants.map((v) =>
            v.id === variant.id ? { ...v, branchOverride: res.override } : v
          );
          const updated = { ...row, variants: nextVariants };
          if (editingItem?.id === item.id) setEditingItem(updated);
          return updated;
        })
      );
      setHistoryRefreshToken((n) => n + 1);
      setStatusMsg(`Updated variant override for ${item.name} (${variant.label}).`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Could not save variant override.");
    } finally {
      setSavingVariantId(null);
    }
  };

  const categories = useMemo(() => {
    if (allCategories.length > 0) return allCategories;
    const unique = Array.from(new Set(items.map((it) => it.category).filter(Boolean)));
    return unique.sort((a, b) => a.localeCompare(b));
  }, [allCategories, items]);

  const counts = useMemo(() => {
    if (serverSummary) return serverSummary;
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
    return { total: items.length, overrides, global, unavailable, restricted };
  }, [serverSummary, items]);

  const hasFilters =
    Boolean(search.trim()) || categoryFilter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setStatusFilter("all");
  };

  const pagedItems = items;
  const shownItemsCount = items.length;
  const displayTotalItems = totalItemsCount || items.length;

  const openPriceModal = (it: BranchCatalogueItem) => {
    const savedOverrideRate = it.branchOverride?.overrideRate ?? null;
    setEditingItem(it);
    setModalRateInput(savedOverrideRate !== null ? String(savedOverrideRate) : "");
    setModalReasonInput("");
    const vDrafts: Record<number, string> = {};
    for (const v of it.variants || []) {
      vDrafts[v.id] =
        v.branchOverride?.overrideRate !== null && v.branchOverride?.overrideRate !== undefined
          ? String(v.branchOverride.overrideRate)
          : "";
    }
    setVariantDrafts(vDrafts);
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
    const ok = await saveOverride(editingItem, parsed, undefined, modalReasonInput);
    setModalSaving(false);
    if (ok) setEditingItem(null);
    else setModalError("Could not save branch override. Please try again.");
  };

  const resetToGlobal = async () => {
    if (!editingItem || modalSaving) return;
    setModalSaving(true);
    setModalError("");
    const ok = await saveOverride(editingItem, null, undefined, modalReasonInput || "Reset to global rate");
    setModalSaving(false);
    if (ok) setEditingItem(null);
    else setModalError("Could not reset price override.");
  };

  const branchLabel = activeBranchObj?.shortName || activeBranchObj?.name || branchId || "Select a branch";

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header + Tabs */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            Pricing Management
          </p>
          <h1 className="text-[24px] font-extrabold tracking-[-0.02em] text-ink sm:text-[28px]">
            Pricing
          </h1>
          <p className="mt-0.5 text-xs text-muted sm:text-sm">
            Manage base prices, branch overrides, atomic bulk updates, and immutable price history.
          </p>
        </div>

        {activeTab === "overrides" && (
          <div className="flex flex-wrap items-center gap-2">
            {permittedBranches.length > 1 && permittedBranches.length <= 3 ? (
              <div
                role="group"
                aria-label="Select branch"
                className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1 shadow-xs"
              >
                {permittedBranches.map((b) => {
                  const active = b.id === branchId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setLocalBranchId(b.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active ? "bg-brand text-white shadow-xs" : "text-ink hover:bg-subtle"
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {b.shortName || b.name}
                    </button>
                  );
                })}
              </div>
            ) : permittedBranches.length > 3 ? (
              <CustomSelect
                ariaLabel="Select branch for pricing overrides"
                value={branchId}
                onChange={(val) => setLocalBranchId(val)}
                icon={<MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />}
                options={permittedBranches.map((b) => ({ value: b.id, label: b.shortName || b.name }))}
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
        )}
      </div>

      {/* Section Pill Tabs */}
      <div
        role="tablist"
        aria-label="Pricing sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
      >
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-brand text-white shadow-xs"
                  : "border border-border bg-card text-ink hover:bg-subtle"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden={true} />
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === "base" && (
        <BasePricingTab
          isOwner={isOwner}
          onNotify={setStatusMsg}
          onBasePriceChanged={() => {
            setHistoryRefreshToken((n) => n + 1);
            void loadCatalogue(false);
          }}
        />
      )}

      {activeTab === "bulk" && (
        <BulkUpdatesTab
          branches={permittedBranches}
          isOwner={isOwner}
          defaultBranchId={branchId}
          onNotify={setStatusMsg}
          onApplied={() => {
            setHistoryRefreshToken((n) => n + 1);
            void loadCatalogue(false);
          }}
        />
      )}

      {activeTab === "history" && (
        <PriceHistoryTab
          branches={permittedBranches}
          isOwner={isOwner}
          defaultBranchId={branchId}
          refreshToken={historyRefreshToken}
        />
      )}

      {activeTab === "overrides" && (
        <>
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
                  aria-label="Search item or category"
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
                        const isOutOfStock = it.branchOverride?.stockQty === 0;
                        const locked = !it.globalAvailable || !it.visible || isOutOfStock;
                        const busy = savingIds.has(it.id);
                        const variantCount = Array.isArray(it.variants) ? it.variants.length : 0;

                        return (
                          <tr key={it.id} className="transition-colors hover:bg-subtle/30">
                            <td className="px-5 py-3.5">
                              <p className="text-sm font-semibold text-ink">{it.name}</p>
                              <p className="mt-0.5 text-[11px] text-muted">
                                {formatCategoryLabel(it.category)}
                                {variantCount > 0 ? ` · ${variantCount} variant(s)` : ""}
                                {!it.globalAvailable
                                  ? " · Sold out globally"
                                  : !it.visible
                                    ? " · Not sold here"
                                    : isOutOfStock
                                      ? " · Out of stock (0)"
                                      : it.branchOverride?.stockQty !== null &&
                                          it.branchOverride?.stockQty !== undefined
                                        ? ` · ${it.branchOverride.stockQty} left`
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
                                  isOverride ? "bg-brand-soft text-brand" : "bg-subtle text-muted"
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
                                      ? "Not Sold"
                                      : isOutOfStock
                                        ? "Out of stock"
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
                    const isOutOfStock = it.branchOverride?.stockQty === 0;
                    const locked = !it.globalAvailable || !it.visible || isOutOfStock;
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
                              isOverride ? "bg-brand-soft text-brand" : "bg-subtle text-muted"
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
                                  ? "Not Sold"
                                  : isOutOfStock
                                    ? "Out of stock"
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

          {!loading && !error && hasMoreItems && (
            <div
              ref={itemsSentinelRef}
              aria-live="polite"
              className="flex items-center justify-center py-3 text-xs font-medium text-muted tabular-nums"
            >
              {loadingMore
                ? `Loading more items (${shownItemsCount} of ${displayTotalItems})…`
                : `Showing ${shownItemsCount} of ${displayTotalItems} items — scroll for more`}
            </div>
          )}
        </>
      )}

      {/* Centered Modal: Edit Branch Price & Variant Overrides */}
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
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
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

            <form
              onSubmit={submitPriceModal}
              className="space-y-4 overflow-y-auto px-5 py-5 text-xs"
            >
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
              </div>

              <div>
                <label
                  htmlFor="branch-override-reason-input"
                  className="mb-1.5 block text-xs font-semibold text-ink"
                >
                  Audit Reason (optional)
                </label>
                <input
                  id="branch-override-reason-input"
                  type="text"
                  maxLength={500}
                  value={modalReasonInput}
                  onChange={(e) => setModalReasonInput(e.target.value)}
                  placeholder="e.g. Local market pricing"
                  className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                />
              </div>

              {Array.isArray(editingItem.variants) && editingItem.variants.length > 0 && (
                <div className="space-y-2 rounded-xl border border-border bg-subtle/35 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Branch Variant Overrides
                  </p>
                  {editingItem.variants.map((v) => (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <div>
                        <p className="font-semibold text-ink">{v.label}</p>
                        <p className="text-[10px] text-muted">
                          {v.multiplier}× · Base{" "}
                          {v.overrideRate !== null && v.overrideRate !== undefined
                            ? `₹${v.overrideRate}`
                            : editingItem.globalRate !== null
                              ? `₹${Math.round(editingItem.globalRate * v.multiplier)}`
                              : "—"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          placeholder="Inherit"
                          aria-label={`Branch variant override for ${v.label}`}
                          value={variantDrafts[v.id] ?? ""}
                          onChange={(e) =>
                            setVariantDrafts((prev) => ({ ...prev, [v.id]: e.target.value }))
                          }
                          className="w-20 rounded-lg border border-border bg-page px-2 py-1 text-xs tabular-nums outline-none focus:border-brand"
                        />
                        <button
                          type="button"
                          disabled={savingVariantId === v.id}
                          onClick={() => void saveVariantOverride(editingItem, v)}
                          className="rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                        >
                          {savingVariantId === v.id ? "…" : "Save"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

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

export default function BranchPricingPage() {
  return (
    <Suspense
      fallback={
        <SurfaceCard>
          <DashboardSkeleton lines={6} />
        </SurfaceCard>
      }
    >
      <BranchPricingInner />
    </Suspense>
  );
}
