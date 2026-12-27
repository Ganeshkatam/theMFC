"use client";

import React, { useState } from "react";
import { MapPin, Pencil, Save, Settings, X } from "lucide-react";
import { apiFetch, type Branch } from "@/lib/api";

interface DeliverySettingsPanelProps {
  branches: Branch[];
  targetBranchIds: string[];
  canManageSettings: boolean;
  onSaved: () => Promise<void>;
  onNotify: (msg: string) => void;
}

interface BranchDraft {
  active: boolean;
  codEnabled: boolean;
  deliveryRadiusKm: string;
}

export function DeliverySettingsPanel({
  branches,
  targetBranchIds,
  canManageSettings,
  onSaved,
  onNotify,
}: DeliverySettingsPanelProps) {
  const visibleBranches = branches.filter((b) => targetBranchIds.includes(b.id));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, BranchDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  const getDraft = (b: Branch): BranchDraft => {
    return (
      drafts[b.id] ?? {
        active: b.active !== false,
        codEnabled: b.codEnabled !== false,
        deliveryRadiusKm:
          b.deliveryRadiusKm !== null && b.deliveryRadiusKm !== undefined
            ? String(b.deliveryRadiusKm)
            : "",
      }
    );
  };

  const startEdit = (b: Branch) => {
    setEditingId(b.id);
    setDrafts((prev) => ({
      ...prev,
      [b.id]: {
        active: b.active !== false,
        codEnabled: b.codEnabled !== false,
        deliveryRadiusKm:
          b.deliveryRadiusKm !== null && b.deliveryRadiusKm !== undefined
            ? String(b.deliveryRadiusKm)
            : "",
      },
    }));
    setErrorById((prev) => ({ ...prev, [b.id]: "" }));
  };

  const cancelEdit = (id: string) => {
    setEditingId((cur) => (cur === id ? null : cur));
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setErrorById((prev) => ({ ...prev, [id]: "" }));
  };

  const patchDraft = (b: Branch, partial: Partial<BranchDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [b.id]: { ...getDraft(b), ...partial },
    }));
    setErrorById((prev) => ({ ...prev, [b.id]: "" }));
  };

  const saveBranch = async (b: Branch) => {
    const draft = getDraft(b);
    const rawRadius = draft.deliveryRadiusKm.trim();
    let deliveryRadiusKm: number | null = null;
    if (rawRadius !== "") {
      const parsed = Number(rawRadius);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 200) {
        setErrorById((prev) => ({
          ...prev,
          [b.id]: "Delivery radius must be between 0 (exclusive) and 200 km.",
        }));
        return;
      }
      deliveryRadiusKm = parsed;
    }

    setSavingId(b.id);
    setErrorById((prev) => ({ ...prev, [b.id]: "" }));
    try {
      await apiFetch("/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: b.id,
          active: draft.active,
          codEnabled: draft.codEnabled,
          deliveryRadiusKm,
        }),
      });
      await onSaved();
      setEditingId((cur) => (cur === b.id ? null : cur));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[b.id];
        return next;
      });
      onNotify(`Delivery settings saved for ${b.shortName || b.name}.`);
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [b.id]: err instanceof Error ? err.message : "Could not save delivery settings.",
      }));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-white p-5 shadow-[0_1px_6px_rgba(28,31,38,0.03)]">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
          <Settings className="h-4 w-4" aria-hidden={true} />
        </span>
        <div>
          <h2 className="text-base font-bold tracking-tight text-ink">
            Branch Delivery Settings
          </h2>
          <p className="text-xs text-muted">
            Live branch configuration controlling delivery radius, Cash on Delivery, and active status.
          </p>
        </div>
      </div>

      {visibleBranches.length === 0 ? (
        <p className="mt-6 text-xs text-muted">No permitted branches available.</p>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {visibleBranches.map((b) => {
            const isEditing = editingId === b.id;
            const draft = getDraft(b);
            const saving = savingId === b.id;
            const errMsg = errorById[b.id];

            return (
              <div
                key={b.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-subtle/40 p-4"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2 border-b border-border/80 pb-3">
                    <div>
                      <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                        <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                        {b.shortName || b.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">{b.hoursSummary}</p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        b.active !== false
                          ? "bg-[#EAF6EE] text-success"
                          : "bg-subtle text-muted"
                      }`}
                    >
                      {b.active !== false ? "Active" : "Inactive"}
                    </span>
                  </div>

                  {errMsg && (
                    <div className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs font-medium text-[#991B1B]">
                      {errMsg}
                    </div>
                  )}

                  {!isEditing ? (
                    <dl className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl border border-border bg-white px-3 py-2.5">
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Orders
                        </dt>
                        <dd className="mt-0.5 font-semibold text-ink">
                          {b.active !== false ? "Accepting orders" : "Paused"}
                        </dd>
                      </div>
                      <div className="rounded-xl border border-border bg-white px-3 py-2.5">
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Cash on Delivery
                        </dt>
                        <dd className="mt-0.5 font-semibold text-ink">
                          {b.codEnabled !== false ? "Enabled" : "Disabled"}
                        </dd>
                      </div>
                      <div className="col-span-2 rounded-xl border border-border bg-white px-3 py-2.5">
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Delivery Radius
                        </dt>
                        <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                          {b.deliveryRadiusKm !== null && b.deliveryRadiusKm !== undefined
                            ? `${b.deliveryRadiusKm} km`
                            : "Unset (global rule applies)"}
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 text-xs font-medium text-ink">
                          <input
                            type="checkbox"
                            disabled={saving}
                            checked={draft.active}
                            onChange={(e) => patchDraft(b, { active: e.target.checked })}
                            className="h-4 w-4 accent-brand"
                          />
                          Branch accepting orders
                        </label>

                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 text-xs font-medium text-ink">
                          <input
                            type="checkbox"
                            disabled={saving}
                            checked={draft.codEnabled}
                            onChange={(e) => patchDraft(b, { codEnabled: e.target.checked })}
                            className="h-4 w-4 accent-brand"
                          />
                          Cash on Delivery (COD)
                        </label>
                      </div>

                      <label className="block text-xs">
                        <span className="font-semibold text-ink">Delivery radius (km)</span>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="200"
                          disabled={saving}
                          placeholder="Unset (global rule applies)"
                          value={draft.deliveryRadiusKm}
                          onChange={(e) =>
                            patchDraft(b, { deliveryRadiusKm: e.target.value })
                          }
                          className="mt-1 w-full rounded-xl border border-border bg-white px-3.5 py-2 text-sm tabular-nums text-ink outline-none focus:border-brand disabled:opacity-60"
                        />
                      </label>
                    </>
                  )}
                </div>

                {canManageSettings && (
                  <div className="mt-4 flex justify-end gap-2 border-t border-border/70 pt-3">
                    {!isEditing ? (
                      <button
                        type="button"
                        onClick={() => startEdit(b)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit Settings
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => cancelEdit(b.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void saveBranch(b)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                          {saving ? "Saving…" : "Save Settings"}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
