"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Box,
  Check,
  CheckCircle2,
  History,
  LayoutGrid,
  List,
  MapPin,
  MoreVertical,
  Pencil,
  Plus,
  Save,
  Search,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { BranchInventoryHistoryModal } from "@/features/catalog/BranchInventoryHistoryModal";
import { BranchInventorySection } from "@/features/catalog/BranchInventorySection";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { MediaUpload } from "@/components/ui/MediaUpload";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
} from "@/components/ui/SurfaceCard";
import {
  apiFetch,
  type AdminItemBranchIdentity,
  MenuCategory,
  MenuItem,
} from "@/lib/api";
import { useScrollLoadMore } from "@/lib/useProgressiveItems";

const CATALOG_PAGE_LIMIT = 80;

interface CatalogSummary {
  total: number;
  sold: number;
  notSold: number;
  available: number;
  unavailable: number;
  lowStock: number;
}

interface CatalogBranch {
  id: string;
  name: string;
  shortName: string;
  badge?: string;
  active: boolean;
}

function ProductCardImage({ src, alt }: { src?: string; alt: string }) {
  const [broken, setBroken] = useState(false);
  const [lastSrc, setLastSrc] = useState(src);
  if (src !== lastSrc) {
    setLastSrc(src);
    if (broken) setBroken(false);
  }
  const cleanSrc = src?.trim() || "";
  if (!cleanSrc || broken) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F4EBE1] text-[#C8AE95]">
        <UtensilsCrossed className="h-8 w-8" aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={cleanSrc}
      alt={alt}
      loading="lazy"
      onError={() => setBroken(true)}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
}

