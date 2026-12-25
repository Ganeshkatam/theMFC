"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";

type GalleryCategoryGroup = "food" | "dining" | "kitchen" | "general";

interface AdminGalleryImage {
  id: string;
  imageUrl: string;
  storageObjectPath: string | null;
  altText: string;
  caption: string | null;
  categoryGroup: GalleryCategoryGroup;
  sortOrder: number;
  isActive: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

const GROUP_OPTIONS: { value: GalleryCategoryGroup; label: string }[] = [
  { value: "food", label: "Food" },
  { value: "dining", label: "Dining Space" },
  { value: "kitchen", label: "Kitchen" },
  { value: "general", label: "General" },
];

interface FormState {
  imageUrl: string;
  altText: string;
  caption: string;
  categoryGroup: GalleryCategoryGroup;
  sortOrder: string;
  isActive: boolean;
  ownershipConfirmed: boolean;
}

const EMPTY_FORM: FormState = {
  imageUrl: "",
  altText: "",
  caption: "",
  categoryGroup: "food",
  sortOrder: "0",
  isActive: true,
  ownershipConfirmed: false,
};

export function GalleryView() {
  const { user, setStatusMsg } = useAdmin();
  const isOwner = user.role === "owner";

  const [images, setImages] = useState<AdminGalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reordering, setReordering] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminGalleryImage | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const loadGallery = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ images: AdminGalleryImage[] }>("/admin/gallery");
      setImages(Array.isArray(data.images) ? data.images : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load gallery photos.");
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    void loadGallery();
  }, [loadGallery]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      sortOrder: String(images.length),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: AdminGalleryImage) => {
    setEditing(item);
    setForm({
      imageUrl: item.imageUrl,
      altText: item.altText,
      caption: item.caption || "",
      categoryGroup: item.categoryGroup,
      sortOrder: String(item.sortOrder),
      isActive: item.isActive,
      ownershipConfirmed: true,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!["image/webp", "image/png", "image/jpeg"].includes(file.type)) {
      setFormError("Only WebP, PNG, and JPEG photographs are supported.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError("Photograph must be under 5 MB.");
      return;
    }

    setUploading(true);
    setFormError(null);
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
      setForm((prev) => ({ ...prev, imageUrl: data.url }));
      setStatusMsg("Photo uploaded to MFC Storage.");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.ownershipConfirmed) {
      setFormError("Confirm this is a verified MFC-owned photograph before publishing.");
      return;
    }
    if (!form.imageUrl.trim()) {
      setFormError("Upload a photo or provide an approved MFC media path.");
      return;
    }
    if (form.altText.trim().length < 3) {
      setFormError("Alternative text must be at least 3 characters.");
      return;
    }

    const parsedOrder = Number(form.sortOrder);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 0 || parsedOrder > 10000) {
      setFormError("Display order must be a whole number between 0 and 10000.");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        const data = await apiFetch<{ image: AdminGalleryImage }>(
          `/admin/gallery/${encodeURIComponent(editing.id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              imageUrl: form.imageUrl.trim(),
              altText: form.altText.trim(),
              caption: form.caption.trim() || null,
              categoryGroup: form.categoryGroup,
              sortOrder: parsedOrder,
              isActive: form.isActive,
            }),
          }
        );
        setImages((prev) =>
          prev
            .map((img) => (img.id === editing.id ? data.image : img))
            .sort((a, b) => a.sortOrder - b.sortOrder)
        );
        setStatusMsg("Gallery photo updated.");
      } else {
        const data = await apiFetch<{ image: AdminGalleryImage }>("/admin/gallery", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageUrl: form.imageUrl.trim(),
            altText: form.altText.trim(),
            caption: form.caption.trim() || null,
            categoryGroup: form.categoryGroup,
            sortOrder: parsedOrder,
            isActive: form.isActive,
          }),
        });
        setImages((prev) =>
          [...prev, data.image].sort((a, b) => a.sortOrder - b.sortOrder)
        );
        setStatusMsg("Gallery photo added.");
      }
      setModalOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save gallery photo.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: AdminGalleryImage) => {
    try {
      const data = await apiFetch<{ image: AdminGalleryImage }>(
        `/admin/gallery/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !item.isActive }),
        }
      );
      setImages((prev) => prev.map((img) => (img.id === item.id ? data.image : img)));
      setStatusMsg(data.image.isActive ? "Photo activated." : "Photo hidden from gallery.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update visibility.");
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length || reordering) return;
    const next = [...images];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);

    setReordering(true);
    try {
      const data = await apiFetch<{ images: AdminGalleryImage[] }>(
        "/admin/gallery/reorder",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderedIds: next.map((i) => i.id) }),
        }
      );
      setImages(data.images);
      setStatusMsg("Gallery order saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reorder gallery photos.");
    } finally {
      setReordering(false);
    }
  };

  const handleDelete = async (item: AdminGalleryImage) => {
    const confirmed = window.confirm(
      `Remove "${item.altText}" from the Food Gallery?`
    );
    if (!confirmed) return;

    try {
      await apiFetch(`/admin/gallery/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      setImages((prev) => prev.filter((img) => img.id !== item.id));
      setStatusMsg("Gallery photo reference removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove gallery photo.");
    }
  };

  if (!isOwner) {
    return (
      <SurfaceCard>
        <DashboardErrorState message="Only the central MFC owner can manage Food Gallery photographs." />
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Food Gallery
          </h1>
          <p className="mt-1 text-sm text-muted">
            Curate verified MFC-owned photographs shown in Inside MFC and /gallery.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadGallery()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-xs font-semibold text-ink transition hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-bold text-white shadow-xs transition hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Photo
          </button>
        </div>
      </div>

      <SurfaceCard>
        <WidgetHeader
          title={`Published & Draft Photos (${images.length})`}
          subtitle="First 5 active photos fill the asymmetric homepage showcase; all active photos appear on /gallery."
        />

        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <DashboardErrorState
            message={error}
            onRetry={() => void loadGallery()}
          />
        ) : images.length === 0 ? (
          <DashboardEmptyState
            title="No gallery photos yet"
            description="Upload verified MFC-owned food, kitchen, or dining-space photographs to populate the gallery. No placeholder or stock images are shown to customers."
          />
        ) : (
          <div className="divide-y divide-border">
            {images.map((item, idx) => (
              <div
                key={item.id}
                className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-border bg-subtle">
                    <img
                      src={item.imageUrl}
                      alt={item.altText}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink">
                        {item.altText}
                      </span>
                      <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                        {item.categoryGroup}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          item.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-subtle text-muted"
                        }`}
                      >
                        {item.isActive ? "Active" : "Hidden"}
                      </span>
                    </div>
                    {item.caption && (
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {item.caption}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-muted/80">
                      Order #{item.sortOrder} · {item.storageObjectPath || item.imageUrl}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0 || reordering}
                    onClick={() => void handleMove(idx, -1)}
                    aria-label={`Move ${item.altText} up`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted transition hover:bg-subtle hover:text-ink disabled:opacity-40"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === images.length - 1 || reordering}
                    onClick={() => void handleMove(idx, 1)}
                    aria-label={`Move ${item.altText} down`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted transition hover:bg-subtle hover:text-ink disabled:opacity-40"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(item)}
                    aria-label={item.isActive ? `Hide ${item.altText}` : `Show ${item.altText}`}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-ink transition hover:bg-subtle"
                  >
                    {item.isActive ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5 text-muted" />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5 text-emerald-700" />
                        Show
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label={`Edit ${item.altText}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted transition hover:bg-subtle hover:text-ink"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    aria-label={`Remove ${item.altText}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-error transition hover:bg-[#FCECED]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gallery-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 id="gallery-modal-title" className="text-lg font-bold text-ink">
                {editing ? "Edit Gallery Photo" : "Add Verified Gallery Photo"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-error/30 bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-error"
                >
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-ink">
                  Upload Photograph (WebP, PNG, JPEG · max 5 MB)
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-subtle px-3.5 text-xs font-semibold text-ink transition hover:border-brand/40">
                    <Upload className="h-3.5 w-3.5 text-brand" />
                    <span>{uploading ? "Uploading…" : "Choose File"}</span>
                    <input
                      type="file"
                      accept="image/webp,image/png,image/jpeg"
                      disabled={uploading}
                      onChange={handleUploadFile}
                      className="sr-only"
                    />
                  </label>
                  {form.imageUrl && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ready
                    </span>
                  )}
                </div>
                {form.imageUrl && (
                  <div className="mt-2 overflow-hidden rounded-xl border border-border bg-subtle">
                    <img
                      src={form.imageUrl}
                      alt={form.altText || "Preview"}
                      className="h-40 w-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="gal-url" className="block text-xs font-semibold text-ink">
                  Approved MFC Media URL or /images/ Path
                </label>
                <input
                  id="gal-url"
                  type="text"
                  value={form.imageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="Uploaded Supabase Storage URL or /images/..."
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-page px-3 text-xs text-ink outline-none focus:border-brand"
                  required
                />
              </div>

              <div>
                <label htmlFor="gal-alt" className="block text-xs font-semibold text-ink">
                  Alternative Text (required for accessibility)
                </label>
                <input
                  id="gal-alt"
                  type="text"
                  minLength={3}
                  maxLength={240}
                  value={form.altText}
                  onChange={(e) => setForm((p) => ({ ...p, altText: e.target.value }))}
                  placeholder="e.g., Freshly served chicken dum biryani at MFC Thagarapuvalasa"
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-page px-3 text-xs text-ink outline-none focus:border-brand"
                  required
                />
              </div>

              <div>
                <label htmlFor="gal-caption" className="block text-xs font-semibold text-ink">
                  Caption (optional, shown in enlarged viewer)
                </label>
                <input
                  id="gal-caption"
                  type="text"
                  maxLength={180}
                  value={form.caption}
                  onChange={(e) => setForm((p) => ({ ...p, caption: e.target.value }))}
                  placeholder="Short description shown when enlarged"
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-page px-3 text-xs text-ink outline-none focus:border-brand"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="gal-group" className="block text-xs font-semibold text-ink">
                    Group
                  </label>
                  <select
                    id="gal-group"
                    value={form.categoryGroup}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        categoryGroup: e.target.value as GalleryCategoryGroup,
                      }))
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-border bg-page px-3 text-xs text-ink outline-none focus:border-brand"
                  >
                    {GROUP_OPTIONS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="gal-order" className="block text-xs font-semibold text-ink">
                    Display Order
                  </label>
                  <input
                    id="gal-order"
                    type="number"
                    min={0}
                    max={10000}
                    value={form.sortOrder}
                    onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-xl border border-border bg-page px-3 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-border accent-brand"
                />
                Visible on customer website
              </label>

              <label className="flex items-start gap-2 rounded-xl border border-border bg-subtle/60 p-3 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={form.ownershipConfirmed}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, ownershipConfirmed: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-border accent-brand"
                />
                <span>
                  I confirm this is an authentic, verified MFC-owned photograph (no
                  AI-generated, stock, catering, sweets, or bakery imagery).
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex h-10 items-center rounded-xl border border-border bg-card px-4 text-xs font-semibold text-ink hover:bg-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex h-10 items-center rounded-xl bg-brand px-5 text-xs font-bold text-white shadow-xs transition hover:opacity-90 disabled:opacity-60"
                >
                  {saving ? "Saving…" : editing ? "Save Changes" : "Publish Photo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
