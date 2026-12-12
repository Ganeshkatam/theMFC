"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Save } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch, MenuCategory, MenuItem } from "@/lib/api";

export function CatalogView() {
  const { searchQuery, setStatusMsg } = useAdmin();
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("sweets");
  const [newFloor, setNewFloor] = useState<"ground" | "first">("ground");
  const [newDiet, setNewDiet] = useState<"veg" | "non-veg">("veg");
  const [newRate, setNewRate] = useState("");
  const [newUnit, setNewUnit] = useState("per kg");
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ menu: MenuItem[]; categories: MenuCategory[] }>("/menu");
      setMenu(data.menu || []);
      setCategories(data.categories || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  const updateItem = async (
    id: string,
    patch: { available?: boolean; rate?: number | null; unit?: string }
  ) => {
    try {
      const data = await apiFetch<{ item: MenuItem }>("/menu", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      setMenu((prev) => prev.map((m) => (m.id === id ? data.item : m)));
      setStatusMsg("Product updated.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update product.");
    }
  };

  const addNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const parsedRate = newRate.trim() === "" ? null : Number(newRate);
    try {
      const data = await apiFetch<{ item: MenuItem }>("/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          category: newCategory,
          floor: newFloor,
          dietary: newDiet,
          rate: Number.isFinite(parsedRate) ? parsedRate : null,
          unit: newUnit.trim() || "in-store",
        }),
      });
      setMenu((prev) => [...prev, data.item]);
      setNewName("");
      setNewRate("");
      setStatusMsg(`Added ${data.item.name}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not add product.");
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return menu;
    return menu.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }, [menu, searchQuery]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight text-ink">Products</h1>
        <p className="text-sm text-muted">
          Add menu items, update rates, and toggle sold-out availability.
        </p>
      </div>

      <SurfaceCard>
        <WidgetHeader title="Add Menu Item" subtitle="Create a new item in the catalog" />
        <form onSubmit={addNewItem} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            required
            placeholder="Item name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink outline-none focus:border-brand lg:col-span-2"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink outline-none"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            value={newDiet}
            onChange={(e) => setNewDiet(e.target.value as "veg" | "non-veg")}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink outline-none"
          >
            <option value="veg">Veg</option>
            <option value="non-veg">Non-Veg</option>
          </select>
          <input
            type="number"
            min="0"
            placeholder="Rate (₹, optional)"
            value={newRate}
            onChange={(e) => setNewRate(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink outline-none focus:border-brand"
          />
          <div className="flex gap-2">
            <select
              value={newFloor}
              onChange={(e) => setNewFloor(e.target.value as "ground" | "first")}
              className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink outline-none"
            >
              <option value="ground">Ground</option>
              <option value="first">First</option>
            </select>
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add
            </button>
          </div>
        </form>
      </SurfaceCard>

      <SurfaceCard>
        <WidgetHeader
          title="Catalog Items"
          subtitle={`${filtered.length} product(s)`}
        />

        {loading ? (
          <DashboardSkeleton lines={6} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadMenu()} />
        ) : filtered.length === 0 ? (
          <DashboardEmptyState
            title="No products match"
            description="Try clearing your search filter or add a new item above."
          />
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((item) => {
              const draft =
                rateDrafts[item.id] ?? (item.rate !== null ? String(item.rate) : "");
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{item.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          item.dietary === "veg"
                            ? "bg-[#EAF6EE] text-success"
                            : "bg-[#FCECED] text-error"
                        }`}
                      >
                        {item.dietary}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      {item.category} · {item.floor} floor · {item.unit}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      aria-label={`Rate for ${item.name}`}
                      value={draft}
                      onChange={(e) =>
                        setRateDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Unlisted"
                      className="w-24 rounded-xl border border-border bg-subtle px-2.5 py-1.5 text-xs tabular-nums text-ink outline-none focus:border-brand"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = draft.trim() === "" ? null : Number(draft);
                        void updateItem(item.id, {
                          rate: val !== null && Number.isFinite(val) ? val : null,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void updateItem(item.id, { available: !item.available })
                      }
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        item.available
                          ? "bg-[#EAF6EE] text-success hover:opacity-90"
                          : "bg-[#FCECED] text-error hover:opacity-90"
                      }`}
                    >
                      {item.available ? "Available" : "Sold Out"}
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
