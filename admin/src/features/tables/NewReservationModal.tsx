"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { apiFetch, type Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import type { AdminReservation, DiningTable } from "./tableTypes";

interface NewReservationModalProps {
  open: boolean;
  onClose: () => void;
  branches: Branch[];
  targetBranchIds: string[];
  singleBranchId: string;
  tables: DiningTable[];
  onCreated: (reservation: AdminReservation) => void;
  onNotify: (msg: string) => void;
}

function defaultStartLocal(): string {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function NewReservationModal({
  open,
  onClose,
  branches,
  targetBranchIds,
  singleBranchId,
  tables,
  onCreated,
  onNotify,
}: NewReservationModalProps) {
  const [branchId, setBranchId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestCount, setGuestCount] = useState("4");
  const [reservationStart, setReservationStart] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("90");
  const [tableId, setTableId] = useState("");
  const [status, setStatus] = useState<"CONFIRMED" | "PENDING">("CONFIRMED");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setBranchId(singleBranchId || targetBranchIds[0] || "");
    setGuestName("");
    setGuestPhone("");
    setGuestCount("4");
    setReservationStart(defaultStartLocal());
    setDurationMinutes("90");
    setTableId("");
    setStatus("CONFIRMED");
    setNotes("");
    setError("");
  }, [open, singleBranchId, targetBranchIds]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const effectiveBranchId = singleBranchId || branchId;
  const parsedGuests = Number(guestCount) || 1;
  const eligibleTables = useMemo(
    () =>
      tables.filter(
        (t) =>
          t.branchId === effectiveBranchId &&
          t.active &&
          t.capacity >= parsedGuests
      ),
    [tables, effectiveBranchId, parsedGuests]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!effectiveBranchId) {
      setError("Select a branch.");
      return;
    }
    const startDate = new Date(reservationStart);
    if (Number.isNaN(startDate.getTime())) {
      setError("Enter a valid date and time.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await apiFetch<{ reservation: AdminReservation }>(
        `/admin/v1/branches/${encodeURIComponent(effectiveBranchId)}/reservations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            guestName: guestName.trim(),
            guestPhone: guestPhone.trim() || undefined,
            guestCount: Number(guestCount),
            reservationStart: startDate.toISOString(),
            durationMinutes: Number(durationMinutes),
            tableId: tableId || undefined,
            status,
            notes: notes.trim() || undefined,
          }),
        }
      );
      onClose();
      onNotify("Reservation created.");
      onCreated({
        ...res.reservation,
        branchId: res.reservation.branchId || effectiveBranchId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create reservation.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-resv-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 id="new-resv-title" className="text-lg font-bold text-ink">
              New Reservation
            </h2>
            <p className="text-xs text-muted">
              Record a phone or walk-in booking with server overlap protection.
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

        <div className="mt-4 space-y-3 text-xs">
          {!singleBranchId && (
            <label className="block">
              <span className="font-semibold text-ink">Branch *</span>
              <select
                required
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setTableId("");
                }}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              >
                {targetBranchIds.map((bId) => (
                  <option key={bId} value={bId}>
                    {getBranchLabel(branches, bId)}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-semibold text-ink">Guest Name *</span>
              <input
                required
                minLength={2}
                placeholder="Full name"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-ink">Phone (optional)</span>
              <input
                placeholder="Mobile number"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-semibold text-ink">Guests *</span>
              <input
                required
                type="number"
                min={1}
                max={20}
                value={guestCount}
                onChange={(e) => {
                  setGuestCount(e.target.value);
                  setTableId("");
                }}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm tabular-nums text-ink outline-none focus:border-brand"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-ink">Duration</span>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="60">60 min</option>
                <option value="90">90 min</option>
                <option value="120">120 min</option>
                <option value="180">180 min</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="font-semibold text-ink">Date &amp; Time *</span>
            <input
              required
              type="datetime-local"
              value={reservationStart}
              onChange={(e) => setReservationStart(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-semibold text-ink">Table (optional)</span>
              <select
                value={tableId}
                onChange={(e) => setTableId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="">Assign later</option>
                {eligibleTables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tableCode} ({t.capacity} seats)
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-semibold text-ink">Initial Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "CONFIRMED" | "PENDING")}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="CONFIRMED">Confirmed</option>
                <option value="PENDING">Pending</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="font-semibold text-ink">Notes</span>
            <input
              maxLength={500}
              placeholder="e.g. Birthday table, high chair"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </label>
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-white px-5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {saving ? "Booking…" : "Create Reservation"}
          </button>
        </div>
      </form>
    </div>
  );
}
