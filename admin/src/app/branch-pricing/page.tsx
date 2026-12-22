"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";

interface BranchCatalogueItem {
  id: string;
  name: string;
  category: string;
  globalRate: number | null;
  effectiveRate: number | null;
  overrideRate?: number | null;
  effectiveAvailable: boolean;
}

export default function BranchPricingPage() {
  const { branches, selectedBranchId, setStatusMsg } = useAdmin();
  const branchId = selectedBranchId || branches[0]?.id || "";
  const [items, setItems] = useState<BranchCatalogueItem[]>([]);
  const [search, setSearch] = useState("");
  const [draftRates, setDraftRates] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadCatalogue = useCallback(async () => {
    if (!branchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ items: BranchCatalogueItem[] }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue`
      );
      setItems(data.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load branch pricing.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void loadCatalogue();
  }, [loadCatalogue]);

  const saveOverride = async (item: BranchCatalogueItem, rateOverride?: number | null, available?: boolean) => {
    try {
      await apiFetch(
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
      setStatusMsg(`Updated branch override for ${item.name}.`);
      await loadCatalogue();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not save override.");
    }
  };

  const filtered = items.filter((it) => {
    const q = search.trim().toLowerCase();
    return !q || it.name.toLowerCase().includes(q) || it.category.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Branch Pricing Overrides</h1>
          <p className="text-sm text-muted">
            Override global prices or toggle availability strictly for the selected branch.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadCatalogue()}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      <SurfaceCard>
        <WidgetHeader
          title={`Branch Catalogue (${filtered.length})`}
          subtitle={branchId ? `Branch: ${branchId}` : "Select a branch"}
          action={
            <div className="flex items-center rounded-full border border-border bg-subtle px-3 py-1.5">
              <Search className="mr-1.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item…"
                className="w-40 bg-transparent text-xs text-ink outline-none"
              />
            </div>
          }
        />

        {loading ? (
          <DashboardSkeleton lines={6} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadCatalogue()} />
        ) : filtered.length === 0 ? (
          <DashboardEmptyState
            title="No matching items"
            description="Try a different search filter."
          />
        ) : (
          <div className="max-h-[540px] divide-y divide-border overflow-y-auto text-xs">
            {filtered.map((it) => (
              <div key={it.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-ink">{it.name}</p>
                  <p className="text-muted">
                    {it.category} · Global: {it.globalRate !== null ? `₹${it.globalRate}` : "—"} · Effective:{" "}
                    {it.effectiveRate !== null ? `₹${it.effectiveRate}` : "—"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    placeholder="Override ₹"
                    value={draftRates[it.id] ?? (it.overrideRate ?? "")}
                    onChange={(e) =>
                      setDraftRates((prev) => ({ ...prev, [it.id]: e.target.value }))
                    }
                    className="w-24 rounded-lg border border-border bg-page px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const raw = draftRates[it.id];
                      const parsed = raw === "" || raw === undefined ? null : Number(raw);
                      void saveOverride(it, parsed);
                    }}
                    className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveOverride(it, undefined, !it.effectiveAvailable)}
                    className="rounded-lg border border-border px-3 py-1.5 font-semibold text-ink"
                  >
                    {it.effectiveAvailable ? "Available" : "Hidden"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
