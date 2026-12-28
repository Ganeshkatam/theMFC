"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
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
  globalRate: number | null;
  globalAvailable: boolean;
  effectiveRate: number | null;
  effectiveAvailable: boolean;
  effectiveStockQty?: number | null;
  branchAvailableOverride?: boolean | null;
  stockQty?: number | null;
}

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
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!branchId) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ items: BranchCatItem[] }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/catalogue`
      );
      setItems(res.items || []);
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
            ? {
                ...it,
                ...(res.item || {}),
                effectiveAvailable: res.item?.effectiveAvailable ?? next,
              }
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) => !q || i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
    );
  }, [items, search]);

  const branchName = branches.find((b) => b.id === branchId)?.shortName || branchId;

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
            Control which dishes are sold at your assigned branch without altering the global catalog.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      <div className="flex h-10 w-full max-w-sm items-center rounded-xl border border-border bg-white px-3">
        <Search className="mr-2 h-4 w-4 text-muted" aria-hidden="true" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search dishes…"
          aria-label="Search branch dishes"
          className="w-full bg-transparent text-xs outline-none"
        />
      </div>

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
              description="Try clearing the search query."
            />
          </div>
        ) : (
          <>
            {/* Mobile cards — availability toggle stays immediately accessible */}
            <ul className="divide-y divide-border md:hidden">
              {filtered.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                    <p className="mt-0.5 text-[11px] capitalize text-muted">
                      {item.category} ·{" "}
                      <span className="font-bold tabular-nums text-ink">
                        {item.effectiveRate !== null ? formatInr(item.effectiveRate) : "Unlisted"}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Stock:{" "}
                      <span className="font-semibold text-ink">
                        {item.effectiveStockQty !== null && item.effectiveStockQty !== undefined
                          ? item.effectiveStockQty
                          : "Unlimited"}
                      </span>
                    </p>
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
                </li>
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-border bg-page text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                  <tr>
                    <th className="px-4 py-3">Dish</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Effective Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3 text-right">Available</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-page/60">
                      <td className="px-4 py-3 font-semibold text-ink">{item.name}</td>
                      <td className="px-4 py-3 capitalize text-muted">{item.category}</td>
                      <td className="px-4 py-3 font-bold tabular-nums text-ink">
                        {item.effectiveRate !== null ? formatInr(item.effectiveRate) : "Unlisted"}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-muted">
                        {item.effectiveStockQty !== null && item.effectiveStockQty !== undefined
                          ? item.effectiveStockQty
                          : "Unlimited"}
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
