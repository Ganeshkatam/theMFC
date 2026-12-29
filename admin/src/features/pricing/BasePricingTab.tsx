"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pencil, RefreshCw, RotateCcw, Save, Search, X } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";
import { useScrollLoadMore } from "@/lib/useProgressiveItems";

const BASE_PRICING_LIMIT = 25;
import {
  formatCategoryLabel,
  formatRate,
  type CatalogItemRecord,
  type PricingVariant,
} from "./pricingTypes";

interface BasePricingTabProps {
  isOwner: boolean;
  onNotify: (msg: string) => void;
  onBasePriceChanged: () => void;
}

type EditTarget =
  | { kind: "item"; item: CatalogItemRecord }
  | { kind: "variant"; item: CatalogItemRecord; variant: PricingVariant };

export function BasePricingTab({
  isOwner,
  onNotify,
  onBasePriceChanged,
}: BasePricingTabProps) {
  const [items, setItems] = useState<CatalogItemRecord[]>([]);
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);

  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [rateInput, setRateInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);

  const hasLoadedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = search.trim();
    const t = window.setTimeout(() => setDebouncedSearch(trimmed), trimmed ? 220 : 0);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadBasePricing = useCallback(
    async (isManual = false, append = false, offset = 0) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (append) {
        setLoadingMore(true);
      } else if (isManual && hasLoadedRef.current) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setError("");
      }
      try {
        const params = new URLSearchParams();
        params.set("limit", String(BASE_PRICING_LIMIT));
        params.set("offset", String(offset));
        if (debouncedSearch) params.set("q", debouncedSearch);
        if (categoryFilter !== "all") params.set("category", categoryFilter);

        const data = await apiFetch<{
          categories?: { id: string }[];
          items: CatalogItemRecord[];
          pagination?: { total: number; offset: number; limit: number; hasMore: boolean; nextOffset: number };
        }>(`/admin/catalog?${params.toString()}`, { signal: controller.signal });
        if (controller.signal.aborted) return;

        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setAllCategories(
            Array.from(new Set(data.categories.map((c) => c.id).filter(Boolean))).sort((a, b) =>
              a.localeCompare(b)
            )
          );
        }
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
          setTotalCount(data.pagination.total);
          setHasMore(data.pagination.hasMore);
          setNextOffset(data.pagination.nextOffset);
        } else {
          setTotalCount(incoming.length);
          setHasMore(false);
          setNextOffset(incoming.length);
        }
        setError("");
        hasLoadedRef.current = true;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!append && !hasLoadedRef.current) {
          setError(err instanceof Error ? err.message : "Failed to load base pricing.");
        } else if (!append) {
          onNotify(err instanceof Error ? err.message : "Could not refresh base pricing.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [debouncedSearch, categoryFilter, onNotify]
  );

  useEffect(() => {
    void loadBasePricing(false, false, 0);
    return () => {
      abortRef.current?.abort();
    };
  }, [loadBasePricing]);

  const loadMore = useCallback(() => {
    if (!hasMore || loadingMore || loading) return;
    void loadBasePricing(false, true, nextOffset);
  }, [hasMore, loadingMore, loading, loadBasePricing, nextOffset]);

  const sentinelRef = useScrollLoadMore({
    hasMore,
    loading: loading || loadingMore,
    onLoadMore: loadMore,
  });

  useEffect(() => {
    if (!editTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editTarget]);

  const categories = useMemo(() => {
    if (allCategories.length > 0) return allCategories;
    return Array.from(new Set(items.map((i) => i.category).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [allCategories, items]);

  const paged = items;
  const shownCount = items.length;
  const displayTotal = totalCount || items.length;

  const openItemEdit = (item: CatalogItemRecord) => {
    setEditTarget({ kind: "item", item });
    setRateInput(item.rate !== null ? String(item.rate) : "");
    setReasonInput("");
    setModalError("");
  };

  const openVariantEdit = (item: CatalogItemRecord, variant: PricingVariant) => {
    setEditTarget({ kind: "variant", item, variant });
    setRateInput(
      variant.overrideRate !== null && variant.overrideRate !== undefined
        ? String(variant.overrideRate)
        : ""
    );
    setReasonInput("");
    setModalError("");
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || saving) return;
    const raw = rateInput.trim();
    const parsed = raw === "" ? null : Number(raw);
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 0)) {
      setModalError("Enter a non-negative whole number (₹), or leave blank.");
      return;
    }

    setSaving(true);
    setModalError("");
    try {
      if (editTarget.kind === "item") {
        const res = await apiFetch<{ item: CatalogItemRecord }>("/menu", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editTarget.item.id,
            rate: parsed,
            reason: reasonInput.trim() || undefined,
          }),
        });
        setItems((prev) =>
          prev.map((m) => (m.id === editTarget.item.id ? { ...m, ...res.item } : m))
        );
        onNotify(`Updated base price for ${editTarget.item.name}.`);
      } else {
        const res = await apiFetch<{ variant: PricingVariant }>(
          `/admin/v1/pricing/variants/${encodeURIComponent(String(editTarget.variant.id))}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              overrideRate: parsed,
              reason: reasonInput.trim() || undefined,
            }),
          }
        );
        setItems((prev) =>
          prev.map((m) => {
            if (m.id !== editTarget.item.id || !Array.isArray(m.variants)) return m;
            return {
              ...m,
              variants: m.variants.map((v) =>
                v.id === editTarget.variant.id
                  ? { ...v, overrideRate: res.variant.overrideRate }
                  : v
              ),
            };
          })
        );
        onNotify(`Updated base rate for ${editTarget.item.name} (${editTarget.variant.label}).`);
      }
      setEditTarget(null);
      onBasePriceChanged();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Could not save base price.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 flex-1 items-center rounded-full border border-border bg-card px-3 sm:w-64 sm:flex-none">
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
              ariaLabel="Filter base pricing by category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: "all", label: "All categories" },
                ...categories.map((cat) => ({ value: cat, label: formatCategoryLabel(cat) })),
              ]}
            />
          )}
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadBasePricing(true)}
          className="inline-flex h-9 items-center gap-1.5 self-start rounded-full border border-border bg-card px-4 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-60 sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      {!isOwner && (
        <div className="rounded-xl border border-[#F3DFB8] bg-[#FFF7E6] px-4 py-2.5 text-xs font-medium text-[#9A6008]">
          Read-only view. Only owner accounts can modify global base prices.
        </div>
      )}

      <SurfaceCard className="overflow-hidden p-0">
        {loading ? (
          <div className="p-5">
            <DashboardSkeleton lines={6} />
          </div>
        ) : error ? (
          <div className="p-5">
            <DashboardErrorState message={error} onRetry={() => void loadBasePricing(true)} />
          </div>
        ) : paged.length === 0 ? (
          <div className="p-5">
            <DashboardEmptyState
              title="No matching items"
              description="Try a different search or category filter."
            />
          </div>
        ) : (
          <div className="divide-y divide-border text-xs">
            {paged.map((it) => {
              const variants = Array.isArray(it.variants) ? it.variants : [];
              const expanded = expandedItemId === it.id;
              return (
                <div key={it.id} className="px-4 py-3.5 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-[180px] flex-1">
                      <p className="text-sm font-semibold text-ink">{it.name}</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {formatCategoryLabel(it.category)} · {it.unit}
                        {variants.length > 0 ? ` · ${variants.length} variant(s)` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-border bg-subtle/60 px-3 py-1.5 text-sm font-bold tabular-nums text-ink">
                        {formatRate(it.rate)}
                      </span>
                      {variants.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedItemId(expanded ? null : it.id)}
                          className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink"
                        >
                          {expanded ? "Hide Variants" : "Variants"}
                        </button>
                      )}
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => openItemEdit(it)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand/50 hover:bg-brand-soft/45 hover:text-brand"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          Edit Base Price
                        </button>
                      )}
                    </div>
                  </div>

                  {expanded && variants.length > 0 && (
                    <div className="mt-3 space-y-2 rounded-xl border border-border bg-subtle/35 p-3">
                      {variants.map((v) => {
                        const computed =
                          v.overrideRate !== null && v.overrideRate !== undefined
                            ? v.overrideRate
                            : it.rate !== null
                              ? Math.round(it.rate * v.multiplier)
                              : null;
                        const hasCustomBase =
                          v.overrideRate !== null && v.overrideRate !== undefined;
                        return (
                          <div
                            key={v.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                          >
                            <div>
                              <span className="font-semibold text-ink">{v.label}</span>
                              <span className="ml-2 text-[11px] text-muted">
                                {v.multiplier}× multiplier ·{" "}
                                {hasCustomBase ? "Custom base rate" : "Derived from item"}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold tabular-nums text-ink">
                                {formatRate(computed)}
                              </span>
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={() => openVariantEdit(it, v)}
                                  className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-subtle"
                                >
                                  <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                                  Edit
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>

      {!loading && !error && hasMore && (
        <div
          ref={sentinelRef}
          aria-live="polite"
          className="flex items-center justify-center py-3 text-xs font-medium text-muted tabular-nums"
        >
          {loadingMore
            ? `Loading more items (${shownCount} of ${displayTotal})…`
            : `Showing ${shownCount} of ${displayTotal} items — scroll for more`}
        </div>
      )}

      {/* Modal: Edit Base Price / Variant Rate */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={() => setEditTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="base-price-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="min-w-0">
                <h2 id="base-price-modal-title" className="truncate text-base font-bold text-ink">
                  {editTarget.kind === "item"
                    ? editTarget.item.name
                    : `${editTarget.item.name} · ${editTarget.variant.label}`}
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  {editTarget.kind === "item"
                    ? "Global default base price"
                    : "Global variant base rate override"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditTarget(null)}
                className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={saveEdit} className="space-y-4 px-5 py-5 text-xs">
              <div>
                <label htmlFor="base-rate-input" className="mb-1.5 block font-semibold text-ink">
                  {editTarget.kind === "item" ? "Base Price (₹)" : "Variant Rate Override (₹)"}
                </label>
                <input
                  id="base-rate-input"
                  type="number"
                  min={0}
                  step={1}
                  autoFocus
                  value={rateInput}
                  onChange={(e) => {
                    setRateInput(e.target.value);
                    setModalError("");
                  }}
                  placeholder={
                    editTarget.kind === "item"
                      ? "Leave blank for unlisted"
                      : "Leave blank to multiply base rate"
                  }
                  className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm tabular-nums text-ink outline-none focus:border-brand"
                />
              </div>

              <div>
                <label htmlFor="base-rate-reason" className="mb-1.5 block font-semibold text-ink">
                  Audit Reason (optional)
                </label>
                <input
                  id="base-rate-reason"
                  type="text"
                  maxLength={500}
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="e.g. Revised ingredient cost"
                  className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                />
              </div>

              {modalError && (
                <p className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 font-medium text-[#991B1B]">
                  {modalError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                {editTarget.kind === "variant" &&
                editTarget.variant.overrideRate !== null &&
                editTarget.variant.overrideRate !== undefined ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setRateInput("")}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 font-semibold text-muted hover:bg-subtle hover:text-ink"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Use Multiplier
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setEditTarget(null)}
                    className="rounded-full border border-border bg-card px-4 py-2 font-semibold text-ink hover:bg-subtle"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {saving ? "Saving…" : "Save Price"}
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
