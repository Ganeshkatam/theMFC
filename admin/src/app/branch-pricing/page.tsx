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

export default function BranchPricingPage() {
  const { branches, selectedBranchId, setStatusMsg } = useAdmin();
  const branchId = selectedBranchId || branches[0]?.id || "";
  const activeBranchObj = branches.find((b) => b.id === branchId) ?? null;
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

  const saveOverride = async (
    item: BranchCatalogueItem,
    rateOverride?: number | null,
    available?: boolean | null
  ) => {
    if (rateOverride !== undefined && rateOverride !== null) {
      if (!Number.isInteger(rateOverride) || rateOverride < 0) {
        setStatusMsg("Override price must be a non-negative whole number.");
        return;
      }
    }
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
      if (rateOverride !== undefined) {
        setDraftRates((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      }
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
          subtitle={
            activeBranchObj
              ? `Branch: ${activeBranchObj.shortName || activeBranchObj.name}`
              : branchId
                ? `Branch: ${branchId}`
                : "Select a branch"
          }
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
            {filtered.map((it) => {
              const savedOverrideRate = it.branchOverride?.overrideRate ?? null;
              const draftVal = draftRates[it.id];
              const inputValue =
                draftVal !== undefined
                  ? draftVal
                  : savedOverrideRate !== null
                    ? String(savedOverrideRate)
                    : "";
              const branchExplicitlyDisabled = it.branchOverride?.available === false;
              const toggleTarget = branchExplicitlyDisabled ? true : false;
              return (
                <div key={it.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-ink">
                      {it.name}
                      <span className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        it.priceSource === "branch-item-override"
                          ? "bg-brand-soft text-brand"
                          : "bg-subtle text-muted"
                      }`}>
                        {it.priceSource === "branch-item-override" ? "Branch override" : "Global rate"}
                      </span>
                    </p>
                    <p className="text-muted">
                      {it.category} · Global: {it.globalRate !== null ? `₹${it.globalRate}` : "—"} · Effective:{" "}
                      {it.rate !== null ? `₹${it.rate}` : "—"}
                      {it.priceSource === "branch-item-override" ? " (Branch override)" : ""}
                      {!it.globalAvailable ? " · Sold out globally" : !it.visible ? " · Hidden in branch" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      placeholder="Override ₹"
                      aria-label={`Branch override price for ${it.name}`}
                      value={inputValue}
                      onChange={(e) =>
                        setDraftRates((prev) => ({ ...prev, [it.id]: e.target.value }))
                      }
                      className="w-24 rounded-lg border border-border bg-page px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const raw = (draftVal ?? (savedOverrideRate !== null ? String(savedOverrideRate) : "")).trim();
                        const parsed = raw === "" ? null : Number(raw);
                        void saveOverride(it, parsed);
                      }}
                      className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      disabled={!it.globalAvailable || !it.visible}
                      onClick={() => void saveOverride(it, undefined, toggleTarget)}
                      className={`rounded-lg border px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                        it.available
                          ? "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663b]"
                          : "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]"
                      }`}
                    >
                      {!it.globalAvailable
                        ? "Global Sold Out"
                        : !it.visible
                          ? "Hidden"
                          : it.available
                            ? "Available"
                            : "Unavailable"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