export function CatalogView() {
  const { selectedBranchId, searchQuery, setStatusMsg } = useAdmin();
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [catalogBranches, setCatalogBranches] = useState<CatalogBranch[]>([]);
  const [serverSummary, setServerSummary] = useState<CatalogSummary | null>(null);
  const [serverTotal, setServerTotal] = useState(0);
  const [hasMoreMenu, setHasMoreMenu] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters, view mode & pagination
  const [localBranchFilter, setLocalBranchFilter] = useState<string>("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [localSearch, setLocalSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dietFilter, setDietFilter] = useState<"all" | "veg" | "non-veg">("all");
  const [floorFilter, setFloorFilter] = useState<"all" | "ground" | "first">("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "all" | "available" | "sold_out" | "not_sold" | "low_stock"
  >("all");
  const [bulkSelectedIds, setBulkSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkSaving, setBulkSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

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

  // Edit modal state
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editRate, setEditRate] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [togglingIds, setTogglingIds] = useState<Set<string>>(() => new Set());
  const [editImageUrl, setEditImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const hasLoadedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const activeBranchFilter = localBranchFilter || selectedBranchId || "all";
  const [debouncedQuery, setDebouncedQuery] = useState("");
  useEffect(() => {
    const raw = (localSearch || searchQuery).trim();
    const t = window.setTimeout(() => setDebouncedQuery(raw), raw ? 140 : 0);
    return () => window.clearTimeout(t);
  }, [localSearch, searchQuery]);

  const buildCatalogUrl = useCallback(
    (offset: number) => {
      const params = new URLSearchParams();
      params.set("limit", String(CATALOG_PAGE_LIMIT));
      params.set("offset", String(offset));
      if (activeBranchFilter !== "all") params.set("branchId", activeBranchFilter);
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      if (dietFilter !== "all") params.set("diet", dietFilter);
      if (floorFilter !== "all") params.set("floor", floorFilter);
      if (availabilityFilter !== "all") params.set("availability", availabilityFilter);
      return `/admin/catalog?${params.toString()}`;
    },
    [
      activeBranchFilter,
      debouncedQuery,
      categoryFilter,
      dietFilter,
      floorFilter,
      availabilityFilter,
    ]
  );

  const loadMenu = useCallback(
    async ({ append = false, offset = 0 }: { append?: boolean; offset?: number } = {}) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (append) {
        setLoadingMore(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
        setError("");
      } else {
        setLoading(true);
        setError("");
      }
      try {
        const data = await apiFetch<{
          branches?: CatalogBranch[];
          items: MenuItem[];
          categories: MenuCategory[];
          pagination?: { total: number; offset: number; limit: number; hasMore: boolean; nextOffset: number };
          summary?: CatalogSummary;
        }>(buildCatalogUrl(offset), { signal: controller.signal });
        if (controller.signal.aborted) return;

        const branchList = data.branches || [];
        setCatalogBranches(branchList);
        setNewBranchIds((prev) =>
          prev.length > 0 ? prev : branchList.map((b) => b.id)
        );
        setCategories(data.categories || []);
        const incoming = data.items || [];
        if (append) {
          setMenu((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            return [...prev, ...incoming.filter((m) => !seen.has(m.id))];
          });
        } else {
          setMenu(incoming);
        }
        if (data.summary) setServerSummary(data.summary);
        if (data.pagination) {
          setServerTotal(data.pagination.total);
          setHasMoreMenu(data.pagination.hasMore);
          setNextOffset(data.pagination.nextOffset);
        } else {
          setServerTotal(incoming.length);
          setHasMoreMenu(false);
          setNextOffset(incoming.length);
        }
        setError("");
        hasLoadedRef.current = true;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!append) {
          setError(err instanceof Error ? err.message : "Failed to load products.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [buildCatalogUrl]
  );

  const loadMoreMenu = useCallback(() => {
    if (!hasMoreMenu || loadingMore || loading) return;
    void loadMenu({ append: true, offset: nextOffset });
  }, [hasMoreMenu, loadingMore, loading, loadMenu, nextOffset]);

  const menuSentinelRef = useScrollLoadMore({
    hasMore: hasMoreMenu,
    loading: loading || loadingMore,
    onLoadMore: loadMoreMenu,
  });

  const activeBranchObj = useMemo(
    () =>
      activeBranchFilter !== "all"
        ? catalogBranches.find((b) => b.id === activeBranchFilter) ?? null
        : null,
    [activeBranchFilter, catalogBranches]
  );

  useEffect(() => {
    setBulkSelectedIds(new Set());
  }, [activeBranchFilter]);

  useEffect(() => {
    void loadMenu({ append: false, offset: 0 });
    return () => {
      abortRef.current?.abort();
    };
  }, [loadMenu]);

  useEffect(() => {
    if (!editingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditingItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingItem]);

  useEffect(() => {
    if (!addOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAddOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addOpen]);

  useEffect(() => {
    if (!openMenuId) return;
    const onClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenuId]);

  const categoryLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.label);
    return map;
  }, [categories]);

  const openEdit = (item: MenuItem) => {
    setOpenMenuId(null);
    setEditingItem(item);
    setEditRate(item.rate !== null ? String(item.rate) : "");
    setEditUnit(item.unit || "in-store");
    setEditDescription(item.description || "");
    setEditImageUrl(item.imageUrl || "");
  };

  const toggleGlobalAvailability = async (item: MenuItem) => {
    if (togglingIds.has(item.id)) return;
    setOpenMenuId(null);
    setTogglingIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
    try {
      const data = await apiFetch<{ item: MenuItem }>("/menu", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          available: !item.available,
        }),
      });
      setMenu((prev) =>
        prev.map((m) =>
          m.id === item.id
            ? { ...m, ...data.item, branches: data.item.branches ?? m.branches }
            : m
        )
      );
      setStatusMsg(
        `${data.item.name} marked ${data.item.available ? "available" : "unavailable"}.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update availability.");
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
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

  const getBranchInfo = useCallback(
    (m: MenuItem): AdminItemBranchIdentity | null => {
      if (activeBranchFilter === "all" || !Array.isArray(m.branches)) return null;
      return m.branches.find((b) => b.branchId === activeBranchFilter) ?? null;
    },
    [activeBranchFilter]
  );

  const isItemLowStock = useCallback((b: AdminItemBranchIdentity | null) => {
    if (!b || !b.visible) return false;
    return (
      b.stockQty !== null &&
      b.stockQty !== undefined &&
      b.stockQty > 0 &&
      b.stockQty <= (b.lowStockThreshold ?? 5)
    );
  }, []);

  const handleBranchUpdated = useCallback(
    (itemId: string, branchId: string, patch: Partial<AdminItemBranchIdentity>) => {
      setMenu((prev) =>
        prev.map((m) => {
          if (m.id !== itemId || !Array.isArray(m.branches)) return m;
          return {
            ...m,
            branches: m.branches.map((b) =>
              b.branchId === branchId ? { ...b, ...patch } : b
            ),
          };
        })
      );
      setEditingItem((prev) => {
        if (!prev || prev.id !== itemId || !Array.isArray(prev.branches)) return prev;
        return {
          ...prev,
          branches: prev.branches.map((b) =>
            b.branchId === branchId ? { ...b, ...patch } : b
          ),
        };
      });
    },
    []
  );

  const toggleScopedAvailability = async (item: MenuItem) => {
    if (togglingIds.has(item.id)) return;
    if (activeBranchFilter === "all") {
      await toggleGlobalAvailability(item);
      return;
    }
    const bInfo = getBranchInfo(item);
    if (!bInfo) return;
    setOpenMenuId(null);
    setTogglingIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
    try {
      const nextVisible = bInfo.visible ? true : true;
      const nextAvailable = bInfo.visible
        ? !(bInfo.branchAvailableOverride ?? true)
        : true;
      const res = await apiFetch<{
        override: {
          visible: boolean;
          available: boolean | null;
          stockQty: number | null;
          lowStockThreshold: number;
        };
        item?: { available?: boolean };
      }>(
        `/admin/v1/branches/${encodeURIComponent(activeBranchFilter)}/catalogue/items/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            bInfo.visible
              ? { available: nextAvailable }
              : { visible: nextVisible, available: true }
          ),
        }
      );
      const effAvail =
        res.item?.available !== undefined
          ? Boolean(res.item.available)
          : item.available &&
            res.override.visible &&
            res.override.available !== false &&
            (res.override.stockQty === null || res.override.stockQty > 0);
      handleBranchUpdated(item.id, activeBranchFilter, {
        visible: res.override.visible,
        branchAvailableOverride: res.override.available,
        stockQty: res.override.stockQty,
        lowStockThreshold: res.override.lowStockThreshold,
        available: effAvail,
      });
      setStatusMsg(
        !bInfo.visible
          ? `${item.name} added to ${bInfo.branchName}.`
          : `${item.name} marked ${res.override.available === false ? "sold out" : "available"} at ${bInfo.branchName}.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update branch availability.");
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const applyBulkInventory = async (patch: { visible?: boolean; available?: boolean }) => {
    if (activeBranchFilter === "all" || bulkSelectedIds.size === 0 || bulkSaving) return;
    setBulkSaving(true);
    const ids = [...bulkSelectedIds];
    try {
      const res = await apiFetch<{
        updatedCount: number;
        overrides: Array<{
          menuItemId: string;
          visible: boolean;
          available: boolean | null;
          stockQty: number | null;
          lowStockThreshold: number;
        }>;
      }>(`/admin/v1/branches/${encodeURIComponent(activeBranchFilter)}/catalogue/bulk-inventory`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemIds: ids, ...patch }),
      });
      const byItem = new Map(res.overrides.map((o) => [o.menuItemId, o]));
      setMenu((prev) =>
        prev.map((m) => {
          const ov = byItem.get(m.id);
          if (!ov || !Array.isArray(m.branches)) return m;
          return {
            ...m,
            branches: m.branches.map((b) =>
              b.branchId === activeBranchFilter
                ? {
                    ...b,
                    visible: ov.visible,
                    branchAvailableOverride: ov.available,
                    stockQty: ov.stockQty,
                    lowStockThreshold: ov.lowStockThreshold,
                    available:
                      m.available &&
                      ov.visible &&
                      ov.available !== false &&
                      (ov.stockQty === null || ov.stockQty > 0),
                  }
                : b
            ),
          };
        })
      );
      setBulkSelectedIds(new Set());
      const label =
        patch.visible === false
          ? "marked Not Sold"
          : patch.visible === true
          ? "marked Sold Here"
          : patch.available === false
          ? "marked Sold Out"
          : "marked Available";
      setStatusMsg(
        `${res.updatedCount} item${res.updatedCount === 1 ? "" : "s"} ${label} at ${activeBranchObj?.shortName || activeBranchFilter}.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Bulk branch update failed.");
    } finally {
      setBulkSaving(false);
    }
  };

  const toggleBulkSelect = (id: string) => {
    setBulkSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isItemAvailableInScope = useCallback(
    (m: MenuItem) => {
      if (activeBranchFilter !== "all" && Array.isArray(m.branches)) {
        const bInfo = m.branches.find((b) => b.branchId === activeBranchFilter);
        return Boolean(bInfo?.visible && bInfo?.available);
      }
      return Boolean(m.available);
    },
    [activeBranchFilter]
  );

  const scopeCounts = useMemo(() => {
    if (serverSummary) return serverSummary;
    let total = 0;
    let sold = 0;
    let notSold = 0;
    let available = 0;
    let lowStock = 0;
    for (const m of menu) {
      total += 1;
      if (activeBranchFilter !== "all" && Array.isArray(m.branches)) {
        const bInfo = m.branches.find((b) => b.branchId === activeBranchFilter);
        if (!bInfo || !bInfo.visible) {
          notSold += 1;
          continue;
        }
        sold += 1;
        if (bInfo.available) available += 1;
        if (isItemLowStock(bInfo)) lowStock += 1;
      } else {
        sold += 1;
        if (m.available) available += 1;
        if (Array.isArray(m.branches) && m.branches.some((b) => isItemLowStock(b))) {
          lowStock += 1;
        }
      }
    }
    return {
      total,
      sold,
      notSold,
      available,
      unavailable: Math.max(0, sold - available),
      lowStock,
    };
  }, [serverSummary, menu, activeBranchFilter, isItemLowStock]);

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

  const pagedMenu = menu;
  const shownMenuCount = menu.length;
  const totalMenuCount = serverTotal || menu.length;

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Warm Catalog Hero Banner with live summary stats */}
      <section className="relative overflow-hidden rounded-[20px] border border-[#F0DEC9] bg-[linear-gradient(125deg,#FFF4E8_0%,#FFF8F1_55%,#FDECE0_100%)] p-3.5 shadow-[0_4px_20px_rgba(32,28,29,0.04)] sm:rounded-[22px] sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#F8D9BD]/40"
        />
        <div className="relative flex flex-col justify-between gap-3.5 sm:gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="h-10 w-1 shrink-0 rounded-full bg-brand sm:h-14 sm:w-1.5" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand sm:text-[11px]">
                Catalog Management
              </p>
              <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.025em] text-ink sm:text-[32px]">
                Products
              </h1>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">
                Manage menu items, pricing and availability across branches.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:shrink-0">
            <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#EFE0D0] bg-white/95 px-2 py-2.5 text-center shadow-xs sm:flex-row sm:gap-3 sm:px-4 sm:py-3 sm:text-left">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand sm:h-10 sm:w-10">
                <Box className="h-4 w-4 sm:h-4.5 sm:w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-extrabold leading-none tabular-nums text-ink sm:text-xl">
                  {loading ? "—" : scopeCounts.total}
                </p>
                <p className="mt-1 whitespace-nowrap text-[10px] font-medium text-muted sm:text-[11px]">
                  <span className="sm:hidden">Total</span>
                  <span className="hidden sm:inline">Total Products</span>
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#D8EEDF] bg-white/95 px-2 py-2.5 text-center shadow-xs sm:flex-row sm:gap-3 sm:px-4 sm:py-3 sm:text-left">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF6EE] text-success sm:h-10 sm:w-10">
                <CheckCircle2 className="h-4 w-4 sm:h-4.5 sm:w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-extrabold leading-none tabular-nums text-ink sm:text-xl">
                  {loading ? "—" : scopeCounts.available}
                </p>
                <p className="mt-1 whitespace-nowrap text-[10px] font-medium text-muted sm:text-[11px]">
                  Available
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#F3D5D8] bg-white/95 px-2 py-2.5 text-center shadow-xs sm:flex-row sm:gap-3 sm:px-4 sm:py-3 sm:text-left">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FCECED] text-error sm:h-10 sm:w-10">
                <Ban className="h-4 w-4 sm:h-4.5 sm:w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-extrabold leading-none tabular-nums text-ink sm:text-xl">
                  {loading ? "—" : scopeCounts.unavailable}
                </p>
                <p className="mt-1 whitespace-nowrap text-[10px] font-medium text-muted sm:text-[11px]">
                  Unavailable
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Local Branch Assortment Switcher */}
      {catalogBranches.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Filter products by branch"
            className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full border border-border bg-white p-1 shadow-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeBranchFilter === "all"}
              onClick={() => {
                setLocalBranchFilter("all");
                setAvailabilityFilter("all");
              }}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeBranchFilter === "all"
                  ? "bg-brand text-white shadow-xs"
                  : "text-muted hover:bg-subtle hover:text-ink"
              }`}
            >
              All Branches
            </button>
            {catalogBranches.map((b) => {
              const selected = activeBranchFilter === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setLocalBranchFilter(b.id);
                    setAvailabilityFilter("all");
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? "bg-brand text-white shadow-xs"
                      : "text-muted hover:bg-subtle hover:text-ink"
                  }`}
                >
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  <span>{b.shortName || b.name}</span>
                </button>
              );
            })}
          </div>

          {activeBranchObj && (
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-semibold text-ink shadow-xs transition hover:border-brand/50 hover:text-brand"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Inventory History
            </button>
          )}
        </div>
      )}

      {/* Bulk Branch Inventory Action Bar */}
      {activeBranchObj && bulkSelectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F4CFB3] bg-[#FFF4EB] px-4 py-2.5 text-xs">
          <span className="font-semibold text-ink tabular-nums">
            {bulkSelectedIds.size} selected for {activeBranchObj.shortName || activeBranchObj.name}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={bulkSaving}
              onClick={() => void applyBulkInventory({ visible: true, available: true })}
              className="rounded-full bg-[#16A34A] px-3 py-1 font-semibold text-white hover:brightness-95 disabled:opacity-50"
            >
              Mark Sold Here
            </button>
            <button
              type="button"
              disabled={bulkSaving}
              onClick={() => void applyBulkInventory({ visible: false })}
              className="rounded-full border border-border bg-white px-3 py-1 font-semibold text-ink hover:bg-subtle disabled:opacity-50"
            >
              Mark Not Sold
            </button>
            <button
              type="button"
              disabled={bulkSaving}
              onClick={() => void applyBulkInventory({ available: false })}
              className="rounded-full border border-[#F3C8CD] bg-white px-3 py-1 font-semibold text-[#991B1B] hover:bg-[#FCECED] disabled:opacity-50"
            >
              Mark Sold Out
            </button>
            <button
              type="button"
              disabled={bulkSaving}
              onClick={() => setBulkSelectedIds(new Set())}
              className="rounded-full px-2.5 py-1 font-semibold text-muted hover:text-ink"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Filter & Action Toolbar */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        {/* Status Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar sm:flex-wrap sm:gap-2 sm:overflow-visible sm:pb-0" role="group" aria-label="Filter by availability">
          {(
            activeBranchObj
              ? ([
                  { id: "all", label: "Sold Here", count: scopeCounts.sold },
                  { id: "available", label: "Available", count: scopeCounts.available },
                  { id: "low_stock", label: "Low Stock", count: scopeCounts.lowStock },
                  { id: "sold_out", label: "Sold Out", count: scopeCounts.unavailable },
                  { id: "not_sold", label: "Not Sold", count: scopeCounts.notSold },
                ] as const)
              : ([
                  { id: "all", label: "All Products", count: scopeCounts.total },
                  { id: "available", label: "Available", count: scopeCounts.available },
                  { id: "sold_out", label: "Unavailable", count: scopeCounts.unavailable },
                  ...(scopeCounts.lowStock > 0
                    ? [{ id: "low_stock" as const, label: "Low Stock", count: scopeCounts.lowStock }]
                    : []),
                ] as const)
          ).map((pill) => {
            const active = availabilityFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => setAvailabilityFilter(pill.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "border-transparent bg-[linear-gradient(135deg,#FF7A18_0%,#F05A0A_100%)] text-white shadow-[0_4px_12px_rgba(240,90,10,0.24)]"
                    : "border-border bg-white text-ink hover:border-border-strong hover:bg-brand-soft/40"
                }`}
              >
                <span>{pill.label}</span>
                <span className="tabular-nums opacity-85">({pill.count})</span>
              </button>
            );
          })}
        </div>

        {/* Search, Selects, View Switcher & Primary CTA */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 min-w-[180px] flex-1 items-center rounded-full border border-border bg-white px-3 shadow-xs focus-within:border-brand/60 sm:flex-initial">
            <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search products…"
              aria-label="Search products"
              className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-muted/80 sm:w-44"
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

          <div
            role="group"
            aria-label="Catalog layout view"
            className="inline-flex items-center rounded-full border border-border bg-white p-0.5 shadow-xs"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                viewMode === "grid"
                  ? "bg-brand text-white shadow-xs"
                  : "text-muted hover:text-ink"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                viewMode === "list"
                  ? "bg-brand text-white shadow-xs"
                  : "text-muted hover:text-ink"
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[linear-gradient(135deg,#FF7A18_0%,#F05A0A_100%)] px-4 text-xs font-semibold text-white shadow-[0_4px_14px_rgba(240,90,10,0.28)] transition hover:brightness-105"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Product
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Product Grid or List */}
      {loading ? (
        <SurfaceCard>
          <DashboardSkeleton lines={6} />
        </SurfaceCard>
      ) : error ? (
        <SurfaceCard>
          <DashboardErrorState message={error} onRetry={() => void loadMenu()} />
        </SurfaceCard>
      ) : pagedMenu.length === 0 ? (
        <SurfaceCard>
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
        </SurfaceCard>
      ) : viewMode === "grid" ? (
        <div
          ref={menuContainerRef}
          className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
        >
          {pagedMenu.map((item) => {
            const bScope = getBranchInfo(item);
            const avail = isItemAvailableInScope(item);
            const isNotSoldHere = Boolean(bScope && !bScope.visible);
            const isLowHere = isItemLowStock(bScope);
            const catLabel = categoryLabelById.get(item.category) || item.category;
            const visibleBranches = Array.isArray(item.branches) ? item.branches : [];
            const selectedForBulk = bulkSelectedIds.has(item.id);
            const switchChecked = bScope
              ? bScope.visible && (bScope.branchAvailableOverride ?? true)
              : item.available;
            return (
              <article
                key={item.id}
                className={`group flex flex-col rounded-2xl border bg-white shadow-[0_2px_10px_rgba(32,28,29,0.04)] transition-shadow hover:shadow-[0_8px_24px_rgba(32,28,29,0.08)] sm:rounded-[20px] sm:shadow-[0_2px_12px_rgba(32,28,29,0.04)] ${
                  selectedForBulk ? "border-brand ring-2 ring-brand/20" : "border-border"
                }`}
              >
                {/* Product Image Header */}
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-[15px] bg-[#F4EBE1] sm:aspect-[16/10] sm:rounded-t-[19px]">
                  <ProductCardImage src={item.imageUrl} alt={item.name} />
                  {activeBranchObj ? (
                    <label
                      onClick={(e) => e.stopPropagation()}
                      className="absolute left-1.5 top-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/95 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide shadow-xs sm:left-3 sm:top-3 sm:px-2 sm:text-[10px]"
                    >
                      <input
                        type="checkbox"
                        checked={selectedForBulk}
                        onChange={() => toggleBulkSelect(item.id)}
                        aria-label={`Select ${item.name} for bulk branch update`}
                        className="h-3 w-3 accent-brand"
                      />
                      <span className={item.dietary === "veg" ? "text-success" : "text-[#C22B3B]"}>
                        {item.dietary === "veg" ? "VEG" : "NON-VEG"}
                      </span>
                    </label>
                  ) : (
                    <span
                      className={`absolute left-1.5 top-1.5 inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide shadow-xs sm:left-3 sm:top-3 sm:px-2.5 sm:text-[10px] ${
                        item.dietary === "veg"
                          ? "bg-white/95 text-success"
                          : "bg-white/95 text-[#C22B3B]"
                      }`}
                    >
                      {item.dietary === "veg" ? "VEG" : "NON-VEG"}
                    </span>
                  )}
                  <span
                    className={`absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold shadow-xs sm:right-3 sm:top-3 sm:gap-1 sm:px-2.5 sm:text-[10px] ${
                      isNotSoldHere
                        ? "bg-white/95 text-muted"
                        : !avail
                        ? "bg-[#FCECED]/95 text-[#991B1B]"
                        : isLowHere
                        ? "bg-[#FFF4E5]/95 text-[#9A4D00]"
                        : "bg-white/95 text-success"
                    }`}
                  >
                    {isNotSoldHere ? (
                      <>
                        <Ban className="h-2 w-2 sm:h-2.5 sm:w-2.5" aria-hidden="true" />
                        <span>Not Sold</span>
                      </>
                    ) : !avail ? (
                      <>
                        <Ban className="h-2 w-2 sm:h-2.5 sm:w-2.5" aria-hidden="true" />
                        <span className="hidden sm:inline">
                          {bScope?.stockQty === 0 ? "Out of stock" : "Sold Out"}
                        </span>
                        <span className="sm:hidden">Out</span>
                      </>
                    ) : isLowHere ? (
                      <span className="tabular-nums">{bScope?.stockQty} left</span>
                    ) : (
                      <>
                        <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" aria-hidden="true" />
                        <span className="hidden sm:inline">
                          {bScope?.stockQty !== null && bScope?.stockQty !== undefined
                            ? `${bScope.stockQty} left`
                            : "Available"}
                        </span>
                        <span className="sm:hidden">
                          {bScope?.stockQty !== null && bScope?.stockQty !== undefined
                            ? `${bScope.stockQty}`
                            : "In"}
                        </span>
                      </>
                    )}
                  </span>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-2.5 sm:p-4">
                  <h2 className="truncate text-[13px] font-bold leading-snug text-ink sm:text-[15px]" title={item.name}>
                    {item.name}
                  </h2>
                  <p className="mt-0.5 truncate text-[10px] text-muted sm:text-xs">
                    {catLabel} · {item.unit}
                  </p>

                  {/* Branch Pricing & Stock Mini-Cards */}
                  {visibleBranches.length > 0 ? (
                    <div className="mt-2 space-y-1 sm:mt-2.5 sm:space-y-1.5">
                      {(bScope ? [bScope] : visibleBranches).map((b) => {
                        const isOverride = b.priceSource === "branch-item-override";
                        const isLowB = isItemLowStock(b);
                        const cardTone = !b.visible
                          ? "border-border bg-subtle/60 text-muted"
                          : !b.available
                          ? "border-[#F2D1D5] bg-[#FEF2F3] text-[#991B1B]"
                          : isLowB
                          ? "border-[#F6D5A8] bg-[#FFF4E5] text-[#9A4D00]"
                          : isOverride
                          ? "border-[#F4CFB3] bg-[#FFF4EB] text-brand"
                          : "border-[#DCEEE2] bg-[#F1F9F3] text-[#176A3E]";
                        const rightText = !b.visible
                          ? "Not sold"
                          : b.stockQty === 0
                          ? "0 left"
                          : isLowB
                          ? `${b.stockQty} left`
                          : b.rate !== null
                          ? `₹${b.rate}${isOverride ? "*" : ""}`
                          : "—";
                        return (
                          <div
                            key={b.branchId}
                            title={`${b.branchName}: ${!b.visible ? "Not sold at branch" : b.stockQty !== null && b.stockQty !== undefined ? `${b.stockQty} left` : b.available ? "Available (unlimited)" : "Sold Out"}${isOverride ? " (custom price)" : ""}`}
                            className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1 ${cardTone}`}
                          >
                            <p className="flex min-w-0 items-center gap-1 text-[10px] font-semibold">
                              <MapPin className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{b.branchName}</span>
                            </p>
                            <p className="shrink-0 text-[11px] font-extrabold tabular-nums text-ink">
                              {rightText}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-2 rounded-lg border border-border bg-subtle/40 px-2.5 py-1.5 sm:mt-3 sm:rounded-xl sm:px-3 sm:py-2">
                      <p className="text-[10px] font-semibold text-muted">Global Rate</p>
                      <p className="text-xs font-extrabold tabular-nums text-ink sm:text-sm">
                        {item.rate !== null ? `₹${item.rate}` : "Unlisted"}
                      </p>
                    </div>
                  )}

                  {/* Scoped Availability Toggle Row */}
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/70 pt-2 sm:mt-3 sm:pt-2.5">
                    <span
                      className={`text-[11px] font-semibold sm:text-xs ${
                        isNotSoldHere
                          ? "text-muted"
                          : switchChecked
                          ? "text-[#14663b]"
                          : "text-[#991B1B]"
                      }`}
                    >
                      {isNotSoldHere
                        ? "Sell here"
                        : switchChecked
                        ? bScope
                          ? "In Stock"
                          : "Available"
                        : "Sold Out"}
                    </span>
                    <label
                      title={
                        bScope
                          ? !bScope.visible
                            ? `Start selling ${item.name} at ${bScope.branchName}`
                            : `Toggle availability for ${item.name} at ${bScope.branchName}`
                          : item.available
                          ? `Mark ${item.name} sold out globally`
                          : `Mark ${item.name} available globally`
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center ${
                        togglingIds.has(item.id) ? "cursor-not-allowed opacity-55" : "cursor-pointer"
                      }`}
                    >
                      <input
                        type="checkbox"
                        role="switch"
                        checked={switchChecked}
                        aria-checked={switchChecked}
                        aria-label={
                          bScope
                            ? `Toggle availability for ${item.name} at ${bScope.branchName}`
                            : `Toggle global availability for ${item.name}`
                        }
                        disabled={togglingIds.has(item.id)}
                        onChange={() => void toggleScopedAvailability(item)}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`h-5 w-9 rounded-full transition-colors motion-reduce:transition-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${
                          switchChecked ? "bg-[#16A34A]" : "bg-border-strong"
                        }`}
                      />
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform motion-reduce:transition-none ${
                          switchChecked ? "translate-x-4" : "translate-x-0"
                        }`}
                      />
                    </label>
                  </div>

                  {/* Bottom Actions */}
                  <div className="relative mt-auto flex items-center gap-1 pt-2 sm:gap-2 sm:pt-2.5">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full border border-border bg-white text-[11px] font-semibold text-ink transition hover:border-brand/50 hover:bg-brand-soft/45 hover:text-brand sm:h-9 sm:gap-1.5 sm:text-xs"
                    >
                      <Pencil className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                      Edit
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`More actions for ${item.name}`}
                        aria-expanded={openMenuId === item.id}
                        aria-haspopup="menu"
                        onClick={() =>
                          setOpenMenuId((prev) => (prev === item.id ? null : item.id))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-transparent text-muted transition hover:border-border hover:bg-subtle hover:text-ink sm:h-9 sm:w-9"
                      >
                        <MoreVertical className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                      </button>

                      {openMenuId === item.id && (
                        <div
                          role="menu"
                          className="absolute bottom-10 right-0 z-20 w-40 rounded-xl border border-border bg-white p-1 shadow-[0_10px_28px_rgba(32,28,29,0.14)] sm:bottom-11 sm:w-44"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void toggleGlobalAvailability(item)}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition hover:bg-subtle"
                          >
                            {item.available ? (
                              <Ban className="h-3.5 w-3.5 text-error" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                            )}
                            {item.available ? "Mark Sold Out" : "Mark Available"}
                          </button>
                          <Link
                            href="/branch-pricing"
                            role="menuitem"
                            onClick={() => setOpenMenuId(null)}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-ink transition hover:bg-subtle"
                          >
                            <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                            Branch Overrides
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <SurfaceCard>
          <div className="divide-y divide-border">
            {pagedMenu.map((item) => {
              const bScope = getBranchInfo(item);
              const isNotSoldHere = Boolean(bScope && !bScope.visible);
              const switchChecked = bScope
                ? bScope.visible && (bScope.branchAvailableOverride ?? true)
                : item.available;
              const selectedForBulk = bulkSelectedIds.has(item.id);
              const catLabel = categoryLabelById.get(item.category) || item.category;
              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-3 sm:py-3.5 ${
                    selectedForBulk ? "rounded-xl bg-brand-soft/30 px-2" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    {activeBranchObj && (
                      <input
                        type="checkbox"
                        checked={selectedForBulk}
                        onChange={() => toggleBulkSelect(item.id)}
                        aria-label={`Select ${item.name} for bulk branch update`}
                        className="h-4 w-4 shrink-0 accent-brand"
                      />
                    )}
                    <div className="h-11 w-14 shrink-0 overflow-hidden rounded-lg bg-[#F4EBE1] sm:h-14 sm:w-20 sm:rounded-xl">
                      <ProductCardImage src={item.imageUrl} alt={item.name} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <span className="truncate text-[13px] font-semibold text-ink sm:text-sm">{item.name}</span>
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase sm:px-2 sm:text-[10px] ${
                            item.dietary === "veg"
                              ? "bg-[#EAF6EE] text-success"
                              : "bg-[#FCECED] text-error"
                          }`}
                        >
                          {item.dietary}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted sm:text-xs">
                        {catLabel} · {item.unit}
                      </p>
                      {Array.isArray(item.branches) && item.branches.length > 0 && (
                        <div className="mt-1 flex flex-wrap items-center gap-1 sm:mt-1.5 sm:gap-1.5">
                          {(bScope ? [bScope] : item.branches).map((b) => {
                            const isOverride = b.priceSource === "branch-item-override";
                            const isLowB = isItemLowStock(b);
                            const pillClass = !b.visible
                              ? "border-border bg-subtle text-muted line-through"
                              : !b.available
                              ? "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]"
                              : isLowB
                              ? "border-[#F6D5A8] bg-[#FFF4E5] text-[#9A4D00]"
                              : isOverride
                              ? "border-brand/40 bg-brand-soft text-brand"
                              : "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663b]";
                            return (
                              <span
                                key={b.branchId}
                                className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold sm:px-2 sm:text-[10px] ${pillClass}`}
                              >
                                <MapPin className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span>{b.branchName}</span>
                                {!b.visible ? (
                                  <span>· Not sold</span>
                                ) : (
                                  <span className="tabular-nums">
                                    · {b.rate !== null ? `₹${b.rate}` : "Unlisted"}
                                    {isOverride ? "*" : ""}
                                    {b.stockQty !== null && b.stockQty !== undefined
                                      ? ` · ${b.stockQty} left`
                                      : ""}
                                  </span>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-2.5">
                    <span className="text-xs font-bold tabular-nums text-ink sm:text-sm">
                      {bScope
                        ? bScope.rate !== null
                          ? `₹${bScope.rate}`
                          : "Unlisted"
                        : item.rate !== null
                        ? `₹${item.rate}`
                        : "Unlisted"}
                    </span>
                    <label
                      title={
                        bScope
                          ? !bScope.visible
                            ? `Start selling ${item.name} at ${bScope.branchName}`
                            : `Toggle availability for ${item.name} at ${bScope.branchName}`
                          : item.available
                          ? `Mark ${item.name} sold out globally`
                          : `Mark ${item.name} available globally`
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-2.5 py-1 text-[10px] font-semibold sm:text-[11px] ${
                        togglingIds.has(item.id) ? "cursor-not-allowed opacity-55" : "cursor-pointer"
                      }`}
                    >
                      <span
                        className={
                          isNotSoldHere
                            ? "text-muted"
                            : switchChecked
                            ? "text-success"
                            : "text-[#991B1B]"
                        }
                      >
                        {isNotSoldHere
                          ? "Sell here"
                          : switchChecked
                          ? bScope
                            ? "In Stock"
                            : "Available"
                          : "Sold Out"}
                      </span>
                      <span className="relative inline-flex h-4 w-7 shrink-0 items-center">
                        <input
                          type="checkbox"
                          role="switch"
                          checked={switchChecked}
                          aria-checked={switchChecked}
                          aria-label={
                            bScope
                              ? `Toggle availability for ${item.name} at ${bScope.branchName}`
                              : `Toggle global availability for ${item.name}`
                          }
                          disabled={togglingIds.has(item.id)}
                          onChange={() => void toggleScopedAvailability(item)}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`h-4 w-7 rounded-full transition-colors motion-reduce:transition-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${
                            switchChecked ? "bg-[#16A34A]" : "bg-border-strong"
                          }`}
                        />
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute left-0.5 h-3 w-3 rounded-full bg-white shadow-xs transition-transform motion-reduce:transition-none ${
                            switchChecked ? "translate-x-3" : "translate-x-0"
                          }`}
                        />
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:bg-subtle sm:px-3 sm:py-1.5 sm:text-xs"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </SurfaceCard>
      )}

      {/* On-demand network fetch sentinel as user scrolls down */}
      {!loading && !error && hasMoreMenu && (
        <div
          ref={menuSentinelRef}
          aria-live="polite"
          className="flex items-center justify-center py-4 text-xs font-medium text-muted tabular-nums"
        >
          {loadingMore
            ? `Loading more products (${shownMenuCount} of ${totalMenuCount})…`
            : `Showing ${shownMenuCount} of ${totalMenuCount} products — scroll for more`}
        </div>
      )}

      {/* Modal: Edit Product */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={() => setEditingItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-product-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 id="edit-product-modal-title" className="text-lg font-bold text-ink">
                  {editingItem.name}
                </h2>
                <p className="text-xs capitalize text-muted">
                  {categoryLabelById.get(editingItem.category) || editingItem.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Close modal"
                className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-5">
              <form id="edit-product-form" onSubmit={saveEdit} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

                {Array.isArray(editingItem.branches) && editingItem.branches.length > 0 && (
                  <BranchInventorySection
                    itemId={editingItem.id}
                    itemName={editingItem.name}
                    globalAvailable={editingItem.available}
                    branches={editingItem.branches}
                    onBranchUpdated={(branchId, patch) =>
                      handleBranchUpdated(editingItem.id, branchId, patch)
                    }
                    onStatusMessage={setStatusMsg}
                  />
                )}

                <MediaUpload
                  purpose="menu"
                  label="Product Image"
                  value={editImageUrl}
                  onChange={setEditImageUrl}
                  previewAlt={editingItem.name}
                  placeholder="Leave blank for default category image"
                  onUploadingChange={setUploadingImage}
                  onUploaded={() => setStatusMsg("Product image uploaded.")}
                />
              </form>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border bg-card px-6 py-4">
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
                disabled={uploadingImage}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Branch Inventory History */}
      {historyOpen && activeBranchObj && (
        <BranchInventoryHistoryModal
          branchId={activeBranchObj.id}
          branchName={activeBranchObj.shortName || activeBranchObj.name}
          onClose={() => setHistoryOpen(false)}
        />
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

                <MediaUpload
                  purpose="menu"
                  label="Product Image"
                  value={newImageUrl}
                  onChange={setNewImageUrl}
                  previewAlt={newName || "New product preview"}
                  placeholder="Leave blank for default category image"
                  onUploadingChange={setUploadingImage}
                  onUploaded={() => setStatusMsg("Product image uploaded.")}
                />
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
                disabled={uploadingImage}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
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
