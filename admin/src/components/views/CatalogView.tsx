"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MapPin, Pencil, Plus, Save, Search, Upload, X } from "lucide-react";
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

interface CatalogBranch {
  id: string;
  name: string;
  shortName: string;
  badge?: string;
  active: boolean;
}

const PAGE_SIZE = 15;

export function CatalogView() {
  const { selectedBranchId, searchQuery, setStatusMsg } = useAdmin();
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [catalogBranches, setCatalogBranches] = useState<CatalogBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters & pagination
  const [localSearch, setLocalSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dietFilter, setDietFilter] = useState<"all" | "veg" | "non-veg">("all");
  const [floorFilter, setFloorFilter] = useState<"all" | "ground" | "first">("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<"all" | "available" | "sold_out">("all");
  const [page, setPage] = useState(1);

  // Add modal state
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("biryani");
  const [newFloor, setNewFloor] = useState<"ground" | "first">("first");
  const [newDiet, setNewDiet] = useState<"veg" | "non-veg">("veg");
  const [newRate, setNewRate] = useState("");
  const [newUnit, setNewUnit] = useState("per plate");
  const [newDescription, setNewDescription] = useState("");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [newBranchIds, setNewBranchIds] = useState<string[]>([]);

  // Edit drawer state (no direct inline edit fields in list)
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editRate, setEditRate] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editAvailable, setEditAvailable] = useState(true);
  const [editImageUrl, setEditImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  const uploadProductImage = async (
    file: File,
    onUrl: (url: string) => void
  ) => {
    setUploadingImage(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.readAsDataURL(file);
      });
      const data = await apiFetch<{ url: string }>("/admin/upload-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          base64,
        }),
      });
      onUrl(data.url);
      setStatusMsg("Image uploaded to Supabase.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingImage(false);
    }
  };

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{
        branches?: CatalogBranch[];
        items: MenuItem[];
        categories: MenuCategory[];
      }>("/admin/catalog");
      const branchList = data.branches || [];
      setCatalogBranches(branchList);
      setNewBranchIds((prev) =>
        prev.length > 0 ? prev : branchList.map((b) => b.id)
      );
      setMenu(data.items || []);
      setCategories(data.categories || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products.");
    } finally {
      setLoading(false);
    }
  }, []);

  const activeBranchFilter = selectedBranchId || "all";

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    if (!addOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAddOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addOpen]);

  const openEdit = (item: MenuItem) => {
    setEditingItem(item);
    setEditRate(item.rate !== null ? String(item.rate) : "");
    setEditUnit(item.unit || "in-store");
    setEditDescription(item.description || "");
    setEditAvailable(item.available);
    setEditImageUrl(item.imageUrl || "");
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
          description: editDescription.trim(),
          available: editAvailable,
          imageUrl: editImageUrl.trim(),
        }),
      });
      setMenu((prev) =>
        prev.map((m) =>
          m.id === editingItem.id
            ? {
                ...m,
                ...data.item,
                branches: data.item.branches ?? m.branches,
              }
            : m
        )
      );
      setEditingItem(null);
      setStatusMsg(`Updated ${data.item.name}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update product.");
    }
  };

  const addNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setStatusMsg("Product name is required.");
      return;
    }
    if (catalogBranches.length > 0 && newBranchIds.length === 0) {
      setStatusMsg("Select at least one branch for this product.");
      return;
    }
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
          description: newDescription.trim(),
          imageUrl: newImageUrl.trim(),
          ...(catalogBranches.length > 0 ? { branchIds: newBranchIds } : {}),
        }),
      });
      setMenu((prev) => (prev.some((m) => m.id === data.item.id) ? prev : [...prev, data.item]));
      setNewName("");
      setNewRate("");
      setNewDescription("");
      setNewImageUrl("");
      setNewBranchIds(catalogBranches.map((b) => b.id));
      setAddOpen(false);
      setStatusMsg(`Added ${data.item.name}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not add product.");
    }
  };

  const filtered = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return menu.filter((m) => {
      if (activeBranchFilter !== "all" && Array.isArray(m.branches)) {
        const bInfo = m.branches.find((b) => b.branchId === activeBranchFilter);
        if (!bInfo || !bInfo.visible) return false;
      }
      if (categoryFilter !== "all" && m.category !== categoryFilter) return false;
      if (dietFilter !== "all" && m.dietary !== dietFilter) return false;
      if (floorFilter !== "all" && m.floor !== floorFilter) return false;
      if (availabilityFilter === "available") {
        if (activeBranchFilter !== "all" && Array.isArray(m.branches)) {
          const bInfo = m.branches.find((b) => b.branchId === activeBranchFilter);
          if (!bInfo?.available) return false;
        } else if (!m.available) return false;
      }
      if (availabilityFilter === "sold_out") {
        if (activeBranchFilter !== "all" && Array.isArray(m.branches)) {
          const bInfo = m.branches.find((b) => b.branchId === activeBranchFilter);
          if (bInfo?.available) return false;
        } else if (m.available) return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [menu, activeBranchFilter, localSearch, searchQuery, categoryFilter, dietFilter, floorFilter, availabilityFilter]);

  const hasActiveFilters =
    Boolean(localSearch.trim()) ||
    categoryFilter !== "all" ||
    dietFilter !== "all" ||
    floorFilter !== "all" ||
    availabilityFilter !== "all";

  const clearFilters = () => {
    setLocalSearch("");
    setCategoryFilter("all");
    setDietFilter("all");
    setFloorFilter("all");
    setAvailabilityFilter("all");
  };

  useEffect(() => {
    setPage(1);
  }, [activeBranchFilter, localSearch, searchQuery, categoryFilter, dietFilter, floorFilter, availabilityFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pagedMenu = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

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
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-full border border-border bg-subtle px-3 py-1.5">
                <Search className="mr-1.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Search products…"
                  aria-label="Search products"
                  className="w-36 bg-transparent text-xs text-ink outline-none"
                />
              </div>
              <CustomSelect
                ariaLabel="Filter by category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: "all", label: "All categories" },
                  ...categories.map((c) => ({ value: c.id, label: c.label })),
                ]}
              />
              <CustomSelect
                ariaLabel="Filter by dietary"
                value={dietFilter}
                onChange={(val) => setDietFilter(val as "all" | "veg" | "non-veg")}
                options={[
                  { value: "all", label: "All dietary" },
                  { value: "veg", label: "Veg" },
                  { value: "non-veg", label: "Non-Veg" },
                ]}
              />
              <CustomSelect
                ariaLabel="Filter by floor"
                value={floorFilter}
                onChange={(val) => setFloorFilter(val as "all" | "ground" | "first")}
                options={[
                  { value: "all", label: "All floors" },
                  { value: "ground", label: "Ground" },
                  { value: "first", label: "First" },
                ]}
              />
              <CustomSelect
                ariaLabel="Filter by availability"
                value={availabilityFilter}
                onChange={(val) =>
                  setAvailabilityFilter(val as "all" | "available" | "sold_out")
                }
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "available", label: "Available" },
                  { value: "sold_out", label: "Sold Out" },
                ]}
              />
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft"
                >
                  Clear filters
                </button>
              )}
            </div>
          }
        />

        {loading ? (
          <DashboardSkeleton lines={6} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadMenu()} />
        ) : pagedMenu.length === 0 ? (
          <DashboardEmptyState
            title={menu.length === 0 ? "No products in catalog" : "No matching products"}
            description={
              menu.length === 0
                ? "Add your first menu item to start managing rates and availability."
                : "Try adjusting your search or filter options."
            }
            action={
              menu.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Product
                </button>
              ) : hasActiveFilters ? (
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
        ) : (
          <>
            <div className="divide-y divide-border">
              {pagedMenu.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{item.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${item.dietary === "veg"
                            ? "bg-[#EAF6EE] text-success"
                            : "bg-[#FCECED] text-error"
                          }`}
                      >
                        {item.dietary}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      {item.category} · {item.unit}
                    </p>
                    {Array.isArray(item.branches) && item.branches.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {item.branches.map((b) => {
                          const isOverride = b.priceSource === "branch-item-override";
                          const pillClass = !b.visible
                            ? "border-border bg-subtle text-muted line-through"
                            : b.available
                              ? isOverride
                                ? "border-brand/40 bg-brand-soft text-brand"
                                : "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663b]"
                              : "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]";
                          return (
                            <span
                              key={b.branchId}
                              title={`${b.branchName}: ${!b.visible ? "Hidden" : b.available ? "Available" : "Sold Out"}${isOverride ? " (custom branch price)" : ""}`}
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${pillClass}`}
                            >
                              <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>{b.branchName}</span>
                              {b.visible && (
                                <span className="tabular-nums">
                                  · {b.rate !== null ? `₹${b.rate}` : "Unlisted"}
                                  {isOverride ? "*" : ""}
                                </span>
                              )}
                              {!b.visible && <span>· Hidden</span>}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {item.description && (
                      <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-muted/80">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-semibold tabular-nums text-ink">
                      {item.rate !== null ? `₹${item.rate}` : "Unlisted"}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.available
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

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-full border border-border bg-card px-3 py-1 font-semibold text-ink disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-full border border-border bg-card px-3 py-1 font-semibold text-ink disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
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
                    {editingItem.category}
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
                    Description
                  </label>
                  <textarea
                    rows={3}
                    maxLength={600}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Short appetizing description shown on the product modal"
                    className="w-full resize-none rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-border bg-subtle/40 px-3.5 py-2.5">
                  <div>
                    <span className="block text-xs font-semibold text-ink">
                      Availability
                    </span>
                    <span className="block text-[11px] text-muted">
                      {editAvailable ? "Available for ordering" : "Marked sold out globally"}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editAvailable}
                    aria-label={`Toggle global availability for ${editingItem.name}`}
                    onClick={() => setEditAvailable((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                      editAvailable ? "bg-[#16A34A]" : "bg-[#D4D4D8]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                        editAvailable ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {Array.isArray(editingItem.branches) && editingItem.branches.length > 0 && (
                  <div className="rounded-xl border border-border bg-subtle/60 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-ink">Branch Identity</span>
                      <Link
                        href="/branch-pricing"
                        className="text-[11px] font-semibold text-brand hover:underline"
                      >
                        Edit overrides →
                      </Link>
                    </div>
                    <div className="mt-2 space-y-1.5 text-xs">
                      {editingItem.branches.map((b) => (
                        <div key={b.branchId} className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 font-medium text-ink">
                            <MapPin className="h-3 w-3 text-brand" aria-hidden="true" />
                            {b.branchName}
                          </span>
                          <span className="tabular-nums text-muted">
                            {!b.visible
                              ? "Hidden"
                              : `${b.rate !== null ? `₹${b.rate}` : "Unlisted"} · ${b.available ? "Available" : "Sold Out"}${b.priceSource === "branch-item-override" ? " (Override)" : ""}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Image URL
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editImageUrl}
                      onChange={(e) => setEditImageUrl(e.target.value)}
                      placeholder="Leave blank for default category image"
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                    />
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 py-2 text-xs font-semibold text-ink hover:bg-brand-soft hover:text-brand">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {uploadingImage ? "…" : "Upload"}
                      <input
                        type="file"
                        accept="image/webp,image/png,image/jpeg"
                        disabled={uploadingImage}
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadProductImage(f, setEditImageUrl);
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>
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

      {/* Modal: Add Product */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={() => setAddOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-product-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 id="add-product-modal-title" className="text-lg font-bold text-ink">
                  Add Menu Item
                </h2>
                <p className="text-xs text-muted">Create a new item in the restaurant catalog.</p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close modal"
                className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-5">
              <form id="add-product-form" onSubmit={addNewItem} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Item Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Chicken Dum Biryani"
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
                      placeholder="per plate"
                      value={newUnit}
                      onChange={(e) => setNewUnit(e.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                    />
                  </div>
                </div>

                {catalogBranches.length > 0 && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Available Branches *
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {catalogBranches.map((b) => {
                        const checked = newBranchIds.includes(b.id);
                        return (
                          <label
                            key={b.id}
                            className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                              checked
                                ? "border-brand bg-brand-soft text-brand"
                                : "border-border bg-card text-muted hover:text-ink"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setNewBranchIds((prev) =>
                                  prev.includes(b.id)
                                    ? prev.filter((id) => id !== b.id)
                                    : [...prev, b.id]
                                )
                              }
                              className="h-3.5 w-3.5 accent-brand"
                            />
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            <span>{b.shortName || b.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    maxLength={600}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Short appetizing description shown on the product modal"
                    className="w-full resize-none rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Image URL
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder="Leave blank for default category image"
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                    />
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 py-2 text-xs font-semibold text-ink hover:bg-brand-soft hover:text-brand">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {uploadingImage ? "…" : "Upload"}
                      <input
                        type="file"
                        accept="image/webp,image/png,image/jpeg"
                        disabled={uploadingImage}
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadProductImage(f, setNewImageUrl);
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
              </form>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border bg-card px-6 py-4">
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
