"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch, MenuItem } from "@/lib/api";

interface PromoEntry {
  promoRate: number;
  originalRate: number | null;
  label: string | null;
  active: boolean;
}

interface SignatureSpecialtiesConfig {
  visible: boolean;
  featuredItemId: string | null;
  specialtyItemIds: string[];
  promotionalPricing: Record<string, PromoEntry>;
}

interface SignaturesResponse {
  signatureSpecialties: SignatureSpecialtiesConfig;
  menuItems: MenuItem[];
  updatedAt: string;
}

export function SignaturesView() {
  const { setStatusMsg } = useAdmin();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);

  const [visible, setVisible] = useState(true);
  const [featuredItemId, setFeaturedItemId] = useState("");
  const [specialtyIds, setSpecialtyIds] = useState<string[]>([]);
  const [promos, setPromos] = useState<Record<string, PromoEntry>>({});
  const [addCandidateId, setAddCandidateId] = useState("");

  // Edit Dish Media & Description modal
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editImageUrl, setEditImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  // Edit Promo modal
  const [promoTarget, setPromoTarget] = useState<MenuItem | null>(null);
  const [promoRateInput, setPromoRateInput] = useState("");
  const [promoOrigInput, setPromoOrigInput] = useState("");
  const [promoLabelInput, setPromoLabelInput] = useState("");
  const [promoActive, setPromoActive] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<SignaturesResponse>("/admin/signature-specialties");
      setMenuItems(data.menuItems || []);
      const cfg = data.signatureSpecialties;
      setVisible(cfg.visible !== false);
      setFeaturedItemId(cfg.featuredItemId || "");
      setSpecialtyIds(cfg.specialtyItemIds || []);
      setPromos(cfg.promotionalPricing || {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load signature specialties.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!editingItem && !promoTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditingItem(null);
        setPromoTarget(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editingItem, promoTarget]);

  const itemById = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const m of menuItems) map.set(m.id, m);
    return map;
  }, [menuItems]);

  const availableOptions = useMemo(
    () =>
      menuItems.map((m) => ({
        value: m.id,
        label: `${m.name}${m.rate !== null ? ` (₹${m.rate})` : ""}${!m.available ? " · Sold Out" : ""}`,
      })),
    [menuItems]
  );

  const addableOptions = useMemo(
    () =>
      availableOptions.filter(
        (opt) => opt.value !== featuredItemId && !specialtyIds.includes(opt.value)
      ),
    [availableOptions, featuredItemId, specialtyIds]
  );

  const featuredItem = featuredItemId ? itemById.get(featuredItemId) ?? null : null;

  const moveItem = (idx: number, dir: -1 | 1) => {
    setSpecialtyIds((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeItem = (id: string) => {
    setSpecialtyIds((prev) => prev.filter((itemId) => itemId !== id));
  };

  const addSpecialty = () => {
    if (!addCandidateId) return;
    if (specialtyIds.includes(addCandidateId)) return;
    setSpecialtyIds((prev) => [...prev, addCandidateId]);
    setAddCandidateId("");
  };

  const saveConfiguration = async () => {
    setSaving(true);
    try {
      await apiFetch("/admin/signature-specialties", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visible,
          featuredItemId: featuredItemId || null,
          specialtyItemIds: specialtyIds,
          promotionalPricing: promos,
        }),
      });
      setStatusMsg("Signature Specialties saved and homepage cache refreshed.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to save signature specialties.");
    } finally {
      setSaving(false);
    }
  };

  const uploadProductImage = async (file: File) => {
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
      setEditImageUrl(data.url);
      setStatusMsg("Photograph uploaded.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingImage(false);
    }
  };

  const openDishEdit = (item: MenuItem) => {
    setEditingItem(item);
    setEditDescription(item.description || "");
    setEditImageUrl(item.imageUrl || "");
  };

  const saveDishMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    try {
      const res = await apiFetch<{ item: MenuItem }>("/menu", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingItem.id,
          description: editDescription.trim() || null,
          imageUrl: editImageUrl.trim(),
        }),
      });
      setMenuItems((prev) =>
        prev.map((m) => (m.id === editingItem.id ? { ...m, ...res.item } : m))
      );
      setEditingItem(null);
      setStatusMsg(`Updated photo & description for ${editingItem.name}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to update dish.");
    }
  };

  const openPromoEdit = (item: MenuItem) => {
    const existing = promos[item.id];
    setPromoTarget(item);
    setPromoRateInput(existing ? String(existing.promoRate) : item.rate !== null ? String(item.rate) : "");
    setPromoOrigInput(
      existing?.originalRate !== null && existing?.originalRate !== undefined
        ? String(existing.originalRate)
        : item.rate !== null
          ? String(item.rate)
          : ""
    );
    setPromoLabelInput(existing?.label || "");
    setPromoActive(existing ? existing.active : true);
  };

  const savePromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoTarget) return;
    const promoRate = Number(promoRateInput);
    if (!Number.isInteger(promoRate) || promoRate < 0) {
      setStatusMsg("Promotional price must be a whole number >= 0.");
      return;
    }
    const origTrimmed = promoOrigInput.trim();
    const originalRate = origTrimmed === "" ? null : Number(origTrimmed);
    if (originalRate !== null && (!Number.isInteger(originalRate) || originalRate < promoRate)) {
      setStatusMsg("Original price must be a whole number >= promotional price.");
      return;
    }
    setPromos((prev) => ({
      ...prev,
      [promoTarget.id]: {
        promoRate,
        originalRate,
        label: promoLabelInput.trim() || null,
        active: promoActive,
      },
    }));
    setPromoTarget(null);
    setStatusMsg("Promotional pricing staged. Click Save Changes to publish.");
  };

  const clearPromo = (id: string) => {
    setPromos((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setPromoTarget(null);
  };

  if (loading) {
    return (
      <SurfaceCard>
        <DashboardSkeleton lines={6} />
      </SurfaceCard>
    );
  }

  if (error) {
    return (
      <SurfaceCard>
        <DashboardErrorState message={error} onRetry={loadData} />
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Signature Specialties
          </h1>
          <p className="mt-1 text-xs text-muted">
            Control the homepage featured dish, specialty lineup, display order, photos, descriptions, and promotional pricing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition ${
              visible
                ? "border-[#D6EBD9] bg-[#EEF8F0] text-[#1F7A3E]"
                : "border-border bg-subtle text-muted"
            }`}
          >
            {visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            {visible ? "Visible on Homepage" : "Hidden on Homepage"}
          </button>

          <button
            type="button"
            onClick={() => void saveConfiguration()}
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-xs font-semibold text-white shadow-xs transition hover:bg-brand-hover disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>

      {/* Featured Dish Card */}
      <SurfaceCard>
        <WidgetHeader
          title="Featured Dish"
          subtitle="Displayed in the top burnt-terracotta spotlight on the homepage"
        />

        <div className="grid gap-5 md:grid-cols-12">
          <div className="md:col-span-5">
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Select Featured Dish
            </label>
            <CustomSelect
              variant="field"
              ariaLabel="Featured dish"
              value={featuredItemId}
              onChange={setFeaturedItemId}
              options={[
                { value: "", label: "Automatic (top featured available biryani)" },
                ...availableOptions,
              ]}
            />
            <p className="mt-2 text-[11px] text-muted">
              If the selected dish becomes sold out, the homepage automatically falls back to the next available featured dish.
            </p>
          </div>

          <div className="md:col-span-7">
            {featuredItem ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-subtle/50 p-4">
                <div className="flex items-center gap-3.5">
                  {featuredItem.imageUrl ? (
                    <img
                      src={featuredItem.imageUrl}
                      alt={featuredItem.name}
                      className="h-16 w-20 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-20 items-center justify-center rounded-xl bg-card text-muted">
                      <Sparkles className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-bold text-ink">{featuredItem.name}</p>
                    <p className="line-clamp-1 max-w-xs text-xs text-muted">
                      {featuredItem.description || "No description set"}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-brand tabular-nums">
                      {promos[featuredItem.id]?.active
                        ? `Promo ₹${promos[featuredItem.id].promoRate}${
                            promos[featuredItem.id].originalRate !== null
                              ? ` (was ₹${promos[featuredItem.id].originalRate})`
                              : ""
                          }`
                        : featuredItem.rate !== null
                          ? `₹${featuredItem.rate}`
                          : "In-store rate"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openDishEdit(featuredItem)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Photo &amp; Text
                  </button>
                  <button
                    type="button"
                    onClick={() => openPromoEdit(featuredItem)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    <Tag className="h-3.5 w-3.5" />
                    Promo Price
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center rounded-2xl border border-dashed border-border bg-subtle/40 px-5 py-6 text-xs text-muted">
                Using automatic spotlight selection. Choose a dish on the left to pin and customize it.
              </div>
            )}
          </div>
        </div>
      </SurfaceCard>

      {/* Specialty Lineup & Reordering */}
      <SurfaceCard>
        <WidgetHeader
          title="Specialty Dishes Lineup"
          subtitle="Add dishes, reorder their display position, edit photos/descriptions, or configure promotional pricing"
        />

        <div className="mb-5 flex flex-wrap items-center gap-2.5">
          <div className="min-w-[260px] flex-1">
            <CustomSelect
              variant="field"
              ariaLabel="Add specialty dish"
              value={addCandidateId}
              onChange={setAddCandidateId}
              options={[
                { value: "", label: "Choose a restaurant dish to add…" },
                ...addableOptions,
              ]}
            />
          </div>
          <button
            type="button"
            onClick={addSpecialty}
            disabled={!addCandidateId}
            className="inline-flex h-[42px] items-center gap-1.5 rounded-full bg-brand px-5 text-xs font-semibold text-white transition hover:bg-brand-hover disabled:opacity-45"
          >
            <Plus className="h-4 w-4" />
            Add Dish
          </button>
        </div>

        {specialtyIds.length === 0 ? (
          <DashboardEmptyState
            title="No pinned specialty dishes yet"
            description="When empty, the homepage displays available featured dishes automatically. Add dishes above to curate the exact order."
          />
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border">
            {specialtyIds.map((id, idx) => {
              const item = itemById.get(id);
              if (!item) return null;
              const promo = promos[id];
              return (
                <li
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-bold text-ink tabular-nums">
                      {idx + 1}
                    </span>
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-12 w-16 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="h-12 w-16 rounded-lg bg-subtle" />
                    )}
                    <div>
                      <p className="text-sm font-bold text-ink">
                        {item.name}
                        {!item.available && (
                          <span className="ml-2 rounded-full bg-[#FCECED] px-2 py-0.5 text-[10px] font-semibold text-error">
                            Sold Out (Hidden on Home)
                          </span>
                        )}
                      </p>
                      <p className="line-clamp-1 max-w-md text-xs text-muted">
                        {item.description || "No description"}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-brand tabular-nums">
                        {promo?.active
                          ? `Promo ₹${promo.promoRate}${
                              promo.originalRate !== null ? ` (was ₹${promo.originalRate})` : ""
                            }${promo.label ? ` · ${promo.label}` : ""}`
                          : item.rate !== null
                            ? `₹${item.rate}`
                            : "In-store rate"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move ${item.name} up`}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-ink hover:bg-subtle disabled:opacity-35"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === specialtyIds.length - 1}
                      aria-label={`Move ${item.name} down`}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-ink hover:bg-subtle disabled:opacity-35"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDishEdit(item)}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card px-3 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <Pencil className="h-3 w-3" />
                      Photo &amp; Text
                    </button>
                    <button
                      type="button"
                      onClick={() => openPromoEdit(item)}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card px-3 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <Tag className="h-3 w-3" />
                      Promo
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(id)}
                      aria-label={`Remove ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-error hover:bg-[#FCECED]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SurfaceCard>

      {/* Modal: Update Photograph & Description */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={() => setEditingItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Edit ${editingItem.name}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-ink">{editingItem.name}</h2>
                <p className="text-xs text-muted">Update dish photograph and description.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={saveDishMedia} className="space-y-4 px-6 py-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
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
                    value={editImageUrl}
                    onChange={(e) => setEditImageUrl(e.target.value)}
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                  <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 py-2 text-xs font-semibold text-ink hover:bg-brand-soft hover:text-brand">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingImage ? "…" : "Upload"}
                    <input
                      type="file"
                      accept="image/webp,image/png,image/jpeg"
                      disabled={uploadingImage}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadProductImage(f);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  Save Media
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Configure Promotional Pricing */}
      {promoTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          onClick={() => setPromoTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Promotional pricing for ${promoTarget.name}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-ink">Promotional Pricing</h2>
                <p className="text-xs text-muted">{promoTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setPromoTarget(null)}
                className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={savePromo} className="space-y-4 px-6 py-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Promo Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={promoRateInput}
                    onChange={(e) => setPromoRateInput(e.target.value)}
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Original Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Optional"
                    value={promoOrigInput}
                    onChange={(e) => setPromoOrigInput(e.target.value)}
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
                  Offer Badge Label (optional)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="Auto: Save ₹X"
                  value={promoLabelInput}
                  onChange={(e) => setPromoLabelInput(e.target.value)}
                  className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={promoActive}
                  onChange={(e) => setPromoActive(e.target.checked)}
                />
                Promotion active on homepage
              </label>

              <div className="flex items-center justify-between border-t border-border pt-4">
                {promos[promoTarget.id] ? (
                  <button
                    type="button"
                    onClick={() => clearPromo(promoTarget.id)}
                    className="text-xs font-semibold text-error hover:underline"
                  >
                    Remove Promo
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPromoTarget(null)}
                    className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                  >
                    Apply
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
