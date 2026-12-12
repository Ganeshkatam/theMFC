"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Save, X } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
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

  // Add drawer state
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("sweets");
  const [newFloor, setNewFloor] = useState<"ground" | "first">("ground");
  const [newDiet, setNewDiet] = useState<"veg" | "non-veg">("veg");
  const [newRate, setNewRate] = useState("");
  const [newUnit, setNewUnit] = useState("per kg");

  // Edit drawer state (no direct inline edit fields in list)
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editRate, setEditRate] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [editAvailable, setEditAvailable] = useState(true);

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

  const openEdit = (item: MenuItem) => {
    setEditingItem(item);
    setEditRate(item.rate !== null ? String(item.rate) : "");
    setEditUnit(item.unit || "in-store");
    setEditAvailable(item.available);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const val = editRate.trim() === "" ? null : Number(editRate);
    try {
      const data = await apiFetch<{ item: MenuItem }>("/menu", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingItem.id,
          rate: val !== null && Number.isFinite(val) ? val : null,
          unit: editUnit.trim() || "in-store",
          available: editAvailable,
        }),
      });
      setMenu((prev) => prev.map((m) => (m.id === editingItem.id ? data.item : m)));
      setEditingItem(null);
      setStatusMsg(`Updated ${data.item.name}.`);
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
      setAddOpen(false);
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Products</h1>
          <p className="text-sm text-muted">
            Browse menu items and select Edit to update rates or availability.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Product
        </button>
      </div>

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
            description="Try clearing your search filter or add a new item."
          />
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((item) => (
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

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-semibold tabular-nums text-ink">
                    {item.rate !== null ? `₹${item.rate}` : "Unlisted"}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      item.available
                        ? "bg-[#EAF6EE] text-success"
                        : "bg-[#FCECED] text-error"
                    }`}
                  >
                    {item.available ? "Available" : "Sold Out"}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-subtle"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Side Drawer: Edit Product */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[1px]"
          onClick={() => setEditingItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Edit ${editingItem.name}`}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col justify-between border-l border-border bg-card p-6 shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-lg font-bold text-ink">{editingItem.name}</h2>
                  <p className="text-xs text-muted">
                    {editingItem.category} · {editingItem.floor} floor
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  aria-label="Close drawer"
                  className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form id="edit-product-form" onSubmit={saveEdit} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Rate (₹, leave blank for unlisted)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editRate}
                    onChange={(e) => setEditRate(e.target.value)}
                    placeholder="In-store rate"
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm tabular-nums text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Unit
                  </label>
                  <input
                    type="text"
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    placeholder="per kg / per plate"
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Availability
                  </label>
                  <CustomSelect
                    variant="field"
                    ariaLabel="Availability"
                    value={editAvailable ? "available" : "sold_out"}
                    onChange={(val) => setEditAvailable(val === "available")}
                    options={[
                      { value: "available", label: "Available" },
                      { value: "sold_out", label: "Sold Out" },
                    ]}
                  />
                </div>
              </form>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="edit-product-form"
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side Drawer: Add Product */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[1px]"
          onClick={() => setAddOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add Menu Item"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col justify-between border-l border-border bg-card p-6 shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-lg font-bold text-ink">Add Menu Item</h2>
                  <p className="text-xs text-muted">Create a new item in the catalog.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  aria-label="Close drawer"
                  className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form id="add-product-form" onSubmit={addNewItem} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Item Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Item name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Category
                  </label>
                  <CustomSelect
                    variant="field"
                    ariaLabel="Category"
                    value={newCategory}
                    onChange={setNewCategory}
                    options={categories.map((c) => ({ value: c.id, label: c.label }))}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Dietary
                    </label>
                    <CustomSelect
                      variant="field"
                      ariaLabel="Dietary"
                      value={newDiet}
                      onChange={(val) => setNewDiet(val as "veg" | "non-veg")}
                      options={[
                        { value: "veg", label: "Veg" },
                        { value: "non-veg", label: "Non-Veg" },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Floor
                    </label>
                    <CustomSelect
                      variant="field"
                      ariaLabel="Floor"
                      value={newFloor}
                      onChange={(val) => setNewFloor(val as "ground" | "first")}
                      options={[
                        { value: "ground", label: "Ground" },
                        { value: "first", label: "First" },
                      ]}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Rate (₹, optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="Unlisted"
                      value={newRate}
                      onChange={(e) => setNewRate(e.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Unit
                    </label>
                    <input
                      type="text"
                      placeholder="per kg"
                      value={newUnit}
                      onChange={(e) => setNewUnit(e.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                    />
                  </div>
                </div>
              </form>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="add-product-form"
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Product
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
