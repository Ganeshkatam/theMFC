"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, MapPin, Minus, Pencil, Plus, Save, X } from "lucide-react";
import {
  apiFetch,
  type AdminItemBranchIdentity,
  type AdminItemBranchVariantIdentity,
} from "@/lib/api";

interface BranchInventorySectionProps {
  itemId: string;
  itemName: string;
  globalAvailable: boolean;
  branches: AdminItemBranchIdentity[];
  onBranchUpdated: (branchId: string, updated: Partial<AdminItemBranchIdentity>) => void;
  onStatusMessage: (msg: string) => void;
}

interface BranchDraft {
  visible: boolean;
  available: boolean;
  trackStock: boolean;
  stockQty: string;
  lowStockThreshold: string;
  reason: string;
}

interface VariantDraft {
  available: boolean;
  trackStock: boolean;
  stockQty: string;
  lowStockThreshold: string;
}

export function BranchInventorySection({
  itemId,
  itemName,
  globalAvailable,
  branches,
  onBranchUpdated,
  onStatusMessage,
}: BranchInventorySectionProps) {
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [draft, setDraft] = useState<BranchDraft | null>(null);
  const [variantDrafts, setVariantDrafts] = useState<Record<number, VariantDraft>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const startEdit = (b: AdminItemBranchIdentity) => {
    setError("");
    setEditingBranchId(b.branchId);
    const hasStock = b.stockQty !== null && b.stockQty !== undefined;
    setDraft({
      visible: b.visible,
      available: b.branchAvailableOverride !== undefined && b.branchAvailableOverride !== null
        ? b.branchAvailableOverride
        : true,
      trackStock: hasStock,
      stockQty: hasStock ? String(b.stockQty) : "0",
      lowStockThreshold: String(b.lowStockThreshold ?? 5),
      reason: "",
    });
    const vMap: Record<number, VariantDraft> = {};
    for (const v of b.variants || []) {
      const vHasStock = v.stockQty !== null && v.stockQty !== undefined;
      vMap[v.id] = {
        available:
          v.branchAvailableOverride !== undefined && v.branchAvailableOverride !== null
            ? v.branchAvailableOverride
            : true,
        trackStock: vHasStock,
        stockQty: vHasStock ? String(v.stockQty) : "0",
        lowStockThreshold: String(v.lowStockThreshold ?? 5),
      };
    }
    setVariantDrafts(vMap);
  };

  const cancelEdit = () => {
    setEditingBranchId(null);
    setDraft(null);
    setVariantDrafts({});
    setError("");
  };

  const adjustDraftQty = (delta: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const cur = Math.max(0, Math.floor(Number(prev.stockQty) || 0));
      return { ...prev, trackStock: true, stockQty: String(Math.max(0, cur + delta)) };
    });
  };

  const saveBranch = async (b: AdminItemBranchIdentity) => {
    if (!draft) return;
    setError("");

    let parsedStockQty: number | null = null;
    if (draft.trackStock) {
      const n = Number(draft.stockQty);
      if (!Number.isInteger(n) || n < 0 || n > 100000) {
        setError("Stock quantity must be a whole number between 0 and 100,000.");
        return;
      }
      parsedStockQty = n;
    }

    const parsedThreshold = Number(draft.lowStockThreshold);
    if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 10000) {
      setError("Low-stock alert must be a whole number between 0 and 10,000.");
      return;
    }

    // Validate variant drafts before sending any writes
    const changedVariants: Array<{
      variant: AdminItemBranchVariantIdentity;
      available: boolean | null;
      stockQty: number | null;
      lowStockThreshold: number;
    }> = [];
    for (const v of b.variants || []) {
      const vd = variantDrafts[v.id];
      if (!vd) continue;
      let vStock: number | null = null;
      if (vd.trackStock) {
        const vn = Number(vd.stockQty);
        if (!Number.isInteger(vn) || vn < 0 || vn > 100000) {
          setError(`${v.label}: stock quantity must be a whole number (0–100,000).`);
          return;
        }
        vStock = vn;
      }
      const vt = Number(vd.lowStockThreshold);
      if (!Number.isInteger(vt) || vt < 0 || vt > 10000) {
        setError(`${v.label}: low-stock alert must be a whole number (0–10,000).`);
        return;
      }
      const prevAvail = v.branchAvailableOverride ?? true;
      const prevStock = v.stockQty ?? null;
      const prevThresh = v.lowStockThreshold ?? 5;
      if (vd.available !== prevAvail || vStock !== prevStock || vt !== prevThresh) {
        changedVariants.push({
          variant: v,
          available: vd.available,
          stockQty: vStock,
          lowStockThreshold: vt,
        });
      }
    }

    setSaving(true);
    try {
      const itemRes = await apiFetch<{
        override: {
          visible: boolean;
          available: boolean | null;
          stockQty: number | null;
          lowStockThreshold: number;
          overrideRate: number | null;
        };
        item?: { available?: boolean; rate?: number | null };
      }>(
        `/admin/v1/branches/${encodeURIComponent(b.branchId)}/catalogue/items/${encodeURIComponent(itemId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visible: draft.visible,
            available: draft.available,
            stockQty: parsedStockQty,
            lowStockThreshold: parsedThreshold,
            ...(draft.reason.trim() ? { reason: draft.reason.trim() } : {}),
          }),
        }
      );

      let nextVariants = b.variants ? [...b.variants] : undefined;
      for (const cv of changedVariants) {
        const vRes = await apiFetch<{
          override: {
            available: boolean | null;
            stockQty: number | null;
            lowStockThreshold: number;
          };
        }>(
          `/admin/v1/branches/${encodeURIComponent(b.branchId)}/catalogue/variants/${cv.variant.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              available: cv.available,
              stockQty: cv.stockQty,
              lowStockThreshold: cv.lowStockThreshold,
              ...(draft.reason.trim() ? { reason: draft.reason.trim() } : {}),
            }),
          }
        );
        if (nextVariants) {
          nextVariants = nextVariants.map((nv) =>
            nv.id === cv.variant.id
              ? {
                  ...nv,
                  branchAvailableOverride: vRes.override.available,
                  stockQty: vRes.override.stockQty,
                  lowStockThreshold: vRes.override.lowStockThreshold,
                  available:
                    Boolean(itemRes.item?.available ?? globalAvailable) &&
                    (vRes.override.available !== false) &&
                    (vRes.override.stockQty === null || vRes.override.stockQty > 0),
                }
              : nv
          );
        }
      }

      const effAvail =
        globalAvailable &&
        itemRes.override.visible &&
        itemRes.override.available !== false &&
        (itemRes.override.stockQty === null || itemRes.override.stockQty > 0);

      onBranchUpdated(b.branchId, {
        visible: itemRes.override.visible,
        branchAvailableOverride: itemRes.override.available,
        stockQty: itemRes.override.stockQty,
        lowStockThreshold: itemRes.override.lowStockThreshold,
        available: itemRes.item?.available !== undefined ? Boolean(itemRes.item.available) : effAvail,
        ...(nextVariants ? { variants: nextVariants } : {}),
      });

      onStatusMessage(
        `Saved ${b.branchName} inventory for ${itemName}${!itemRes.override.visible ? " (Not sold here)" : itemRes.override.stockQty !== null ? ` (${itemRes.override.stockQty} left)` : ""}.`
      );
      cancelEdit();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save branch inventory.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-subtle/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-ink">Branch Assortment &amp; Stock</span>
          <p className="text-[11px] text-muted">
            Control which branches sell this item, availability, and daily stock counts.
          </p>
        </div>
        <Link
          href="/branch-pricing"
          className="shrink-0 text-[11px] font-semibold text-brand hover:underline"
        >
          Branch prices →
        </Link>
      </div>

      <div className="mt-3 space-y-2.5">
        {branches.map((b) => {
          const isEditing = editingBranchId === b.branchId && draft !== null;
          const isLow =
            b.visible &&
            b.stockQty !== null &&
            b.stockQty !== undefined &&
            b.stockQty > 0 &&
            b.stockQty <= (b.lowStockThreshold ?? 5);
          const isOut =
            b.visible &&
            (b.stockQty === 0 || !b.available);

          return (
            <div
              key={b.branchId}
              className="rounded-xl border border-border bg-card p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
                  <span className="text-xs font-semibold text-ink">{b.branchName}</span>
                  <span className="text-[11px] tabular-nums text-muted">
                    {b.rate !== null ? `₹${b.rate}` : "Unlisted"}
                  </span>
                </div>

                {!isEditing && (
                  <div className="flex items-center gap-2">
                    {!b.visible ? (
                      <span className="rounded-full border border-border bg-subtle px-2 py-0.5 text-[10px] font-semibold text-muted">
                        Not sold
                      </span>
                    ) : isOut ? (
                      <span className="rounded-full border border-[#F3C8CD] bg-[#FCECED] px-2 py-0.5 text-[10px] font-semibold text-[#991B1B]">
                        {b.stockQty === 0 ? "Out of stock (0)" : "Sold out"}
                      </span>
                    ) : isLow ? (
                      <span className="rounded-full border border-[#F6D5A8] bg-[#FFF4E5] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#9A4D00]">
                        Low stock · {b.stockQty} left
                      </span>
                    ) : b.stockQty !== null && b.stockQty !== undefined ? (
                      <span className="rounded-full border border-[#C9E7D4] bg-[#EAF6EE] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#14663B]">
                        {b.stockQty} left
                      </span>
                    ) : (
                      <span className="rounded-full border border-[#C9E7D4] bg-[#EAF6EE] px-2 py-0.5 text-[10px] font-semibold text-[#14663B]">
                        Sold · Unlimited
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => startEdit(b)}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:bg-subtle"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      Edit
                    </button>
                  </div>
                )}
              </div>

              {isEditing && draft && (
                <div className="mt-3 space-y-3 border-t border-border pt-3">
                  {/* Sold at branch toggle */}
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-ink">Sold at {b.branchName}</p>
                      <p className="text-[11px] text-muted">
                        Turn off if this branch does not carry this dish.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.visible}
                      aria-label={`Sold at ${b.branchName}`}
                      onClick={() => setDraft((d) => (d ? { ...d, visible: !d.visible } : d))}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        draft.visible ? "bg-brand" : "bg-border-strong"
                      }`}
                    >
                      <span
                        className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                          draft.visible ? "translate-x-4.5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Branch availability toggle */}
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-ink">In stock / Available</p>
                      <p className="text-[11px] text-muted">
                        Temporarily pause orders without removing from branch menu.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.available}
                      aria-label={`Available at ${b.branchName}`}
                      disabled={!draft.visible}
                      onClick={() => setDraft((d) => (d ? { ...d, available: !d.available } : d))}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        draft.available ? "bg-[#16A34A]" : "bg-border-strong"
                      }`}
                    >
                      <span
                        className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                          draft.available ? "translate-x-4.5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Numeric stock tracking */}
                  <div className="space-y-2 rounded-lg border border-border bg-subtle/40 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-ink">Track daily stock count</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={draft.trackStock}
                        aria-label={`Track stock count at ${b.branchName}`}
                        disabled={!draft.visible}
                        onClick={() =>
                          setDraft((d) => (d ? { ...d, trackStock: !d.trackStock } : d))
                        }
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-45 ${
                          draft.trackStock ? "bg-brand" : "bg-border-strong"
                        }`}
                      >
                        <span
                          className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                            draft.trackStock ? "translate-x-4.5" : "translate-x-0.5"
                          }`}
                        />
                      </button>
                    </div>

                    {draft.trackStock ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-muted">
                            Remaining Qty
                          </label>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => adjustDraftQty(-1)}
                              aria-label="Decrease stock by 1"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-white text-ink hover:bg-subtle"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <input
                              type="number"
                              min="0"
                              max="100000"
                              value={draft.stockQty}
                              onChange={(e) =>
                                setDraft((d) => (d ? { ...d, stockQty: e.target.value } : d))
                              }
                              className="h-8 w-full rounded-lg border border-border bg-white px-2 text-center text-xs font-semibold tabular-nums text-ink outline-none [appearance:textfield] focus:border-brand [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                            <button
                              type="button"
                              onClick={() => adjustDraftQty(1)}
                              aria-label="Increase stock by 1"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-white text-ink hover:bg-subtle"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustDraftQty(5)}
                              className="h-8 shrink-0 rounded-lg border border-border bg-white px-2 text-[11px] font-semibold tabular-nums text-ink hover:bg-subtle"
                            >
                              +5
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-muted">
                            Low-stock alert at
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="10000"
                            value={draft.lowStockThreshold}
                            onChange={(e) =>
                              setDraft((d) =>
                                d ? { ...d, lowStockThreshold: e.target.value } : d
                              )
                            }
                            className="h-8 w-full rounded-lg border border-border bg-white px-2.5 text-xs tabular-nums text-ink outline-none focus:border-brand"
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted">
                        Unlimited mode — orders will not decrement stock at {b.branchName}.
                      </p>
                    )}
                  </div>

                  {/* Variant-level branch inventory */}
                  {Array.isArray(b.variants) && b.variants.length > 0 && (
                    <div className="space-y-2 rounded-lg border border-border bg-white p-2.5">
                      <p className="text-[11px] font-semibold text-ink">
                        Variants at {b.branchName}
                      </p>
                      <div className="space-y-2">
                        {b.variants.map((v) => {
                          const vd = variantDrafts[v.id];
                          if (!vd) return null;
                          return (
                            <div
                              key={v.id}
                              className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 first:border-t-0 first:pt-0"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-ink">{v.label}</p>
                                <p className="text-[10px] tabular-nums text-muted">
                                  {v.effectiveRate !== null ? `₹${v.effectiveRate}` : "Unlisted"}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="inline-flex items-center gap-1 text-[11px] text-muted">
                                  <input
                                    type="checkbox"
                                    checked={vd.available}
                                    disabled={!draft.visible}
                                    onChange={(e) =>
                                      setVariantDrafts((prev) => ({
                                        ...prev,
                                        [v.id]: { ...vd, available: e.target.checked },
                                      }))
                                    }
                                    className="h-3.5 w-3.5 accent-[#16A34A]"
                                  />
                                  In stock
                                </label>
                                <label className="inline-flex items-center gap-1 text-[11px] text-muted">
                                  <input
                                    type="checkbox"
                                    checked={vd.trackStock}
                                    disabled={!draft.visible}
                                    onChange={(e) =>
                                      setVariantDrafts((prev) => ({
                                        ...prev,
                                        [v.id]: { ...vd, trackStock: e.target.checked },
                                      }))
                                    }
                                    className="h-3.5 w-3.5 accent-brand"
                                  />
                                  Qty
                                </label>
                                {vd.trackStock && (
                                  <input
                                    type="number"
                                    min="0"
                                    max="100000"
                                    value={vd.stockQty}
                                    disabled={!draft.visible}
                                    onChange={(e) =>
                                      setVariantDrafts((prev) => ({
                                        ...prev,
                                        [v.id]: { ...vd, stockQty: e.target.value },
                                      }))
                                    }
                                    className="h-7 w-16 rounded-md border border-border bg-white px-2 text-center text-xs tabular-nums text-ink outline-none focus:border-brand"
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <input
                    type="text"
                    maxLength={200}
                    value={draft.reason}
                    onChange={(e) => setDraft((d) => (d ? { ...d, reason: e.target.value } : d))}
                    placeholder="Optional note (e.g. Morning prep batch, discontinued)"
                    className="w-full rounded-lg border border-border bg-white px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
                  />

                  {error && (
                    <p role="alert" className="text-[11px] font-medium text-[#991B1B]">
                      {error}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={cancelEdit}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1 text-[11px] font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveBranch(b)}
                      className="inline-flex items-center gap-1 rounded-full bg-brand px-3.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-hover disabled:opacity-55"
                    >
                      {saving ? (
                        "Saving…"
                      ) : (
                        <>
                          <Save className="h-3 w-3" aria-hidden="true" />
                          Save {b.branchName}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {!isEditing && Array.isArray(b.variants) && b.variants.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {b.variants.map((v) => (
                    <span
                      key={v.id}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums ${
                        !b.visible || !v.available
                          ? "border-border bg-subtle text-muted line-through"
                          : "border-border bg-white text-ink"
                      }`}
                    >
                      {v.available && b.visible && (
                        <Check className="h-2.5 w-2.5 text-[#16A34A]" aria-hidden="true" />
                      )}
                      {v.shortLabel || v.label}
                      {v.stockQty !== null && v.stockQty !== undefined ? ` · ${v.stockQty}` : ""}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
