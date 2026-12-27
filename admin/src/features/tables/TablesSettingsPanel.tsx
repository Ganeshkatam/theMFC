"use client";

import React, { useState } from "react";
import { MapPin, Save, Settings } from "lucide-react";
import { apiFetch, type Branch } from "@/lib/api";

interface TablesSettingsPanelProps {
  branches: Branch[];
  targetBranchIds: string[];
  canManage: boolean;
  onSaved: () => Promise<void>;
  onNotify: (msg: string) => void;
}

interface BranchDraft {
  active: boolean;
  hoursSummary: string;
  isHoursVerified: boolean;
}

export function TablesSettingsPanel({
  branches,
  targetBranchIds,
  canManage,
  onSaved,
  onNotify,
}: TablesSettingsPanelProps) {
  const visible = branches.filter((b) => targetBranchIds.includes(b.id));
  const [drafts, setDrafts] = useState<Record<string, BranchDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  const getDraft = (b: Branch): BranchDraft =>
    drafts[b.id] ?? {
      active: b.active !== false,
      hoursSummary: b.hoursSummary,
      isHoursVerified: b.isHoursVerified,
    };

  const patch = (b: Branch, next: Partial<BranchDraft>) => {
    setDrafts((prev) => ({ ...prev, [b.id]: { ...getDraft(b), ...next } }));
    setErrorById((prev) => ({ ...prev, [b.id]: "" }));
  };

  const save = async (b: Branch) => {
    const draft = getDraft(b);
    setSavingId(b.id);
    setErrorById((prev) => ({ ...prev, [b.id]: "" }));
    try {
      await apiFetch("/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: b.id,
          active: draft.active,
          hoursSummary: draft.hoursSummary,
          isHoursVerified: draft.isHoursVerified,
        }),
      });
      await onSaved();
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[b.id];
        return copy;
      });
      onNotify(`Updated branch dine-in settings for ${b.shortName || b.name}.`);
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [b.id]: err instanceof Error ? err.message : "Could not save settings.",
      }));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-[0_1px_6px_rgba(28,31,38,0.03)] sm:p-5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
          <Settings className="h-4 w-4" aria-hidden={true} />
        </span>
        <div>
          <h2 className="text-base font-bold tracking-tight text-ink">
            Branch Dine-In Settings
          </h2>
          <p className="text-xs text-muted">
            Manage branch active status and verified operating hours governing dine-in service and reservations.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {visible.map((b) => {
          const draft = getDraft(b);
          const dirty = Boolean(drafts[b.id]);
          const saving = savingId === b.id;
          return (
            <div
              key={b.id}
              className="flex flex-col justify-between rounded-2xl border border-border bg-[#FCF9F6] p-4"
            >
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-border/80 pb-2.5">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                    <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    {b.shortName || b.name}
                  </p>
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

                {errorById[b.id] && (
                  <p className="rounded-xl bg-[#FCECED] px-3 py-2 text-[#991B1B]">
                    {errorById[b.id]}
                  </p>
                )}

                <label className="block">
                  <span className="font-semibold text-ink">Operating Hours</span>
                  <input
                    disabled={!canManage || saving}
                    value={draft.hoursSummary}
                    onChange={(e) => patch(b, { hoursSummary: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand disabled:opacity-60"
                  />
                </label>

                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 font-medium text-ink">
                    <input
                      type="checkbox"
                      disabled={!canManage || saving}
                      checked={draft.active}
                      onChange={(e) => patch(b, { active: e.target.checked })}
                      className="h-4 w-4 accent-brand"
                    />
                    Accepting bookings
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 font-medium text-ink">
                    <input
                      type="checkbox"
                      disabled={!canManage || saving}
                      checked={draft.isHoursVerified}
                      onChange={(e) => patch(b, { isHoursVerified: e.target.checked })}
                      className="h-4 w-4 accent-brand"
                    />
                    Hours verified
                  </label>
                </div>
              </div>

              {canManage && (
                <div className="mt-4 flex justify-end border-t border-border/70 pt-3">
                  <button
                    type="button"
                    disabled={saving || !dirty}
                    onClick={() => void save(b)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover disabled:opacity-45"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden={true} />
                    {saving ? "Saving…" : "Save Settings"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-xl border border-border/80 bg-page/60 px-4 py-3 text-[11px] text-muted">
        <strong className="text-ink">System Reservation Rules (Server-Enforced):</strong>{" "}
        Booking window 30–240 min (default 90 min), up to 20 guests, up to 90 days in advance.
        Overlapping bookings on the same table are prevented at the PostgreSQL level via{" "}
        <code className="rounded bg-white px-1 py-0.5 text-[10px]">btree_gist</code> exclusion constraints.
      </div>
    </section>
  );
}
