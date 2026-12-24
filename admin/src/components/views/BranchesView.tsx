"use client";

import React, { useState } from "react";
import { Building2, Pencil, Save, Upload, X } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { SurfaceCard, WidgetHeader } from "@/components/ui/SurfaceCard";
import { apiFetch, Branch } from "@/lib/api";

export function BranchesView() {
  const { user, branches, refreshBranches, setStatusMsg } = useAdmin();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hoursDraft, setHoursDraft] = useState("");
  const [verifiedDraft, setVerifiedDraft] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState("");
  const [activeDraft, setActiveDraft] = useState(true);
  const [codEnabledDraft, setCodEnabledDraft] = useState(true);
  const [radiusDraft, setRadiusDraft] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  const visibleBranches =
    user.role === "manager" && user.branchId
      ? branches.filter((b) => b.id === user.branchId)
      : branches;

  const startEdit = (b: Branch) => {
    setEditingId(b.id);
    setHoursDraft(b.hoursSummary);
    setVerifiedDraft(b.isHoursVerified);
    setImageUrlDraft(b.imageUrl || "");
    setActiveDraft(b.active !== false);
    setCodEnabledDraft(b.codEnabled !== false);
    setRadiusDraft(
      b.deliveryRadiusKm !== null && b.deliveryRadiusKm !== undefined
        ? String(b.deliveryRadiusKm)
        : ""
    );
  };

  const uploadBranchImage = async (file: File) => {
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
      setImageUrlDraft(data.url);
      setStatusMsg("Branch image uploaded.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingImage(false);
    }
  };

  const saveBranch = async (id: string) => {
    const rawRadius = radiusDraft.trim();
    let deliveryRadiusKm: number | null = null;
    if (rawRadius !== "") {
      const parsed = Number(rawRadius);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 200) {
        setStatusMsg("Delivery radius must be between 0 (exclusive) and 200 km.");
        return;
      }
      deliveryRadiusKm = parsed;
    }
    try {
      await apiFetch("/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          hoursSummary: hoursDraft,
          isHoursVerified: verifiedDraft,
          imageUrl: imageUrlDraft.trim(),
          active: activeDraft,
          codEnabled: codEnabledDraft,
          deliveryRadiusKm,
        }),
      });
      await refreshBranches();
      setEditingId(null);
      setStatusMsg("Branch updated.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update branch.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight text-ink">Branches</h1>
        <p className="text-sm text-muted">
          Manage branch photos, operating hours, and verification status.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visibleBranches.map((b) => {
          const isEditing = editingId === b.id;
          const previewUrl = isEditing ? imageUrlDraft.trim() : b.imageUrl;

          return (
            <SurfaceCard key={b.id}>
              <div className="relative mb-4 aspect-[16/9] overflow-hidden rounded-2xl border border-border bg-subtle/60">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={`${b.shortName} branch`}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-muted">
                    <Building2 className="h-7 w-7 text-brand/60" aria-hidden="true" />
                    <span className="text-[11px] font-medium">
                      Using default storefront visual
                    </span>
                  </div>
                )}
              </div>

              <WidgetHeader
                title={b.shortName}
                subtitle={b.name}
                action={
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      b.isHoursVerified
                        ? "bg-[#EAF6EE] text-success"
                        : "bg-[#FDF3E7] text-warning"
                    }`}
                  >
                    {b.isHoursVerified ? "Hours Verified" : "Unverified"}
                  </span>
                }
              />

              {isEditing ? (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">
                      Branch Image URL
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={imageUrlDraft}
                        onChange={(e) => setImageUrlDraft(e.target.value)}
                        placeholder="Leave blank for default storefront image"
                        className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink outline-none focus:border-brand"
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
                            if (f) void uploadBranchImage(f);
                            e.currentTarget.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">
                      Operating Hours Summary
                    </label>
                    <input
                      type="text"
                      value={hoursDraft}
                      onChange={(e) => setHoursDraft(e.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={verifiedDraft}
                      onChange={(e) => setVerifiedDraft(e.target.checked)}
                      className="h-4 w-4 accent-brand"
                    />
                    Hours verified on-site
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={activeDraft}
                        onChange={(e) => setActiveDraft(e.target.checked)}
                        className="h-4 w-4 accent-brand"
                      />
                      Branch active
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={codEnabledDraft}
                        onChange={(e) => setCodEnabledDraft(e.target.checked)}
                        className="h-4 w-4 accent-brand"
                      />
                      COD enabled
                    </label>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">
                      Delivery Radius (km, optional)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="200"
                      value={radiusDraft}
                      onChange={(e) => setRadiusDraft(e.target.value)}
                      placeholder="Default system radius"
                      className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => void saveBranch(b.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-subtle/70 p-3.5 text-xs">
                    <p className="font-semibold text-muted">Operating Hours</p>
                    <p className="mt-0.5 font-medium text-ink">{b.hoursSummary}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          b.active === false
                            ? "bg-[#FCECED] text-error"
                            : "bg-[#EAF6EE] text-success"
                        }`}
                      >
                        {b.active === false ? "Inactive" : "Active"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          b.codEnabled === false
                            ? "bg-[#FDF3E7] text-warning"
                            : "bg-card text-ink"
                        }`}
                      >
                        {b.codEnabled === false ? "COD Off" : "COD On"}
                      </span>
                      {b.deliveryRadiusKm != null && (
                        <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-semibold text-ink">
                          Radius: {b.deliveryRadiusKm} km
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => startEdit(b)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-ink transition hover:bg-subtle"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit Branch
                  </button>
                </div>
              )}
            </SurfaceCard>
          );
        })}
      </div>
    </div>
  );
}
