"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MapPin,
  MessageSquare,
  Users,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { useToast } from "@/components/feedback/ToastProvider";
import { getPublicApiBase } from "@/lib/env";
import {
  RESERVATION_DEFAULT_DURATION_MINUTES,
  RESERVATION_DURATION_OPTIONS,
  RESERVATION_MAX_GUESTS,
  RESERVATION_MIN_GUESTS,
  buildBranchTimeSlots,
  describeServerReservationOutcome,
  filterReservationBranches,
  getReservationDateBounds,
} from "@/lib/reservationSlots";
import { buildAuthHref } from "@/lib/safeRedirect";
import type { Branch } from "@/lib/types";

interface AvailableTable {
  id: string;
  tableCode: string;
  label: string;
  capacity: number;
}

interface CreatedReservationResult {
  id: string;
  referenceCode: string;
  status: string;
  branchId: string;
  branchName?: string;
  guestCount: number;
  reservationStart: string;
}

const GUEST_OPTIONS = Array.from(
  { length: RESERVATION_MAX_GUESTS - RESERVATION_MIN_GUESTS + 1 },
  (_, i) => RESERVATION_MIN_GUESTS + i
);

export function ReservationsClient({ branches }: { branches: Branch[] }) {
  const router = useRouter();
  const { customer, authedFetch } = useCustomerAuth();
  const toast = useToast();

  // Strictly enforce Thagarapuvalasa and Sangivalasa only
  const eligibleBranches = useMemo(
    () => filterReservationBranches(branches),
    [branches]
  );

  const dateBounds = useMemo(() => getReservationDateBounds(), []);

  const [branchId, setBranchId] = useState("");
  const [dateStr, setDateStr] = useState("");
  const [timeVal, setTimeVal] = useState("");
  const [durationMinutes, setDurationMinutes] = useState<number>(
    RESERVATION_DEFAULT_DURATION_MINUTES
  );
  const [guestCount, setGuestCount] = useState<number | "">("");
  const [selectedTableId, setSelectedTableId] = useState("");
  const [notes, setNotes] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [checking, setChecking] = useState(false);
  const [availableTables, setAvailableTables] = useState<AvailableTable[] | null>(
    null
  );
  const [availabilityError, setAvailabilityError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdReservation, setCreatedReservation] =
    useState<CreatedReservationResult | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const selectedBranch = useMemo(
    () => eligibleBranches.find((b) => b.id === branchId) ?? null,
    [eligibleBranches, branchId]
  );

  const timeSlots = useMemo(
    () => buildBranchTimeSlots(selectedBranch, dateStr, durationMinutes),
    [selectedBranch, dateStr, durationMinutes]
  );

  // Clear stale time selection if slot is no longer valid under branch/date/duration rules
  useEffect(() => {
    if (timeVal && !timeSlots.some((slot) => slot.value === timeVal)) {
      setTimeVal("");
      setAvailableTables(null);
      setSelectedTableId("");
    }
  }, [timeSlots, timeVal]);

  const selectedSlot = useMemo(
    () => timeSlots.find((s) => s.value === timeVal) ?? null,
    [timeSlots, timeVal]
  );

  // Automatically check real backend table availability once branch, date, time, and guests are chosen
  useEffect(() => {
    abortRef.current?.abort();
    setAvailabilityError("");
    setSelectedTableId("");

    if (!selectedBranch || !selectedSlot || guestCount === "") {
      setAvailableTables(null);
      setChecking(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setChecking(true);

    const qs = new URLSearchParams({
      branchId: selectedBranch.id,
      reservationStart: selectedSlot.startIso,
      durationMinutes: String(durationMinutes),
      guestCount: String(guestCount),
    });

    void (async () => {
      try {
        const res = await fetch(
          `${getPublicApiBase()}/reservations/availability?${qs.toString()}`,
          { cache: "no-store", signal: controller.signal }
        );
        const data = (await res.json().catch(() => ({}))) as {
          tables?: AvailableTable[];
          error?: string;
        };
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setAvailableTables(null);
          setAvailabilityError(
            data.error || "Could not check availability for this slot."
          );
          return;
        }
        setAvailableTables(Array.isArray(data.tables) ? data.tables : []);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setAvailableTables(null);
        setAvailabilityError(
          "Could not check live availability right now. Please try again."
        );
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    })();

    return () => {
      controller.abort();
    };
  }, [selectedBranch, selectedSlot, durationMinutes, guestCount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    setCreatedReservation(null);

    const errors: Record<string, string> = {};
    if (!branchId || !selectedBranch) {
      errors.branchId = "Please choose Thagarapuvalasa or Sangivalasa.";
    }
    if (!dateStr) {
      errors.dateStr = "Please choose a reservation date.";
    } else if (dateStr < dateBounds.minDate || dateStr > dateBounds.maxDate) {
      errors.dateStr = "Reservations can be requested up to 90 days in advance.";
    }
    if (!selectedSlot) {
      errors.timeVal =
        timeSlots.length === 0 && selectedBranch && dateStr
          ? "No open booking slots remain for this date."
          : "Please choose an available time.";
    }
    if (guestCount === "") {
      errors.guestCount = "Please select the number of guests.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    if (!customer) {
      toast.info("Please sign in to submit your table reservation request.");
      router.push(buildAuthHref("/login", "/reservations"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await authedFetch("/customer/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: selectedBranch!.id,
          guestCount: Number(guestCount),
          reservationStart: selectedSlot!.startIso,
          durationMinutes,
          ...(selectedTableId ? { tableId: selectedTableId } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reservation?: CreatedReservationResult;
        error?: string;
      };
      if (res.status === 401) {
        router.push(
          buildAuthHref("/login", "/reservations", { reason: "session-expired" })
        );
        return;
      }
      if (!res.ok || !data.reservation) {
        setSubmitError(
          data.error || "Unable to submit your reservation request right now."
        );
        return;
      }

      setCreatedReservation(data.reservation);
      const outcome = describeServerReservationOutcome(data.reservation.status);
      toast.success(outcome.title);
      setNotes("");
      setSelectedTableId("");
      setAvailableTables(null);
      setTimeVal("");
    } catch {
      setSubmitError("Could not reach the server right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const outcome = createdReservation
    ? describeServerReservationOutcome(createdReservation.status)
    : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)] lg:items-start">
      {/* Left: Book a Table Card */}
      <div className="rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_12px_34px_rgba(36,19,9,0.07)] sm:p-8">
        <div className="flex items-start gap-3.5 pb-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF1E6] text-saffron">
            <Calendar className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-serif text-[26px] font-bold leading-tight text-[#241309] sm:text-3xl">
              Book a Table
            </h2>
            <p className="mt-1 text-sm text-[#6E5C50]">
              Plan your visit and request a table in advance.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Select Branch */}
            <div>
              <label
                htmlFor="resv-branch"
                className="mb-1.5 block text-[13px] font-bold text-[#241309]"
              >
                Select Branch <span className="text-[#C82333]">*</span>
              </label>
              <div className="relative">
                <MapPin
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E5C50]"
                  aria-hidden="true"
                />
                <select
                  id="resv-branch"
                  value={branchId}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, branchId: "" }));
                  }}
                  aria-invalid={Boolean(fieldErrors.branchId)}
                  aria-describedby={
                    fieldErrors.branchId ? "resv-branch-err" : undefined
                  }
                  className="min-h-[48px] w-full rounded-xl border border-[#DFD2C5] bg-white pl-10 pr-4 text-sm font-medium text-[#241309] outline-none transition focus:border-saffron focus-visible:ring-2 focus-visible:ring-saffron/20"
                >
                  <option value="">Choose a branch</option>
                  {eligibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              {fieldErrors.branchId && (
                <p
                  id="resv-branch-err"
                  role="alert"
                  className="mt-1 text-xs font-medium text-[#991B1B]"
                >
                  {fieldErrors.branchId}
                </p>
              )}
              {selectedBranch?.hoursSummary && (
                <p className="mt-1 text-[11px] text-[#6E5C50]">
                  Branch hours: {selectedBranch.hoursSummary}
                </p>
              )}
            </div>

            {/* Date */}
            <div>
              <label
                htmlFor="resv-date"
                className="mb-1.5 block text-[13px] font-bold text-[#241309]"
              >
                Date <span className="text-[#C82333]">*</span>
              </label>
              <div className="relative">
                <Calendar
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E5C50]"
                  aria-hidden="true"
                />
                <input
                  id="resv-date"
                  type="date"
                  min={dateBounds.minDate}
                  max={dateBounds.maxDate}
                  value={dateStr}
                  onChange={(e) => {
                    setDateStr(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, dateStr: "" }));
                  }}
                  aria-invalid={Boolean(fieldErrors.dateStr)}
                  aria-describedby={
                    fieldErrors.dateStr ? "resv-date-err" : undefined
                  }
                  className="min-h-[48px] w-full rounded-xl border border-[#DFD2C5] bg-white pl-10 pr-3.5 text-sm font-medium text-[#241309] outline-none transition focus:border-saffron focus-visible:ring-2 focus-visible:ring-saffron/20"
                />
              </div>
              {fieldErrors.dateStr && (
                <p
                  id="resv-date-err"
                  role="alert"
                  className="mt-1 text-xs font-medium text-[#991B1B]"
                >
                  {fieldErrors.dateStr}
                </p>
              )}
            </div>

            {/* Time */}
            <div>
              <label
                htmlFor="resv-time"
                className="mb-1.5 block text-[13px] font-bold text-[#241309]"
              >
                Time <span className="text-[#C82333]">*</span>
              </label>
              <div className="relative">
                <Clock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E5C50]"
                  aria-hidden="true"
                />
                <select
                  id="resv-time"
                  value={timeVal}
                  disabled={!selectedBranch || !dateStr || timeSlots.length === 0}
                  onChange={(e) => {
                    setTimeVal(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, timeVal: "" }));
                  }}
                  aria-invalid={Boolean(fieldErrors.timeVal)}
                  aria-describedby={
                    fieldErrors.timeVal ? "resv-time-err" : undefined
                  }
                  className="min-h-[48px] w-full rounded-xl border border-[#DFD2C5] bg-white pl-10 pr-4 text-sm font-medium text-[#241309] outline-none transition focus:border-saffron focus-visible:ring-2 focus-visible:ring-saffron/20 disabled:cursor-not-allowed disabled:bg-[#FAF6F2] disabled:text-[#8E7B6D]"
                >
                  <option value="">
                    {!selectedBranch || !dateStr
                      ? "Select branch & date first"
                      : timeSlots.length === 0
                        ? "No slots available"
                        : "Select time"}
                  </option>
                  {timeSlots.map((slot) => (
                    <option key={slot.value} value={slot.value}>
                      {slot.label}
                    </option>
                  ))}
                </select>
              </div>
              {fieldErrors.timeVal && (
                <p
                  id="resv-time-err"
                  role="alert"
                  className="mt-1 text-xs font-medium text-[#991B1B]"
                >
                  {fieldErrors.timeVal}
                </p>
              )}
              {selectedBranch && dateStr && timeSlots.length === 0 && !fieldErrors.timeVal && (
                <p className="mt-1 text-[11px] font-medium text-[#9A3412]">
                  No booking windows remain for this date. Please select another date.
                </p>
              )}
            </div>

            {/* No. of Guests */}
            <div>
              <label
                htmlFor="resv-guests"
                className="mb-1.5 block text-[13px] font-bold text-[#241309]"
              >
                No. of Guests <span className="text-[#C82333]">*</span>
              </label>
              <div className="relative">
                <Users
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E5C50]"
                  aria-hidden="true"
                />
                <select
                  id="resv-guests"
                  value={guestCount}
                  onChange={(e) => {
                    const val = e.target.value;
                    setGuestCount(val ? Number(val) : "");
                    setFieldErrors((prev) => ({ ...prev, guestCount: "" }));
                  }}
                  aria-invalid={Boolean(fieldErrors.guestCount)}
                  aria-describedby={
                    fieldErrors.guestCount ? "resv-guests-err" : undefined
                  }
                  className="min-h-[48px] w-full rounded-xl border border-[#DFD2C5] bg-white pl-10 pr-4 text-sm font-medium text-[#241309] outline-none transition focus:border-saffron focus-visible:ring-2 focus-visible:ring-saffron/20"
                >
                  <option value="">Select guests</option>
                  {GUEST_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "Guest" : "Guests"}
                    </option>
                  ))}
                </select>
              </div>
              {fieldErrors.guestCount && (
                <p
                  id="resv-guests-err"
                  role="alert"
                  className="mt-1 text-xs font-medium text-[#991B1B]"
                >
                  {fieldErrors.guestCount}
                </p>
              )}
            </div>
          </div>

          {/* Duration selector matching backend policy */}
          <div>
            <span className="mb-1.5 block text-xs font-bold text-[#5A4A40]">
              Dining Duration
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Dining duration">
              {RESERVATION_DURATION_OPTIONS.map((mins) => {
                const active = durationMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDurationMinutes(mins)}
                    className={`min-h-[36px] rounded-full px-4 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-saffron ${
                      active
                        ? "bg-[#FCEEE1] text-[#241309] ring-1 ring-[#E9C4A3]"
                        : "border border-[#E5D7C9] bg-white text-[#5A4A40] hover:border-saffron/60"
                    }`}
                  >
                    {mins} mins
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Availability Status */}
          {(checking || availabilityError || availableTables !== null) && (
            <div
              aria-live="polite"
              className={`rounded-2xl border px-4 py-3.5 text-xs ${
                checking
                  ? "border-[#EEDEC9] bg-[#FFFBF7] text-[#5A4A40]"
                  : availabilityError
                    ? "border-[#F3C8CD] bg-[#FEF2F2] text-[#991B1B]"
                    : availableTables && availableTables.length > 0
                      ? "border-[#C9E7D4] bg-[#EFFAF3] text-[#14532D]"
                      : "border-[#F4D6B8] bg-[#FFF6EC] text-[#9A3412]"
              }`}
            >
              {checking ? (
                <p className="inline-flex items-center gap-2 font-semibold">
                  <Loader2 className="h-4 w-4 animate-spin text-saffron" aria-hidden="true" />
                  Checking open tables for this time slot…
                </p>
              ) : availabilityError ? (
                <p className="inline-flex items-center gap-2 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {availabilityError}
                </p>
              ) : availableTables && availableTables.length > 0 ? (
                <div className="space-y-2.5">
                  <p className="font-bold">
                    {availableTables.length}{" "}
                    {availableTables.length === 1 ? "table matches" : "tables match"}{" "}
                    your selection (optional preference — final assignment is confirmed by branch staff).
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTableId("")}
                      aria-pressed={selectedTableId === ""}
                      className={`min-h-[34px] rounded-full px-3.5 text-xs font-bold transition ${
                        selectedTableId === ""
                          ? "bg-[#241309] text-white"
                          : "border border-[#C2DEC9] bg-white text-[#14532D] hover:bg-white/80"
                      }`}
                    >
                      Any available table
                    </button>
                    {availableTables.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTableId(t.id)}
                        aria-pressed={selectedTableId === t.id}
                        className={`min-h-[34px] rounded-full px-3.5 text-xs font-bold transition ${
                          selectedTableId === t.id
                            ? "bg-saffron text-white"
                            : "border border-[#C2DEC9] bg-white text-[#14532D] hover:bg-white/80"
                        }`}
                      >
                        {t.label} ({t.tableCode} · {t.capacity} seats)
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="flex items-start gap-2 font-semibold">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    No tables are currently open for this window. Pick another date or time, or submit a request for staff review.
                  </span>
                </p>
              )}
            </div>
          )}

          {/* Special Request */}
          <div>
            <label
              htmlFor="resv-notes"
              className="mb-1.5 block text-[13px] font-bold text-[#241309]"
            >
              Special Request{" "}
              <span className="font-normal text-[#7A685B]">(Optional)</span>
            </label>
            <div className="relative">
              <MessageSquare
                className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6E5C50]"
                aria-hidden="true"
              />
              <textarea
                id="resv-notes"
                rows={3}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any specific request (e.g., family dining, celebration, etc.)"
                className="w-full rounded-xl border border-[#DFD2C5] bg-white py-3 pl-10 pr-3.5 text-sm text-[#241309] placeholder:text-[#8E7B6D] outline-none transition focus:border-saffron focus-visible:ring-2 focus-visible:ring-saffron/20"
              />
            </div>
          </div>

          {submitError && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-[#F3C8CD] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#991B1B]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </p>
          )}

          {createdReservation && outcome && (
            <div
              role="status"
              className={`rounded-2xl border p-4 ${
                outcome.isConfirmed
                  ? "border-[#C9E7D4] bg-[#EFFAF3] text-[#14532D]"
                  : "border-[#F4D6B8] bg-[#FFF6EC] text-[#7C2D12]"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {outcome.isConfirmed ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#14663B]" aria-hidden="true" />
                ) : (
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-saffron" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1 space-y-1 text-xs">
                  <p className="text-sm font-bold">{outcome.title}</p>
                  <p>
                    Reference:{" "}
                    <span className="font-mono font-bold">
                      {createdReservation.referenceCode}
                    </span>{" "}
                    · Status:{" "}
                    <span className="font-bold">{createdReservation.status}</span>
                  </p>
                  <p className="leading-relaxed">{outcome.description}</p>
                  <Link
                    href="/account?tab=reservations"
                    className="mt-2 inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-[#241309] ring-1 ring-[#E4D1BE] transition hover:border-saffron hover:text-saffron"
                  >
                    <span>View in My Reservations</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-saffron px-6 text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(234,88,12,0.24)] transition hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Submitting Request…</span>
                </>
              ) : (
                <>
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  <span>Reserve Table</span>
                </>
              )}
            </button>
            <p className="text-center text-xs text-[#6E5C50]">
              Bookings are reviewed and confirmed by branch staff.{" "}
              <Link
                href="/account?tab=reservations"
                className="font-semibold text-saffron underline-offset-2 hover:underline"
              >
                Manage existing reservations
              </Link>
            </p>
          </div>
        </form>
      </div>

      {/* Right Column: Dine at MFC + Reservation Guidelines */}
      <aside className="space-y-5">
        <div className="rounded-3xl border border-[#F3DFCA] bg-[#FCE9D8] p-6 shadow-[0_8px_24px_rgba(36,19,9,0.04)]">
          <div className="flex items-center gap-4">
            <div className="relative h-24 w-24 shrink-0">
              <Image
                src="/images/reservations/dine-table-spot.webp"
                alt="Restaurant dining table illustration"
                width={360}
                height={360}
                sizes="96px"
                className="h-full w-full select-none object-contain"
              />
            </div>
            <h2 className="font-serif text-[26px] font-bold leading-tight text-[#241309]">
              Dine at MFC
            </h2>
          </div>

          <ul className="mt-4 space-y-2.5 text-sm text-[#4A3B33]">
            {[
              "Request your preferred time at Thagarapuvalasa or Sangivalasa",
              "Dine-in table seating confirmed by branch staff",
              "Track status or cancel anytime under My Account → Reservations",
            ].map((text) => (
              <li key={text} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-saffron"
                  aria-hidden="true"
                />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-[#EFE3D7] bg-white p-6 shadow-[0_8px_24px_rgba(36,19,9,0.04)]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-saffron/70 text-saffron">
              <Info className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="font-serif text-[20px] font-bold text-[#241309]">
              Reservation Guidelines
            </h2>
          </div>

          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-[#4A3B33] marker:text-saffron">
            <li>Reservations are available for dine-in only.</li>
            <li>
              Online submissions create a pending request — confirmation is completed by the branch team.
            </li>
            <li>Please arrive at your reserved time.</li>
            <li>
              We recommend booking in advance, especially on weekends and holidays.
            </li>
          </ul>

          <Link
            href="/account?tab=reservations"
            className="mt-5 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl border border-saffron/70 bg-white px-4 text-xs font-bold text-saffron transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-saffron"
          >
            <span>View My Reservations</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </aside>
    </div>
  );
}
