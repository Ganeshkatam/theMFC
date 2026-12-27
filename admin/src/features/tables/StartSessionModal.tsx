"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { apiFetch, type Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import type { DineInSession, DiningTable } from "./tableTypes";

interface StartSessionModalProps {
  open: boolean;
  onClose: () => void;
  preselectedTable: DiningTable | null;
  tables: DiningTable[];
  openSessions: DineInSession[];
  branches: Branch[];
  isAllBranchesView: boolean;
  onStarted: (session: DineInSession) => void;
  onNotify: (msg: string) => void;
}

export function StartSessionModal({
  open,
  onClose,
  preselectedTable,
  tables,
  openSessions,
  branches,
  isAllBranchesView,
  onStarted,
  onNotify,
}: StartSessionModalProps) {
  const [selectedKey, setSelectedKey] = useState("");
  const [guestCount, setGuestCount] = useState("2");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const freeTables = useMemo(() => {
    const busyKeys = new Set(
      openSessions.filter((s) => s.status === "OPEN").map((s) => `${s.branchId}:${s.tableId}`)
    );
    return tables.filter(
      (t) => t.active && t.available && !busyKeys.has(`${t.branchId}:${t.id}`)
    );
  }, [tables, openSessions]);

  useEffect(() => {
    if (!open) return;
    setError("");
    setNotes("");
    if (preselectedTable) {
      setSelectedKey(`${preselectedTable.branchId}:${preselectedTable.id}`);
      setGuestCount(String(Math.min(4, preselectedTable.capacity)));
    } else if (freeTables.length > 0) {
      setSelectedKey(`${freeTables[0].branchId}:${freeTables[0].id}`);
      setGuestCount(String(Math.min(4, freeTables[0].capacity)));
    } else {
      setSelectedKey("");
      setGuestCount("2");
    }
  }, [open, preselectedTable, freeTables]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const chosenTable =
    freeTables.find((t) => `${t.branchId}:${t.id}` === selectedKey) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !chosenTable) return;
    const count = Number(guestCount);
    if (!Number.isInteger(count) || count < 1 || count > chosenTable.capacity) {
      setError(`Guest count must be between 1 and ${chosenTable.capacity}.`);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await apiFetch<{ session: DineInSession }>(
        `/admin/v1/branches/${encodeURIComponent(chosenTable.branchId)}/dine-in-sessions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tableId: chosenTable.id,
            guestCount: count,
            notes: notes.trim() || undefined,
          }),
        }
      );
      onClose();
      onNotify(`Opened session for ${chosenTable.tableCode}.`);
      onStarted({
        ...res.session,
        branchId: res.session.branchId || chosenTable.branchId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open session.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-session-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 id="start-session-title" className="text-lg font-bold text-ink">
              Start Dine-In Session
            </h2>
            <p className="text-xs text-muted">
              Only available tables without an active session are listed.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        {freeTables.length === 0 ? (
          <p className="mt-5 text-center text-xs text-muted">
            No free tables available right now. Close an open session or mark a table in service.
          </p>
        ) : (
          <div className="mt-4 space-y-3 text-xs">
            <label className="block">
              <span className="font-semibold text-ink">Table *</span>
              <select
                required
                value={selectedKey}
                onChange={(e) => {
                  setSelectedKey(e.target.value);
                  const next = freeTables.find(
                    (t) => `${t.branchId}:${t.id}` === e.target.value
                  );
                  if (next) setGuestCount(String(Math.min(Number(guestCount) || 2, next.capacity)));
                }}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              >
                {freeTables.map((t) => (
                  <option key={`${t.branchId}:${t.id}`} value={`${t.branchId}:${t.id}`}>
                    {t.tableCode} — {t.label} ({t.capacity} seats)
                    {isAllBranchesView ? ` · ${getBranchLabel(branches, t.branchId)}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-semibold text-ink">
                Guest Count *{" "}
                {chosenTable && (
                  <span className="font-normal text-muted">(max {chosenTable.capacity})</span>
                )}
              </span>
              <input
                required
                type="number"
                min={1}
                max={chosenTable?.capacity || 50}
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm tabular-nums text-ink outline-none focus:border-brand"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-ink">Notes (optional)</span>
              <input
                maxLength={500}
                placeholder="e.g. Walk-in family"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              />
            </label>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-white px-5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Cancel
          </button>
          {freeTables.length > 0 && (
            <button
              type="submit"
              disabled={saving || !chosenTable}
              className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {saving ? "Starting…" : "Start Session"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
