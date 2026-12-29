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
import { CustomDropdown } from "@/components/ui/CustomDropdown";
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

interface AvailabilitySummary {
  statusReason?:
    | "AVAILABLE"
    | "NO_TABLES_CONFIGURED"
    | "EXCEEDS_MAX_CAPACITY"
    | "ALL_TABLES_RESERVED";
  totalTableCount?: number;
  matchingCapacityCount?: number;
  reservedTableCount?: number;
  availableTableCount?: number;
  maxTableCapacity?: number | null;
}

interface CreatedReservationResult {
  id: string;
  referenceCode: string;
  status: string;
  branchId: string;
  branchName?: string;
  guestCount: number;
  reservationStart: string;
  reservationEnd?: string;
}

const ACTIVE_STATUS_SET = new Set(["PENDING", "CONFIRMED", "CHECKED_IN"]);

function formatSlotSummary(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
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
  const [availabilityMeta, setAvailabilityMeta] =
    useState<AvailabilitySummary | null>(null);
  const [availabilityError, setAvailabilityError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdReservation, setCreatedReservation] =
    useState<CreatedReservationResult | null>(null);
  const [activeReservations, setActiveReservations] = useState<
    CreatedReservationResult[]
  >([]);
  const [resvRefreshTick, setResvRefreshTick] = useState(0);

  const abortRef = useRef<AbortController | null>(null);

  // Load customer's active upcoming reservations to warn & prevent duplicates
  useEffect(() => {
    if (!customer) {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) setActiveReservations([]);
      });
      return () => {
        cancelled = true;
      };
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await authedFetch("/customer/reservations?limit=20", {
          signal: controller.signal,
        });
        if (!res.ok || controller.signal.aborted) return;
        const data = (await res.json().catch(() => ({}))) as {
          reservations?: CreatedReservationResult[];
        };
        const nowMs = Date.now();
        const upcoming = (Array.isArray(data.reservations) ? data.reservations : []).filter(
          (r) => {
            if (!ACTIVE_STATUS_SET.has(r.status)) return false;
            const endMs = r.reservationEnd
              ? Date.parse(r.reservationEnd)
              : Date.parse(r.reservationStart) + 90 * 60_000;
            return Number.isFinite(endMs) && endMs > nowMs;
          }
        );
        if (!controller.signal.aborted) setActiveReservations(upcoming);
      } catch {
        // Non-blocking: backend still enforces duplicate checks authoritatively
      }
    })();
    return () => controller.abort();
  }, [customer, authedFetch, resvRefreshTick]);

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

  const overlappingReservation = useMemo(() => {
    if (!selectedSlot || activeReservations.length === 0) return null;
    const startMs = Date.parse(selectedSlot.startIso);
    const endMs = startMs + durationMinutes * 60_000;
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
    return (
      activeReservations.find((r) => {
        const rStart = Date.parse(r.reservationStart);
        const rEnd = r.reservationEnd
          ? Date.parse(r.reservationEnd)
          : rStart + 90 * 60_000;
        return Number.isFinite(rStart) && Number.isFinite(rEnd) && rStart < endMs && rEnd > startMs;
      }) ?? null
    );
  }, [selectedSlot, durationMinutes, activeReservations]);

  // Automatically check real backend table availability once branch, date, time, and guests are chosen
  useEffect(() => {
    abortRef.current?.abort();
    setAvailabilityError("");
    setSelectedTableId("");

    if (!selectedBranch || !selectedSlot || guestCount === "") {
      setAvailableTables(null);
      setAvailabilityMeta(null);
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
        const data = (await res.json().catch(() => ({}))) as AvailabilitySummary & {
          tables?: AvailableTable[];
          error?: string;
        };
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setAvailableTables(null);
          setAvailabilityMeta(null);
          setAvailabilityError(
            data.error || "Could not check availability for this slot."
          );
          return;
        }
        setAvailableTables(Array.isArray(data.tables) ? data.tables : []);
        setAvailabilityMeta({
          statusReason: data.statusReason,
          totalTableCount: data.totalTableCount,
          matchingCapacityCount: data.matchingCapacityCount,
          reservedTableCount: data.reservedTableCount,
          availableTableCount: data.availableTableCount,
          maxTableCapacity: data.maxTableCapacity,
        });
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setAvailableTables(null);
        setAvailabilityMeta(null);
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

    if (overlappingReservation) {
      setSubmitError(
        `You already have an active reservation (${overlappingReservation.referenceCode}) at ${overlappingReservation.branchName || overlappingReservation.branchId} during this time window.`
      );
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
        if (res.status === 409) {
          setResvRefreshTick((n) => n + 1);
        }
        setSubmitError(
          data.error || "Unable to submit your reservation request right now."
        );
        return;
      }

      setCreatedReservation(data.reservation);
      setResvRefreshTick((n) => n + 1);
      const outcome = describeServerReservationOutcome(data.reservation.status);
      toast.success(outcome.title);
      setNotes("");
      setSelectedTableId("");
      setAvailableTables(null);
      setAvailabilityMeta(null);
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
          {activeReservations.length > 0 && (
            <div className="rounded-2xl border border-[#F4D6B8] bg-[#FFF8F1] p-4 text-xs text-[#6B3B13]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[#241309]">
                  You have {activeReservations.length} active{" "}
                  {activeReservations.length === 1 ? "reservation" : "reservations"}
                </p>
                <Link
                  href="/account?tab=reservations"
                  className="inline-flex items-center gap-1 font-bold text-saffron hover:underline"
                >
                  <span>Manage</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
              <ul className="mt-2 space-y-1.5">
                {activeReservations.slice(0, 3).map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 ring-1 ring-[#F0DFCE]"
                  >
                    <span>
                      <span className="font-mono font-bold text-[#241309]">
                        {r.referenceCode}
                      </span>{" "}
                      · {r.branchName || r.branchId} · {formatSlotSummary(r.reservationStart)} ·{" "}
                      {r.guestCount} {r.guestCount === 1 ? "guest" : "guests"}
                    </span>
                    <span className="rounded-full bg-[#FFF1E6] px-2 py-0.5 text-[10px] font-bold text-saffron">
                      {r.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Select Branch */}
            <div>
              <label
                htmlFor="resv-branch"
                className="mb-1.5 block text-[13px] font-bold text-[#241309]"
              >
                Select Branch <span className="text-[#C82333]">*</span>
              </label>
              <CustomDropdown
                id="resv-branch"
                name="branchId"
                value={branchId}
                onChange={(val) => {
                  setBranchId(val);
                  setFieldErrors((prev) => ({ ...prev, branchId: "" }));
                }}
                options={eligibleBranches.map((b) => ({
                  value: b.id,
                  label: b.name,
                  description: b.hoursSummary || undefined,
                }))}
                placeholder="Choose a branch"
                leadingIcon={<MapPin className="h-4 w-4" />}
                ariaInvalid={Boolean(fieldErrors.branchId)}
                ariaDescribedBy={
                  fieldErrors.branchId ? "resv-branch-err" : undefined
                }
              />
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
              <CustomDropdown
                id="resv-time"
                name="timeVal"
                value={timeVal}
                disabled={!selectedBranch || !dateStr || timeSlots.length === 0}
                onChange={(val) => {
                  setTimeVal(val);
                  setFieldErrors((prev) => ({ ...prev, timeVal: "" }));
                }}
                options={timeSlots.map((slot) => ({
                  value: slot.value,
                  label: slot.label,
                }))}
                placeholder={
                  !selectedBranch || !dateStr
                    ? "Select branch & date first"
                    : timeSlots.length === 0
                      ? "No slots available"
                      : "Select time"
                }
                leadingIcon={<Clock className="h-4 w-4" />}
                emptyText="No open slots remain for this date."
                ariaInvalid={Boolean(fieldErrors.timeVal)}
                ariaDescribedBy={
                  fieldErrors.timeVal ? "resv-time-err" : undefined
                }
              />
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
              <CustomDropdown
                id="resv-guests"
                name="guestCount"
                value={guestCount === "" ? "" : String(guestCount)}
                onChange={(val) => {
                  setGuestCount(val ? Number(val) : "");
                  setFieldErrors((prev) => ({ ...prev, guestCount: "" }));
                }}
                options={GUEST_OPTIONS.map((n) => ({
                  value: String(n),
                  label: `${n} ${n === 1 ? "Guest" : "Guests"}`,
                }))}
                placeholder="Select guests"
                leadingIcon={<Users className="h-4 w-4" />}
                ariaInvalid={Boolean(fieldErrors.guestCount)}
                ariaDescribedBy={
                  fieldErrors.guestCount ? "resv-guests-err" : undefined
                }
              />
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
                    {typeof availabilityMeta?.matchingCapacityCount === "number"
                      ? `${availableTables.length} of ${availabilityMeta.matchingCapacityCount} suitable ${availabilityMeta.matchingCapacityCount === 1 ? "table" : "tables"} available`
                      : `${availableTables.length} ${availableTables.length === 1 ? "table matches" : "tables match"} your selection`}
                    {availabilityMeta?.reservedTableCount
                      ? ` (${availabilityMeta.reservedTableCount} already reserved)`
                      : ""}
                    {" "}— optional preference; final assignment is confirmed by branch staff.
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
                    {availabilityMeta?.statusReason === "NO_TABLES_CONFIGURED"
                      ? "Table layout isn't configured online for this branch yet. You can still submit your request and branch staff will confirm seating."
                      : availabilityMeta?.statusReason === "EXCEEDS_MAX_CAPACITY"
                        ? `No single table fits ${guestCount} guests${
                            availabilityMeta.maxTableCapacity
                              ? ` (largest table seats ${availabilityMeta.maxTableCapacity})`
                              : ""
                          }. You can still submit a request for group seating.`
                        : availabilityMeta?.statusReason === "ALL_TABLES_RESERVED"
                          ? `All ${availabilityMeta.matchingCapacityCount ?? ""} suitable tables are already reserved for this window. Pick another time or submit a request for staff review.`
                          : "No tables are currently open for this window. Pick another date or time, or submit a request for staff review."}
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

          {overlappingReservation && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#F4D6B8] bg-[#FFF6EC] px-4 py-3 text-xs font-semibold text-[#7C2D12]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-saffron" aria-hidden="true" />
              <span>
                This time overlaps with your existing reservation{" "}
                <span className="font-mono font-bold">
                  {overlappingReservation.referenceCode}
                </span>{" "}
                at {overlappingReservation.branchName || overlappingReservation.branchId} (
                {formatSlotSummary(overlappingReservation.reservationStart)}). Choose another
                time or{" "}
                <Link href="/account?tab=reservations" className="underline">
                  manage it
                </Link>
                .
              </span>
            </p>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={submitting || Boolean(overlappingReservation)}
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
