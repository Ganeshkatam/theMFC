"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, CheckCircle2, Clock, Users } from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref } from "@/lib/safeRedirect";
import type { Branch } from "@/lib/types";

interface AvailableTable {
  id: string;
  tableCode: string;
  label: string;
  capacity: number;
}

interface ReservationRecord {
  id: string;
  referenceCode: string;
  branchId: string;
  branchName?: string;
  tableId: string | null;
  tableCode?: string;
  tableLabel?: string;
  dineInSessionId: string | null;
  guestCount: number;
  reservationStart: string;
  reservationEnd: string;
  status: string;
  notes: string | null;
  decisionReason: string | null;
  cancellationReason: string | null;
}

function defaultStartLocal(): string {
  const d = new Date(Date.now() + 2 * 60 * 60_000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusPillClass(status: string): string {
  switch (status) {
    case "CONFIRMED":
    case "CHECKED_IN":
    case "COMPLETED":
      return "bg-[#EAF6EE] text-[#14663b]";
    case "PENDING":
      return "bg-[#FDF3E7] text-[#9e5705]";
    case "REJECTED":
    case "CANCELLED":
    case "NO_SHOW":
      return "bg-[#FCECED] text-[#991B1B]";
    default:
      return "bg-surface text-grey";
  }
}

export function ReservationsClient({ branches }: { branches: Branch[] }) {
  const { customer, loading: authLoading, authedFetch } = useCustomerAuth();
  const [branchId, setBranchId] = useState(branches[0]?.id || "");
  const [startLocal, setStartLocal] = useState(defaultStartLocal);
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [guestCount, setGuestCount] = useState(4);
  const [selectedTableId, setSelectedTableId] = useState("");
  const [notes, setNotes] = useState("");

  const [checking, setChecking] = useState(false);
  const [availableTables, setAvailableTables] = useState<AvailableTable[] | null>(null);
  const [availabilityError, setAvailabilityError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdRef, setCreatedRef] = useState<string | null>(null);

  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [listLoading, setListLoading] = useState(false);

  const loadReservations = useCallback(async () => {
    if (!customer) {
      setReservations([]);
      return;
    }
    setListLoading(true);
    try {
      const res = await authedFetch("/customer/reservations");
      if (res.ok) {
        const data = (await res.json()) as { reservations?: ReservationRecord[] };
        setReservations(data.reservations || []);
      }
    } finally {
      setListLoading(false);
    }
  }, [authedFetch, customer]);

  useEffect(() => {
    if (!authLoading) void loadReservations();
  }, [authLoading, loadReservations]);

  const toIsoFromLocal = (val: string): string => {
    const parsed = new Date(val);
    return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
  };

  const handleCheckAvailability = async () => {
    setAvailabilityError("");
    setAvailableTables(null);
    setSelectedTableId("");
    const startIso = toIsoFromLocal(startLocal);
    if (!branchId || !startIso) {
      setAvailabilityError("Choose a branch and valid date/time.");
      return;
    }
    setChecking(true);
    try {
      const qs = new URLSearchParams({
        branchId,
        reservationStart: startIso,
        durationMinutes: String(durationMinutes),
        guestCount: String(guestCount),
      });
      const res = await fetch(`${getPublicApiBase()}/reservations/availability?${qs}`, {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        tables?: AvailableTable[];
        error?: string;
      };
      if (!res.ok) {
        setAvailabilityError(data.error || "Could not check availability.");
        return;
      }
      setAvailableTables(data.tables || []);
    } catch {
      setAvailabilityError("Network error while checking availability.");
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    setCreatedRef(null);
    if (!customer) {
      setSubmitError("Please sign in to submit your reservation.");
      return;
    }
    const startIso = toIsoFromLocal(startLocal);
    if (!startIso) {
      setSubmitError("Please enter a valid date and time.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await authedFetch("/customer/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          guestCount,
          reservationStart: startIso,
          durationMinutes,
          ...(selectedTableId ? { tableId: selectedTableId } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reservation?: ReservationRecord;
        error?: string;
      };
      if (!res.ok || !data.reservation) {
        setSubmitError(data.error || "Could not create reservation.");
        return;
      }
      setCreatedRef(data.reservation.referenceCode);
      setNotes("");
      setSelectedTableId("");
      setAvailableTables(null);
      await loadReservations();
    } catch {
      setSubmitError("Network error. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    try {
      const res = await authedFetch(`/customer/reservations/${encodeURIComponent(id)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelled by customer" }),
      });
      if (res.ok) await loadReservations();
    } catch {
      // Keep existing state on transient error
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-border-warm bg-[#FFF9F3] p-6 shadow-xs sm:p-8 lg:col-span-7"
      >
        <h2 className="font-serif text-2xl font-bold text-[#2D160B]">
          Request a Reservation
        </h2>

        {!authLoading && !customer && (
          <div className="rounded-xl border border-saffron/35 bg-white p-4 text-xs text-[#2D160B]">
            <p className="font-bold">Sign in required to confirm a booking</p>
            <p className="mt-1 text-grey">
              You can check table availability below, then sign in to submit your reservation request.
            </p>
            <div className="mt-3 flex gap-2">
              <Link
                href={buildAuthHref("/login", "/reservations")}
                className="rounded-full bg-saffron px-4 py-1.5 font-bold text-white hover:bg-saffron-deep"
              >
                Sign In
              </Link>
              <Link
                href={buildAuthHref("/register", "/reservations")}
                className="rounded-full border border-border-warm bg-white px-4 py-1.5 font-bold text-[#2D160B]"
              >
                Create Account
              </Link>
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="resv-branch" className="mb-1 block text-xs font-semibold text-[#2D160B]">
              Branch
            </label>
            <select
              id="resv-branch"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setAvailableTables(null);
                setSelectedTableId("");
              }}
              className="min-h-[44px] w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-[#2D160B] outline-none focus:border-saffron"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="resv-guests" className="mb-1 block text-xs font-semibold text-[#2D160B]">
              <Users className="mr-1 inline h-3.5 w-3.5 text-saffron" aria-hidden="true" />
              Guests
            </label>
            <input
              id="resv-guests"
              type="number"
              min={1}
              max={20}
              value={guestCount}
              onChange={(e) => {
                setGuestCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)));
                setAvailableTables(null);
              }}
              className="min-h-[44px] w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-[#2D160B] outline-none focus:border-saffron"
            />
          </div>

          <div>
            <label htmlFor="resv-start" className="mb-1 block text-xs font-semibold text-[#2D160B]">
              <Calendar className="mr-1 inline h-3.5 w-3.5 text-saffron" aria-hidden="true" />
              Date &amp; Time
            </label>
            <input
              id="resv-start"
              type="datetime-local"
              value={startLocal}
              onChange={(e) => {
                setStartLocal(e.target.value);
                setAvailableTables(null);
              }}
              className="min-h-[44px] w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-[#2D160B] outline-none focus:border-saffron"
            />
          </div>

          <div>
            <label htmlFor="resv-duration" className="mb-1 block text-xs font-semibold text-[#2D160B]">
              <Clock className="mr-1 inline h-3.5 w-3.5 text-saffron" aria-hidden="true" />
              Duration
            </label>
            <select
              id="resv-duration"
              value={durationMinutes}
              onChange={(e) => {
                setDurationMinutes(Number(e.target.value));
                setAvailableTables(null);
              }}
              className="min-h-[44px] w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-[#2D160B] outline-none focus:border-saffron"
            >
              <option value={60}>60 minutes</option>
              <option value={90}>90 minutes</option>
              <option value={120}>120 minutes</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCheckAvailability()}
          disabled={checking}
          className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-saffron bg-white px-5 text-xs font-bold text-saffron transition hover:bg-[#FDF1E4] disabled:opacity-50"
        >
          {checking ? "Checking…" : "Check Availability"}
        </button>

        {availabilityError && (
          <p className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] p-3 text-xs text-[#991B1B]">
            {availabilityError}
          </p>
        )}

        {availableTables !== null && (
          <div className="space-y-2 rounded-xl border border-border-warm bg-white p-4">
            <p className="text-xs font-bold text-[#2D160B]">
              {availableTables.length > 0
                ? `${availableTables.length} table(s) available (optional preference):`
                : "No tables match this window. You may still request a slot for staff review or pick another time."}
            </p>
            {availableTables.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTableId("")}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    selectedTableId === ""
                      ? "bg-[#2D160B] text-white"
                      : "border border-border-warm bg-white text-[#2D160B]"
                  }`}
                >
                  Any table
                </button>
                {availableTables.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTableId(t.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                      selectedTableId === t.id
                        ? "bg-saffron text-white"
                        : "border border-border-warm bg-white text-[#2D160B]"
                    }`}
                  >
                    {t.label} ({t.tableCode} · {t.capacity} seats)
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <label htmlFor="resv-notes" className="mb-1 block text-xs font-semibold text-[#2D160B]">
            Special Notes (optional)
          </label>
          <textarea
            id="resv-notes"
            rows={2}
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Birthday setup, high chair, quiet corner…"
            className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm text-[#2D160B] outline-none focus:border-saffron"
          />
        </div>

        {submitError && (
          <p role="alert" className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] p-3 text-xs text-[#991B1B]">
            {submitError}
          </p>
        )}

        {createdRef && (
          <div role="status" className="flex items-start gap-2.5 rounded-xl border border-[#C9E7D4] bg-[#EAF6EE] p-4 text-xs text-[#14663b]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">Reservation request submitted</p>
              <p className="mt-0.5">
                Reference: <span className="font-mono font-bold">{createdRef}</span>. Staff will confirm and assign your table shortly.
              </p>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !customer}
          className="inline-flex min-h-[46px] w-full items-center justify-center rounded-full bg-saffron px-6 text-sm font-bold text-white transition hover:bg-saffron-deep disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Submitting…" : "Submit Reservation Request"}
        </button>
      </form>

      <section className="space-y-4 lg:col-span-5">
        <h2 className="font-serif text-2xl font-bold text-[#2D160B]">
          Your Reservations
        </h2>

        {!customer ? (
          <p className="rounded-2xl border border-border-warm bg-white p-6 text-sm text-grey">
            Sign in to view and manage your table reservations.
          </p>
        ) : listLoading ? (
          <p className="rounded-2xl border border-border-warm bg-white p-6 text-sm text-grey">
            Loading reservations…
          </p>
        ) : reservations.length === 0 ? (
          <p className="rounded-2xl border border-border-warm bg-white p-6 text-sm text-grey">
            No reservations yet.
          </p>
        ) : (
          <div className="space-y-3">
            {reservations.map((r) => (
              <article
                key={r.id}
                className="rounded-2xl border border-border-warm bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#2D160B]">
                      {r.referenceCode}
                    </p>
                    <p className="text-sm font-semibold text-[#2D160B]">
                      {r.branchName || r.branchId} · {r.guestCount} guests
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusPillClass(r.status)}`}
                  >
                    {r.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-grey">
                  {new Date(r.reservationStart).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {r.tableCode ? ` · Table ${r.tableCode}` : ""}
                </p>
                {r.decisionReason && (
                  <p className="mt-1 text-xs text-grey">Note: {r.decisionReason}</p>
                )}
                {r.status === "CHECKED_IN" && r.dineInSessionId && (
                  <p className="mt-1.5 text-[11px] font-semibold text-[#14663b]">
                    Checked in — active dine-in session linked.
                  </p>
                )}
                {(r.status === "PENDING" || r.status === "CONFIRMED") && (
                  <button
                    type="button"
                    onClick={() => void handleCancel(r.id)}
                    className="mt-3 rounded-full border border-border-warm px-3 py-1 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FCECED]"
                  >
                    Cancel Reservation
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
