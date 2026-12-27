"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { MediaUpload } from "@/components/ui/MediaUpload";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { useToast } from "@/components/ui/ToastProvider";
import { apiFetch, type MenuCategory } from "@/lib/api";

function toSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-+|-+$)/g, "")
    .slice(0, 48);
}

export function CategoriesView() {
  const { user } = useAdmin();
  const toast = useToast();

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [reordering, setReordering] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MenuCategory | null>(null);
  const [label, setLabel] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [floor, setFloor] = useState<"first" | "ground">("first");
  const [subtitle, setSubtitle] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isSpotlight, setIsSpotlight] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const isOwner = user.role === "owner";
  const hasLoadedRef = React.useRef(false);

  const loadCategories = useCallback(async () => {
    if (!hasLoadedRef.current) {
      setLoading(true);
      setError("");
    }
    try {
      const data = await apiFetch<{ categories: MenuCategory[] }>("/admin/categories");
      setCategories(Array.isArray(data.categories) ? data.categories : []);
      setError("");
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        setError(err instanceof Error ? err.message : "Could not load categories.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOwner) void loadCategories();
    else setLoading(false);
  }, [isOwner, loadCategories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.subtitle || "").toLowerCase().includes(q)
    );
  }, [categories, query]);

  const openCreateModal = () => {
    setEditing(null);
    setLabel("");
    setSlug("");
    setSlugTouched(false);
    setFloor("first");
    setSubtitle("");
    setImageUrl("");
    setIsSpotlight(false);
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (cat: MenuCategory) => {
    setEditing(cat);
    setLabel(cat.label);
    setSlug(cat.id);
    setSlugTouched(true);
    setFloor(cat.floor === "ground" ? "ground" : "first");
    setSubtitle(cat.subtitle || "");
    setImageUrl(cat.imageUrl || "");
    setIsSpotlight(Boolean(cat.isSpotlight));
    setFormError("");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingImage) {
      setFormError("Please wait for the image upload to finish.");
      return;
    }
    const cleanLabel = label.trim();
    if (cleanLabel.length < 2) {
      setFormError("Category name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      if (editing) {
        const res = await apiFetch<{ category: MenuCategory }>(
          `/admin/categories/${encodeURIComponent(editing.id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              label: cleanLabel,
              floor,
              subtitle: subtitle.trim(),
              imageUrl: imageUrl.trim(),
              isSpotlight,
            }),
          }
        );
        setCategories((prev) =>
          prev.map((c) => (c.id === editing.id ? res.category : c))
        );
        toast.success(`Updated '${res.category.label}'.`);
      } else {
        const res = await apiFetch<{ category: MenuCategory }>("/admin/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: toSlug(slug || cleanLabel),
            label: cleanLabel,
            floor,
            subtitle: subtitle.trim(),
            imageUrl: imageUrl.trim(),
            isSpotlight,
          }),
        });
        setCategories((prev) => [...prev, res.category]);
        toast.success(`Created '${res.category.label}'.`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save category.");
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= categories.length || reordering) return;
    const previous = categories;
    const next = [...categories];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setCategories(next);
    setReordering(true);
    try {
      const res = await apiFetch<{ categories: MenuCategory[] }>(
        "/admin/categories/reorder",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderedIds: next.map((c) => c.id) }),
        }
      );
      setCategories(res.categories);
      toast.success("Category order updated.");
    } catch (err) {
      setCategories(previous);
      toast.error(err instanceof Error ? err.message : "Could not reorder categories.");
    } finally {
      setReordering(false);
    }
  };

  const handleToggleSpotlight = async (cat: MenuCategory) => {
    try {
      const res = await apiFetch<{ category: MenuCategory }>(
        `/admin/categories/${encodeURIComponent(cat.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isSpotlight: !cat.isSpotlight }),
        }
      );
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? res.category : c)));
      toast.success(
        res.category.isSpotlight
          ? `'${res.category.label}' featured on homepage.`
          : `'${res.category.label}' removed from homepage spotlight.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update spotlight.");
    }
  };

  const handleDelete = async (cat: MenuCategory) => {
    if ((cat.itemCount ?? 0) > 0) {
      toast.error(
        `Move or remove the ${cat.itemCount} menu item${cat.itemCount === 1 ? "" : "s"} in '${cat.label}' before deleting.`
      );
      return;
    }
    if (!window.confirm(`Delete category '${cat.label}'?`)) return;
    setDeletingId(cat.id);
    try {
      await apiFetch(`/admin/categories/${encodeURIComponent(cat.id)}`, {
        method: "DELETE",
      });
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      toast.success(`Deleted '${cat.label}'.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete category.");
    } finally {
      setDeletingId(null);
    }
  };

  if (!isOwner) {
    return (
      <SurfaceCard className="p-8 text-center">
        <p className="font-serif text-xl font-bold text-ink">Owner access required</p>
        <p className="mt-1 text-sm text-muted">
          Only owners can create, edit, reorder, or remove menu categories.
        </p>
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">
            Categories
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Manage menu categories, images, order, and homepage spotlight visibility.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-hover"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Category
        </button>
      </div>

      <SurfaceCard className="p-4 sm:p-5">
        <WidgetHeader
          title="Menu Categories"
          subtitle={`${categories.length} total`}
          action={
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search categories..."
                aria-label="Search categories"
                className="min-h-[38px] w-full rounded-full border border-border bg-page pl-9 pr-3 text-sm text-ink outline-none focus:border-brand"
              />
            </div>
          }
        />

        {loading ? (
          <div className="mt-4">
            <DashboardSkeleton />
          </div>
        ) : error ? (
          <div className="mt-4">
            <DashboardErrorState message={error} onRetry={() => void loadCategories()} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-4">
            <DashboardEmptyState
              title={categories.length === 0 ? "No categories yet" : "No matching categories"}
              description={
                categories.length === 0
                  ? "Create your first menu category to organize products."
                  : "Try clearing your search query."
              }
            />
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-border/80">
            {filtered.map((cat) => {
              const globalIdx = categories.findIndex((c) => c.id === cat.id);
              const count = cat.itemCount ?? 0;
              const isSearching = query.trim().length > 0;
              return (
                <li
                  key={cat.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-subtle">
                      {cat.imageUrl ? (
                        <img
                          src={cat.imageUrl}
                          alt={cat.label}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <FolderKanban className="h-5 w-5 text-muted" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[15px] font-bold text-ink">
                          {cat.label}
                        </p>
                        <span className="rounded-md bg-subtle px-2 py-0.5 font-mono text-[11px] text-muted">
                          {cat.id}
                        </span>
                        <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-ink tabular-nums">
                          {count} {count === 1 ? "item" : "items"}
                        </span>
                        <span className="rounded-full border border-border px-2 py-0.5 text-[10.5px] font-medium text-muted">
                          {cat.floor === "ground" ? "Ground Floor" : "First Floor"}
                        </span>
                      </div>
                      {cat.subtitle && (
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {cat.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleSpotlight(cat)}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-full border px-3 text-xs font-semibold transition ${
                        cat.isSpotlight
                          ? "border-[#D98249] bg-[#FFF1E1] text-[#B54708]"
                          : "border-border bg-card text-muted hover:text-ink"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      {cat.isSpotlight ? "Spotlight" : "Feature"}
                    </button>

                    {!isSearching && (
                      <div className="inline-flex items-center overflow-hidden rounded-full border border-border bg-card">
                        <button
                          type="button"
                          aria-label={`Move ${cat.label} up`}
                          disabled={globalIdx <= 0 || reordering}
                          onClick={() => void handleMove(globalIdx, -1)}
                          className="flex h-8 w-8 items-center justify-center text-muted hover:bg-subtle hover:text-ink disabled:opacity-35"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${cat.label} down`}
                          disabled={globalIdx >= categories.length - 1 || reordering}
                          onClick={() => void handleMove(globalIdx, 1)}
                          className="flex h-8 w-8 items-center justify-center border-l border-border text-muted hover:bg-subtle hover:text-ink disabled:opacity-35"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(cat)}
                      aria-label={`Edit ${cat.label}`}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-border bg-card px-3 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </button>

                    <button
                      type="button"
                      disabled={deletingId === cat.id || count > 0}
                      title={
                        count > 0
                          ? `Cannot delete while ${count} menu item${count === 1 ? " uses" : "s use"} this category`
                          : `Delete ${cat.label}`
                      }
                      aria-label={`Delete ${cat.label}`}
                      onClick={() => void handleDelete(cat)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-muted hover:border-[#F3C8CD] hover:bg-[#FCECED] hover:text-[#991B1B] disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SurfaceCard>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="category-modal-title"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2
                id="category-modal-title"
                className="font-serif text-xl font-bold text-ink"
              >
                {editing ? `Edit ${editing.label}` : "Add Category"}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Category Name
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={60}
                  value={label}
                  onChange={(e) => {
                    setLabel(e.target.value);
                    if (!editing && !slugTouched) setSlug(toSlug(e.target.value));
                  }}
                  placeholder="e.g. Signature Biryani"
                  className="min-h-[42px] w-full rounded-xl border border-border bg-page px-3.5 text-sm text-ink outline-none focus:border-brand"
                />
              </div>

              {!editing && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink">
                    Slug ID
                  </label>
                  <input
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(toSlug(e.target.value));
                    }}
                    placeholder="e.g. signature-biryani"
                    className="min-h-[42px] w-full rounded-xl border border-border bg-page px-3.5 font-mono text-sm text-ink outline-none focus:border-brand"
                  />
                  <p className="mt-1 text-[11px] text-muted">
                    Used in `/menu/&lt;slug&gt;`. Cannot be changed later.
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Floor
                </label>
                <CustomSelect
                  ariaLabel="Floor"
                  value={floor}
                  onChange={(v) => setFloor(v === "ground" ? "ground" : "first")}
                  options={[
                    { value: "first", label: "First Floor" },
                    { value: "ground", label: "Ground Floor" },
                  ]}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Subtitle (optional)
                </label>
                <input
                  maxLength={140}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Short description shown on menu"
                  className="min-h-[42px] w-full rounded-xl border border-border bg-page px-3.5 text-sm text-ink outline-none focus:border-brand"
                />
              </div>

              <MediaUpload
                purpose="categories"
                label="Category Image"
                value={imageUrl}
                onChange={setImageUrl}
                onUploadingChange={setUploadingImage}
                compact
                previewAlt={label || "Category preview"}
              />

              <label className="flex items-center gap-2.5 text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  checked={isSpotlight}
                  onChange={(e) => setIsSpotlight(e.target.checked)}
                />
                Show in homepage category spotlight
              </label>

              {formError && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                >
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] rounded-full border border-border bg-card px-5 text-sm font-semibold text-ink hover:bg-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="min-h-[42px] rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {saving ? "Saving…" : editing ? "Save Changes" : "Create Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
