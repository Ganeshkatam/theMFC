"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  MessageSquare,
  RefreshCw,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { useToast } from "@/components/feedback/ToastProvider";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import { getPublicApiBase } from "@/lib/env";
import {
  RESERVATION_DEFAULT_DURATION_MINUTES,
  RESERVATION_DURATION_OPTIONS,
  RESERVATION_MAX_GUESTS,
  buildBranchTimeSlots,
  describeServerReservationOutcome,
  filterReservationBranches,
  formatIstDateString,
  getReservationDateBounds,
  resolveInitialReservationDate,
} from "@/lib/reservationSlots";
import { buildAuthHref } from "@/lib/safeRedirect";
import type { Branch } from "@/lib/types";

interface LayoutTable {
  id: string;
  tableCode: string;
  label: string;
  capacity: number;
  section?: string;
  floorOrder?: number;
  posX?: number | null;
  posY?: number | null;
  status?: "available" | "reserved" | "too_small";
}

interface AvailabilitySummary {
  available?: boolean;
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
  sections?: string[];
  tables?: LayoutTable[];
  allTables?: LayoutTable[];
}

interface ReservationRecord {
  id: string;
  referenceCode: string;
  status: string;
  branchId: string;
  branchName?: string;
  tableId?: string | null;
  tableCode?: string | null;
  tableLabel?: string | null;
  guestCount: number;
  reservationStart: string;
  reservationEnd?: string;
  notes?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  createdAt?: string;
}

type ResvFilterTab = "all" | "upcoming" | "confirmed" | "completed" | "cancelled";
type LayoutMode = "layout" | "list";
type PageViewMode = "list" | "book";

const ACTIVE_STATUS_SET = new Set(["PENDING", "CONFIRMED", "CHECKED_IN"]);
const CANCELLABLE_STATUS_SET = new Set(["PENDING", "CONFIRMED"]);
const GUEST_PRESETS = [2, 4, 6, 8] as const;

function formatDateBadge(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return { weekday: "", dayMonth: iso, year: "" };
  }
  return {
    weekday: dt.toLocaleDateString("en-IN", { weekday: "short" }),
    dayMonth: dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    year: String(dt.getFullYear()),
  };
}

function formatTimeLabel(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

function formatShortDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatRelativeSubtext(r: ReservationRecord): string {
  if (r.status === "CANCELLED") {
    return r.cancelledAt
      ? `Cancelled on ${formatShortDate(r.cancelledAt)}`
      : "Cancelled";
  }
  if (r.status === "REJECTED") return "Declined by branch";
  if (r.status === "COMPLETED") return "Completed visit";
  if (r.status === "NO_SHOW") return "Marked as no-show";
  if (r.status === "CHECKED_IN") return "Currently seated";

  const startMs = Date.parse(r.reservationStart);
  if (Number.isFinite(startMs)) {
    const diffHours = Math.round((startMs - Date.now()) / 3_600_000);
    if (diffHours < 0) return "Scheduled time passed";
    if (diffHours < 24) {
      return diffHours <= 1 ? "Upcoming · soon" : `Upcoming · in ${diffHours}h`;
    }
    const diffDays = Math.round(diffHours / 24);
    return `Upcoming · in ${diffDays} ${diffDays === 1 ? "day" : "days"}`;
  }
  return r.status === "PENDING" ? "Awaiting branch confirmation" : "Upcoming";
}

function ReservationsHero({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-[linear-gradient(90deg,#8F2E0D_0%,#9B3310_42%,#B34918_100%)] text-white">
      <Image
        src="/images/reservations/reservations-hero.webp"
        alt="Warm wooden dining table with white lilies set for guests at MFC"
        fill
        priority
        sizes="100vw"
        className="pointer-events-none select-none object-cover object-right"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(120,24,6,0.52)_0%,rgba(120,24,6,0.28)_38%,rgba(0,0,0,0)_68%)]"
      />
      <div className="relative z-10 flex min-h-[176px] w-full flex-col justify-center gap-4 px-4 pb-11 pt-7 sm:min-h-[208px] sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pb-14 sm:pt-8 lg:min-h-[236px] lg:px-8 lg:pb-16 lg:pt-9 xl:px-10">
        <div className="max-w-xl">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-1.5 h-10 w-1.5 shrink-0 rounded-full bg-[#FFAA6B]"
            />
            <div>
              <h1 className="font-serif text-[clamp(1.85rem,1.25rem+1.6vw,2.75rem)] font-bold leading-tight tracking-[-0.015em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.26)]">
                {title}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#FBE8D6] sm:text-[15px]">
                {subtitle}
              </p>
            </div>
          </div>
        </div>
        {action ? <div className="relative z-10 shrink-0">{action}</div> : null}
      </div>
    </section>
  );
}

function getStatusPillStyle(status: string) {
  switch (status) {
    case "CONFIRMED":
    case "CHECKED_IN":
      return "bg-[#E6F6EC] text-[#14663B] border-[#C6E9D2]";
    case "PENDING":
      return "bg-[#FFF3E3] text-[#9A4A0B] border-[#F4D6B8]";
    case "COMPLETED":
      return "bg-[#EEF2F6] text-[#334155] border-[#D5DFE9]";
    case "CANCELLED":
    case "REJECTED":
    case "NO_SHOW":
      return "bg-[#FCECED] text-[#991B1B] border-[#F3C8CD]";
    default:
      return "bg-[#F5EFE9] text-[#574940] border-[#E4D8CC]";
  }
}

function InteractiveFloorTable({
  table,
  isSelected,
  onToggle,
  positioned = false,
}: {
  table: LayoutTable;
  isSelected: boolean;
  onToggle: () => void;
  positioned?: boolean;
}) {
  const isReserved = table.status === "reserved";
  const isTooSmall = table.status === "too_small";
  const disabled = isReserved || isTooSmall;
  const seats = Math.max(2, Math.min(10, table.capacity));
  const topSeats = Math.min(4, Math.ceil(seats / 2));
  const bottomSeats = Math.min(4, Math.floor(seats / 2));
  const pipColor = isSelected
    ? "bg-[#E0530D]/75"
    : isReserved
      ? "bg-[#BDB7B0]"
      : isTooSmall
        ? "bg-[#D9CEC2]"
        : "bg-[#6FB567]";

  const left = Math.max(9, Math.min(91, table.posX ?? 50));
  const top = Math.max(13, Math.min(87, table.posY ?? 50));

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={isSelected}
      aria-label={`${table.label} (${table.tableCode}), ${table.capacity} seats, ${
        isSelected
          ? "selected"
          : isReserved
            ? "occupied"
            : isTooSmall
              ? "too small for selected guests"
              : "available"
      }`}
      onClick={onToggle}
      style={positioned ? { left: `${left}%`, top: `${top}%` } : undefined}
      title={`${table.label} (${table.tableCode}) · ${table.capacity} seats · ${table.section || "Main Floor"}`}
      className={`group flex flex-col items-center justify-center rounded-2xl border-2 px-3 py-2 text-center transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E0530D] ${
        positioned
          ? "absolute min-h-[64px] w-[88px] -translate-x-1/2 -translate-y-1/2"
          : "min-h-[88px] w-full"
      } ${
        isSelected
          ? "scale-[1.03] border-[#E0530D] bg-[#FFE4CE] text-[#9A3412] shadow-[0_8px_18px_rgba(224,83,13,0.22)] ring-2 ring-[#E0530D]/25"
          : isReserved
            ? "cursor-not-allowed border-[#C8C3BE] bg-[#E5E2DF] text-[#78716C] opacity-85"
            : isTooSmall
              ? "cursor-not-allowed border-dashed border-[#D8CBBF] bg-[#F4ECE2] text-[#9A8B7E] opacity-80"
              : "cursor-pointer border-[#86C77F] bg-[#DCF5D8] text-[#14532D] shadow-xs hover:scale-[1.03] hover:border-[#4BA145] active:scale-[0.97]"
      }`}
    >
      {/* Top chairs */}
      <span aria-hidden="true" className="mb-1 flex gap-1.5">
        {Array.from({ length: topSeats }).map((_, idx) => (
          <span
            key={`t-${idx}`}
            className={`h-1.5 w-3.5 rounded-t-full transition-colors ${pipColor}`}
          />
        ))}
      </span>

      <span className="text-xs font-extrabold leading-tight sm:text-sm">
        {table.tableCode}
      </span>
      <span className="mt-0.5 text-[10px] font-semibold opacity-80 tabular-nums">
        {isReserved ? "Occupied" : `${table.capacity} seats`}
      </span>

      {/* Bottom chairs */}
      <span aria-hidden="true" className="mt-1 flex gap-1.5">
        {Array.from({ length: bottomSeats }).map((_, idx) => (
          <span
            key={`b-${idx}`}
            className={`h-1.5 w-3.5 rounded-b-full transition-colors ${pipColor}`}
          />
        ))}
      </span>
    </button>
  );
}

export function ReservationsClient({ branches }: { branches: Branch[] }) {
  const router = useRouter();
  const { customer, loading: authLoading, authedFetch } = useCustomerAuth();
  const toast = useToast();

  const eligibleBranches = useMemo(
    () => filterReservationBranches(branches),
    [branches]
  );
  const dateBounds = useMemo(() => getReservationDateBounds(), []);

  // Reservations list state
  const [allReservations, setAllReservations] = useState<ReservationRecord[]>([]);
  const [snapshotNowMs, setSnapshotNowMs] = useState<number>(() => Date.now());
  const [listLoading, setListLoading] = useState(false);
  const [resvRefreshTick, setResvRefreshTick] = useState(0);
  const [viewModeOverride, setViewModeOverride] = useState<PageViewMode | null>(null);
  const [filterTab, setFilterTab] = useState<ResvFilterTab>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Booking form state
  const [branchId, setBranchId] = useState(eligibleBranches[0]?.id ?? "");
  const [dateStr, setDateStr] = useState(() =>
    resolveInitialReservationDate(
      eligibleBranches[0] ?? null,
      RESERVATION_DEFAULT_DURATION_MINUTES
    )
  );
  const [dateManuallySelected, setDateManuallySelected] = useState(false);
  const [timeVal, setTimeVal] = useState("");
  const [durationMinutes, setDurationMinutes] = useState<number>(
    RESERVATION_DEFAULT_DURATION_MINUTES
  );
  const [guestCount, setGuestCount] = useState<number>(2);
  const [customGroupMode, setCustomGroupMode] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState("");
  const [notes, setNotes] = useState("");

  // Layout / availability state
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("layout");
  const [selectedSection, setSelectedSection] = useState<string>("all");
  const [checking, setChecking] = useState(false);
  const [availabilityTick, setAvailabilityTick] = useState(0);
  const [availabilityMeta, setAvailabilityMeta] =
    useState<AvailabilitySummary | null>(null);
  const [availabilityError, setAvailabilityError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdReservation, setCreatedReservation] =
    useState<ReservationRecord | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Fetch customer's reservations when signed in
  useEffect(() => {
    if (!customer) {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) {
          setAllReservations([]);
          setListLoading(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) setListLoading(true);
    });

    void (async () => {
      try {
        const res = await authedFetch("/customer/reservations?limit=50", {
          signal: controller.signal,
        });
        if (!res.ok || controller.signal.aborted) return;
        const data = (await res.json().catch(() => ({}))) as {
          reservations?: ReservationRecord[];
        };
        if (!controller.signal.aborted) {
          setSnapshotNowMs(Date.now());
          setAllReservations(
            Array.isArray(data.reservations) ? data.reservations : []
          );
        }
      } catch {
        // Non-blocking fallback
      } finally {
        if (!controller.signal.aborted) setListLoading(false);
      }
    })();

    return () => controller.abort();
  }, [customer, authedFetch, resvRefreshTick]);

  const activeReservations = useMemo(() => {
    return allReservations.filter((r) => {
      if (!ACTIVE_STATUS_SET.has(r.status)) return false;
      const endMs = r.reservationEnd
        ? Date.parse(r.reservationEnd)
        : Date.parse(r.reservationStart) + 90 * 60_000;
      return Number.isFinite(endMs) && endMs > snapshotNowMs;
    });
  }, [allReservations, snapshotNowMs]);

  // Core rule: no active reservations -> default to Reserve a Table layout
  const pageView: PageViewMode =
    viewModeOverride ?? (activeReservations.length > 0 ? "list" : "book");

  const filterCounts = useMemo(() => {
    let upcoming = 0;
    let confirmed = 0;
    let completed = 0;
    let cancelled = 0;
    for (const r of allReservations) {
      const endMs = r.reservationEnd
        ? Date.parse(r.reservationEnd)
        : Date.parse(r.reservationStart) + 90 * 60_000;
      if (ACTIVE_STATUS_SET.has(r.status) && Number.isFinite(endMs) && endMs > snapshotNowMs) {
        upcoming += 1;
      }
      if (r.status === "CONFIRMED" || r.status === "CHECKED_IN") confirmed += 1;
      if (r.status === "COMPLETED") completed += 1;
      if (r.status === "CANCELLED" || r.status === "REJECTED" || r.status === "NO_SHOW") {
        cancelled += 1;
      }
    }
    return {
      all: allReservations.length,
      upcoming,
      confirmed,
      completed,
      cancelled,
    };
  }, [allReservations, snapshotNowMs]);

  const filteredReservations = useMemo(() => {
    return allReservations.filter((r) => {
      if (filterTab === "all") return true;
      if (filterTab === "upcoming") {
        const endMs = r.reservationEnd
          ? Date.parse(r.reservationEnd)
          : Date.parse(r.reservationStart) + 90 * 60_000;
        return ACTIVE_STATUS_SET.has(r.status) && Number.isFinite(endMs) && endMs > snapshotNowMs;
      }
      if (filterTab === "confirmed") {
        return r.status === "CONFIRMED" || r.status === "CHECKED_IN";
      }
      if (filterTab === "completed") return r.status === "COMPLETED";
      if (filterTab === "cancelled") {
        return r.status === "CANCELLED" || r.status === "REJECTED" || r.status === "NO_SHOW";
      }
      return true;
    });
  }, [allReservations, filterTab, snapshotNowMs]);

  const selectedBranch = useMemo(
    () => eligibleBranches.find((b) => b.id === branchId) ?? null,
    [eligibleBranches, branchId]
  );

  const timeSlots = useMemo(
    () => buildBranchTimeSlots(selectedBranch, dateStr, durationMinutes),
    [selectedBranch, dateStr, durationMinutes]
  );

  // Derive valid selected time slot synchronously (no cascading setState effect)
  const effectiveTimeVal = useMemo(() => {
    if (timeVal && timeSlots.some((s) => s.value === timeVal)) return timeVal;
    return timeSlots[0]?.value ?? "";
  }, [timeSlots, timeVal]);

  const selectedSlot = useMemo(
    () => timeSlots.find((s) => s.value === effectiveTimeVal) ?? null,
    [timeSlots, effectiveTimeVal]
  );

  const shorterTodaySlots = useMemo(() => {
    if (!selectedBranch || timeSlots.length > 0 || durationMinutes <= 60) {
      return [];
    }
    return buildBranchTimeSlots(selectedBranch, dateStr, 60);
  }, [selectedBranch, timeSlots.length, durationMinutes, dateStr]);

  const nextBookableDate = useMemo(() => {
    if (!selectedBranch || timeSlots.length > 0) return "";
    const tomorrow = formatIstDateString(snapshotNowMs + 24 * 60 * 60_000);
    if (
      dateStr < tomorrow &&
      tomorrow <= dateBounds.maxDate &&
      buildBranchTimeSlots(selectedBranch, tomorrow, durationMinutes, snapshotNowMs).length > 0
    ) {
      return tomorrow;
    }
    return "";
  }, [selectedBranch, timeSlots.length, dateStr, dateBounds.maxDate, durationMinutes, snapshotNowMs]);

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
        return (
          Number.isFinite(rStart) &&
          Number.isFinite(rEnd) &&
          rStart < endMs &&
          rEnd > startMs
        );
      }) ?? null
    );
  }, [selectedSlot, durationMinutes, activeReservations]);

  // Fetch live availability + table layout for selected branch/slot/guests
  useEffect(() => {
    abortRef.current?.abort();
    if (!selectedBranch || !selectedSlot) {
      queueMicrotask(() => {
        setAvailabilityMeta(null);
        setAvailabilityError("");
        setChecking(false);
      });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        setAvailabilityError("");
        setChecking(true);
      }
    });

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
          error?: string;
        };
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setAvailabilityMeta(null);
          setAvailabilityError(
            data.error || "Could not check availability for this slot."
          );
          return;
        }
        setAvailabilityMeta(data);
        setSelectedTableId((prev) => {
          if (!prev) return "";
          const openList = Array.isArray(data.tables) ? data.tables : [];
          return openList.some((t) => t.id === prev) ? prev : "";
        });
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setAvailabilityMeta(null);
        setAvailabilityError(
          "Could not check live availability right now. Please try again."
        );
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    })();

    return () => controller.abort();
  }, [selectedBranch, selectedSlot, durationMinutes, guestCount, availabilityTick]);

  const allTables: LayoutTable[] = useMemo(() => {
    if (Array.isArray(availabilityMeta?.allTables) && availabilityMeta.allTables.length > 0) {
      return availabilityMeta.allTables;
    }
    return (availabilityMeta?.tables ?? []).map((t) => ({
      ...t,
      status: "available" as const,
    }));
  }, [availabilityMeta]);

  const sections = useMemo(() => {
    if (Array.isArray(availabilityMeta?.sections) && availabilityMeta.sections.length > 0) {
      return availabilityMeta.sections;
    }
    return Array.from(
      new Set(allTables.map((t) => t.section || "Main Floor"))
    );
  }, [availabilityMeta, allTables]);

  const visibleTables = useMemo(() => {
    if (selectedSection === "all" || !sections.includes(selectedSection)) {
      return allTables;
    }
    return allTables.filter((t) => (t.section || "Main Floor") === selectedSection);
  }, [allTables, selectedSection, sections]);

  const selectedTable = useMemo(
    () => allTables.find((t) => t.id === selectedTableId) ?? null,
    [allTables, selectedTableId]
  );

  const hasPositionedTables = visibleTables.some(
    (t) => typeof t.posX === "number" && typeof t.posY === "number"
  );

  const handleCancelReservation = async (reservationId: string) => {
    setCancellingId(reservationId);
    try {
      const res = await authedFetch(
        `/customer/reservations/${encodeURIComponent(reservationId)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "Cancelled by customer" }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Could not cancel this reservation.");
        return;
      }
      toast.success("Reservation cancelled.");
      setConfirmCancelId(null);
      setResvRefreshTick((n) => n + 1);
    } catch {
      toast.error("Could not cancel right now. Please try again.");
    } finally {
      setCancellingId(null);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    setCreatedReservation(null);

    if (!selectedBranch) {
      setSubmitError("Please choose a branch.");
      return;
    }
    if (!dateStr || dateStr < dateBounds.minDate || dateStr > dateBounds.maxDate) {
      setSubmitError("Please choose a valid date (up to 90 days ahead).");
      return;
    }
    if (!selectedSlot) {
      setSubmitError("Please choose an available time slot.");
      return;
    }
    if (!customer) {
      toast.info("Please sign in to confirm your table reservation.");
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
          branchId: selectedBranch.id,
          guestCount,
          reservationStart: selectedSlot.startIso,
          durationMinutes,
          ...(selectedTableId ? { tableId: selectedTableId } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reservation?: ReservationRecord;
        error?: string;
      };
      if (res.status === 401) {
        router.push(
          buildAuthHref("/login", "/reservations", { reason: "session-expired" })
        );
        return;
      }
      if (!res.ok || !data.reservation) {
        if (res.status === 409) setResvRefreshTick((n) => n + 1);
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
      setResvRefreshTick((n) => n + 1);
      setViewModeOverride("list");
    } catch {
      setSubmitError("Could not reach the server right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || (customer && listLoading && allReservations.length === 0)) {
    return (
      <div className="flex min-h-[320px] items-center justify-center gap-2 text-sm text-[#6E5C50]">
        <Loader2 className="h-4 w-4 animate-spin text-[#E0530D]" aria-hidden="true" />
        <span>Loading reservations…</span>
      </div>
    );
  }

  /* ===================================================================== */
  /* VIEW A: MY RESERVATIONS (shown when customer has active reservations) */
  /* ===================================================================== */
  if (pageView === "list") {
    const tabs: { key: ResvFilterTab; label: string; count: number }[] = [
      { key: "all", label: "All", count: filterCounts.all },
      { key: "upcoming", label: "Upcoming", count: filterCounts.upcoming },
      { key: "confirmed", label: "Confirmed", count: filterCounts.confirmed },
      { key: "completed", label: "Completed", count: filterCounts.completed },
      { key: "cancelled", label: "Cancelled", count: filterCounts.cancelled },
    ];

    return (
      <div>
        <ReservationsHero
          title="My Reservations"
          subtitle="View and manage your table reservation requests at MFC."
          action={
            <button
              type="button"
              onClick={() => setViewModeOverride("book")}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-5 text-sm font-bold text-[#9A3312] shadow-[0_8px_20px_rgba(36,19,9,0.2)] transition hover:bg-[#FFF3E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>Book a Table</span>
            </button>
          }
        />

        <div className="relative z-20 -mt-7 w-full space-y-6 px-4 pb-8 pt-0 sm:-mt-9 sm:px-6 sm:pb-10 lg:-mt-10 lg:px-8 xl:px-10">

        {createdReservation && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C9E7D4] bg-[#EFFAF3] px-4 py-3 text-xs text-[#14532D]"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#14663B]" aria-hidden="true" />
              <span>
                Reservation request{" "}
                <span className="font-mono font-bold">
                  {createdReservation.referenceCode}
                </span>{" "}
                submitted ({createdReservation.status}).
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/account?tab=reservations"
                className="font-bold text-[#14663B] underline-offset-2 hover:underline"
              >
                View in My Account
              </Link>
              <button
                type="button"
                onClick={() => setCreatedReservation(null)}
                className="font-bold text-[#14663B] underline-offset-2 hover:underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="space-y-5 rounded-3xl border border-[#EFE3D7] bg-white p-4 shadow-[0_10px_30px_rgba(36,19,9,0.05)] sm:p-6">
          {/* Filter Pills */}
          <div
            role="tablist"
            aria-label="Filter reservations"
            className="flex gap-2 overflow-x-auto pb-1"
          >
            {tabs.map((tab) => {
              const active = filterTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilterTab(tab.key)}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-bold whitespace-nowrap transition ${
                    active
                      ? "border-[#E0530D] bg-[#E0530D] text-white"
                      : "border-[#E4D8CC] bg-white text-[#241309] hover:border-[#E0530D]/60"
                  }`}
                >
                  <span>
                    {tab.label} ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Reservation Rows */}
          {filteredReservations.length === 0 ? (
            <div className="rounded-2xl border border-[#F0E3D7] bg-[#FCF9F6] px-5 py-10 text-center">
              <p className="font-serif text-xl font-bold text-[#241309]">
                No matching reservations
              </p>
              <p className="mt-1 text-sm text-[#6E5C50]">
                Try another filter or reserve a table for your next visit.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setFilterTab("all")}
                  className="min-h-[40px] rounded-xl border border-[#DFD2C5] bg-white px-4 text-xs font-bold text-[#241309]"
                >
                  Show All
                </button>
                <button
                  type="button"
                  onClick={() => setViewModeOverride("book")}
                  className="min-h-[40px] rounded-xl bg-[#E0530D] px-4 text-xs font-bold text-white"
                >
                  Book a Table
                </button>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {filteredReservations.map((r) => {
                const badge = formatDateBadge(r.reservationStart);
                const canCancel = CANCELLABLE_STATUS_SET.has(r.status);
                const isExpanded = expandedId === r.id;
                const isConfirmingCancel = confirmCancelId === r.id;
                return (
                  <li
                    key={r.id}
                    className="rounded-2xl border border-[#ECE1D5] bg-white p-4 transition hover:border-[#E0C7AF]"
                  >
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      {/* Date Tile + Details */}
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="flex h-[74px] w-[72px] shrink-0 flex-col items-center justify-center rounded-2xl border border-[#F2E3D4] bg-[#FFF5EB] text-center">
                          <span className="text-[11px] font-semibold text-[#6E5C50]">
                            {badge.weekday}
                          </span>
                          <span className="text-[15px] font-extrabold leading-tight text-[#241309]">
                            {badge.dayMonth}
                          </span>
                          <span className="text-[10.5px] font-semibold text-[#7A685B]">
                            {badge.year}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-[15px] font-bold text-[#241309]">
                            <MapPin
                              className="h-4 w-4 shrink-0 text-[#E0530D]"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {r.branchName || r.branchId}
                            </span>
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#574940]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-[#C84E10]" aria-hidden="true" />
                              {formatTimeLabel(r.reservationStart)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-[#C84E10]" aria-hidden="true" />
                              {r.guestCount} {r.guestCount === 1 ? "Guest" : "Guests"}
                            </span>
                            {r.tableCode && (
                              <span className="font-semibold text-[#241309]">
                                Table {r.tableCode}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Status + Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end">
                        <div className="md:text-right">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${getStatusPillStyle(
                              r.status
                            )}`}
                          >
                            {r.status}
                          </span>
                          <p className="mt-1 text-[11px] text-[#6E5C50]">
                            {formatRelativeSubtext(r)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId((prev) => (prev === r.id ? null : r.id))
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DFD2C5] bg-white px-3.5 text-xs font-bold text-[#241309] transition hover:border-[#E0530D] hover:text-[#C84E10]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isExpanded ? "Hide Details" : "View Details"}</span>
                          </button>

                          {canCancel && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmCancelId((prev) =>
                                  prev === r.id ? null : r.id
                                )
                              }
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F0C2C6] bg-white px-3.5 text-xs font-bold text-[#991B1B] transition hover:bg-[#FCECED]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Cancel</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {isConfirmingCancel && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F3C8CD] bg-[#FEF2F2] px-4 py-2.5 text-xs">
                        <span className="font-semibold text-[#991B1B]">
                          Cancel reservation{" "}
                          <span className="font-mono font-bold">{r.referenceCode}</span>?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="min-h-[32px] rounded-lg border border-[#DFD2C5] bg-white px-3 font-semibold text-[#241309]"
                          >
                            Keep
                          </button>
                          <button
                            type="button"
                            disabled={cancellingId === r.id}
                            onClick={() => void handleCancelReservation(r.id)}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#991B1B] px-3 font-bold text-white disabled:opacity-50"
                          >
                            {cancellingId === r.id ? "Cancelling…" : "Confirm Cancel"}
                          </button>
                        </div>
                      </div>
                    )}

                    {isExpanded && (
                      <dl className="mt-3 grid gap-2 rounded-xl border border-[#F0E5DA] bg-[#FCF9F6] px-4 py-3 text-xs sm:grid-cols-3">
                        <div>
                          <dt className="font-semibold text-[#6E5C50]">Reference</dt>
                          <dd className="font-mono font-bold text-[#241309]">
                            {r.referenceCode}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-[#6E5C50]">Seating</dt>
                          <dd className="font-medium text-[#241309]">
                            {r.tableCode
                              ? `${r.tableLabel || "Table"} (${r.tableCode})`
                              : "Assigned by branch staff"}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-[#6E5C50]">Notes</dt>
                          <dd className="font-medium text-[#241309]">
                            {r.notes || r.cancellationReason || "—"}
                          </dd>
                        </div>
                      </dl>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {/* Bottom Make a New Reservation Banner */}
          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#F3DFCB] bg-[#FFF4E8] p-5 sm:flex-row sm:items-center sm:p-6">
            <div>
              <h2 className="font-serif text-[22px] font-bold text-[#241309]">
                Make a New Reservation
              </h2>
              <p className="mt-0.5 text-sm text-[#6E5C50]">
                Book a table for your next visit to MFC.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setViewModeOverride("book")}
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#E0530D] px-6 text-sm font-bold text-white shadow-[0_6px_16px_rgba(224,83,13,0.22)] transition hover:bg-[#C84E10]"
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>Book a Table</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        </div>
      </div>
    );
  }

  /* ===================================================================== */
  /* VIEW B: RESERVE A TABLE (default when user has NO active reservation) */
  /* ===================================================================== */
  return (
    <form onSubmit={handleConfirmBooking} noValidate>
      <ReservationsHero
        title="Reserve a Table"
        subtitle="Book your table for a great dine-in experience at MFC."
        action={
          customer && allReservations.length > 0 ? (
            <button
              type="button"
              onClick={() => setViewModeOverride("list")}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-white/50 bg-white/15 px-4 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white hover:text-[#9A3312] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>My Reservations ({allReservations.length})</span>
            </button>
          ) : undefined
        }
      />

      <div className="relative z-20 -mt-7 w-full px-4 pb-8 pt-0 sm:-mt-9 sm:px-6 sm:pb-10 lg:-mt-10 lg:px-8 xl:px-10">
      <div className="grid gap-6 lg:grid-cols-[minmax(360px,420px)_minmax(0,1fr)] lg:items-stretch">
        {/* Left: Reservation Form Card */}
        <section className="space-y-5 rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_12px_32px_rgba(36,19,9,0.06)] sm:p-6">
          {/* Choose Branch */}
          <div>
            <label
              htmlFor="resv-branch"
              className="mb-2 flex items-center gap-2 text-sm font-bold text-[#241309]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF1E6] text-[#E0530D]">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Choose Branch</span>
            </label>
            <CustomDropdown
              id="resv-branch"
              name="branchId"
              value={branchId}
              onChange={(val) => {
                setBranchId(val);
                setSelectedTableId("");
                setSelectedSection("all");
                if (!dateManuallySelected) {
                  const nextBranch = eligibleBranches.find((b) => b.id === val) ?? null;
                  setDateStr(
                    resolveInitialReservationDate(nextBranch, durationMinutes)
                  );
                }
              }}
              options={eligibleBranches.map((b) => ({
                value: b.id,
                label: b.name,
                description: b.hoursSummary || undefined,
              }))}
              placeholder="Choose a branch"
            />
          </div>

          {/* Select Date & Time */}
          <div>
            <span className="mb-2 flex items-center gap-2 text-sm font-bold text-[#241309]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF1E6] text-[#E0530D]">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Select Date &amp; Time</span>
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                id="resv-date"
                type="date"
                min={dateBounds.minDate}
                max={dateBounds.maxDate}
                value={dateStr}
                onChange={(e) => {
                  setDateManuallySelected(true);
                  setDateStr(e.target.value);
                }}
                aria-label="Reservation date"
                className="min-h-[46px] w-full rounded-xl border border-[#DFD2C5] bg-white px-3 text-xs font-semibold text-[#241309] outline-none transition focus:border-[#E0530D]"
              />
              <CustomDropdown
                id="resv-time"
                name="timeVal"
                value={effectiveTimeVal}
                disabled={!selectedBranch || !dateStr || timeSlots.length === 0}
                onChange={(val) => setTimeVal(val)}
                options={timeSlots.map((s) => ({ value: s.value, label: s.label }))}
                placeholder={timeSlots.length === 0 ? "No slots" : "Time"}
                emptyText="No open slots remain for this date."
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[#6E5C50]">
              <label htmlFor="resv-duration">Duration</label>
              <CustomDropdown
                id="resv-duration"
                name="durationMinutes"
                ariaLabel="Reservation duration"
                variant="pill"
                align="right"
                value={String(durationMinutes)}
                onChange={(val) => setDurationMinutes(Number(val))}
                options={RESERVATION_DURATION_OPTIONS.map((mins) => ({
                  value: String(mins),
                  label: `${mins} min`,
                }))}
                className="w-auto shrink-0"
                buttonClassName="min-h-[36px] min-w-[92px] rounded-lg px-2.5 py-1 text-[11px] font-semibold"
              />
            </div>
          </div>

          {/* Number of Guests Pills */}
          <div>
            <span className="mb-2 flex items-center gap-2 text-sm font-bold text-[#241309]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF1E6] text-[#E0530D]">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Number of Guests</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {GUEST_PRESETS.map((n) => {
                const selected = !customGroupMode && guestCount === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setCustomGroupMode(false);
                      setGuestCount(n);
                    }}
                    className={`min-h-[40px] min-w-[48px] rounded-full border-2 px-3.5 text-sm font-bold tabular-nums transition ${
                      selected
                        ? "border-[#E0530D] bg-[#FFF5EB] text-[#C84E10]"
                        : "border-[#E4D8CC] bg-white text-[#241309] hover:border-[#D9A788]"
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setCustomGroupMode(true);
                  if (guestCount < 10) setGuestCount(10);
                }}
                className={`min-h-[40px] rounded-full border-2 px-3.5 text-sm font-bold transition ${
                  customGroupMode
                    ? "border-[#E0530D] bg-[#FFF5EB] text-[#C84E10]"
                    : "border-[#E4D8CC] bg-white text-[#241309] hover:border-[#D9A788]"
                }`}
              >
                10+
              </button>
            </div>
            {customGroupMode && (
              <div className="mt-2.5 flex items-center gap-2">
                <label
                  htmlFor="resv-custom-guests"
                  className="text-xs font-semibold text-[#574940]"
                >
                  Exact count (1–{RESERVATION_MAX_GUESTS}):
                </label>
                <input
                  id="resv-custom-guests"
                  type="number"
                  min={1}
                  max={RESERVATION_MAX_GUESTS}
                  value={guestCount}
                  onChange={(e) => {
                    const v = Math.max(
                      1,
                      Math.min(RESERVATION_MAX_GUESTS, Number(e.target.value) || 1)
                    );
                    setGuestCount(v);
                  }}
                  className="h-9 w-20 rounded-xl border border-[#DFD2C5] bg-white px-2.5 text-sm font-bold text-[#241309] tabular-nums outline-none focus:border-[#E0530D]"
                />
              </div>
            )}
          </div>

          {/* Selected Table Summary Card */}
          <div className="rounded-2xl border border-[#ECE1D5] bg-[#FCF9F6] p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E5C50]">
                  Selected Table
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#241309]">
                  {selectedTable
                    ? `${selectedTable.label} (${selectedTable.tableCode})`
                    : availabilityMeta?.statusReason === "NO_TABLES_CONFIGURED"
                      ? "Assigned by branch staff"
                      : "Any available table"}
                </p>
              </div>
              {checking ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#E0530D]" aria-hidden="true" />
              ) : selectedTable ? (
                <button
                  type="button"
                  onClick={() => setSelectedTableId("")}
                  className="rounded-full border border-[#E5D3C2] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#C84E10] hover:border-[#E0530D]"
                >
                  Clear
                </button>
              ) : availabilityMeta?.available ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F6EC] px-2.5 py-0.5 text-[11px] font-bold text-[#14663B]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" aria-hidden="true" />
                  Available
                </span>
              ) : availabilityMeta?.statusReason === "ALL_TABLES_RESERVED" ? (
                <span className="rounded-full bg-[#FCECED] px-2.5 py-0.5 text-[11px] font-bold text-[#991B1B]">
                  Full
                </span>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-[#574940]">
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#E7DCD0] bg-white px-2.5 py-1">
                <Users className="h-3 w-3 text-[#E0530D]" aria-hidden="true" />
                {guestCount} {guestCount === 1 ? "Guest" : "Guests"}
              </span>
              {dateStr && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#E7DCD0] bg-white px-2.5 py-1">
                  <Calendar className="h-3 w-3 text-[#E0530D]" aria-hidden="true" />
                  {formatShortDate(dateStr)}
                </span>
              )}
              {selectedSlot && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#E7DCD0] bg-white px-2.5 py-1">
                  <Clock className="h-3 w-3 text-[#E0530D]" aria-hidden="true" />
                  {selectedSlot.label}
                </span>
              )}
            </div>
          </div>

          {/* Optional Special Request */}
          <div>
            <label
              htmlFor="resv-notes"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#241309]"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#E0530D]" aria-hidden="true" />
              <span>Special Request</span>
              <span className="font-normal text-[#7A685B]">(Optional)</span>
            </label>
            <textarea
              id="resv-notes"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Birthday, high chair, family seating..."
              className="w-full resize-none rounded-xl border border-[#DFD2C5] bg-white px-3 py-2 text-xs text-[#241309] placeholder:text-[#8E7B6D] outline-none focus:border-[#E0530D]"
            />
          </div>

          {overlappingReservation && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#F4D6B8] bg-[#FFF6EC] px-3.5 py-2.5 text-xs font-semibold text-[#7C2D12]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E0530D]" aria-hidden="true" />
              <span>
                Overlaps with{" "}
                <span className="font-mono font-bold">
                  {overlappingReservation.referenceCode}
                </span>
                . Choose another slot or{" "}
                <button
                  type="button"
                  onClick={() => setViewModeOverride("list")}
                  className="underline"
                >
                  manage it
                </button>
                .
              </span>
            </p>
          )}

          {submitError && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#F3C8CD] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={
              submitting ||
              checking ||
              !selectedSlot ||
              Boolean(overlappingReservation) ||
              availabilityMeta?.statusReason === "ALL_TABLES_RESERVED" ||
              availabilityMeta?.statusReason === "EXCEEDS_MAX_CAPACITY"
            }
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E0530D] px-6 text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(224,83,13,0.25)] transition hover:bg-[#C84E10] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Confirming…</span>
              </>
            ) : (
              <>
                <span>Confirm Reservation</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>

          {!customer && (
            <p className="text-center text-[11px] text-[#6E5C50]">
              You&apos;ll be asked to{" "}
              <Link
                href={buildAuthHref("/login", "/reservations")}
                className="font-bold text-[#C84E10] underline underline-offset-2"
              >
                sign in
              </Link>{" "}
              when confirming your booking.
            </p>
          )}
        </section>

        {/* Right: Interactive Table Layout / List View Card */}
        <section className="flex flex-col rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_12px_32px_rgba(36,19,9,0.06)] sm:p-6">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full border border-[#E6D7C8] bg-[#FCF9F6] p-1">
              <button
                type="button"
                onClick={() => setLayoutMode("layout")}
                aria-pressed={layoutMode === "layout"}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition ${
                  layoutMode === "layout"
                    ? "border border-[#E0530D] bg-white text-[#C84E10] shadow-xs"
                    : "text-[#574940] hover:text-[#241309]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Table Layout</span>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("list")}
                aria-pressed={layoutMode === "list"}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition ${
                  layoutMode === "list"
                    ? "border border-[#E0530D] bg-white text-[#C84E10] shadow-xs"
                    : "text-[#574940] hover:text-[#241309]"
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>List View</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {sections.length > 0 && (
                <CustomDropdown
                  id="resv-section-filter"
                  name="selectedSection"
                  ariaLabel="Filter by floor or section"
                  variant="pill"
                  align="left"
                  value={selectedSection}
                  onChange={(val) => setSelectedSection(val)}
                  options={[
                    { value: "all", label: "All Sections" },
                    ...sections.map((sec) => ({ value: sec, label: sec })),
                  ]}
                  className="w-auto shrink-0"
                  buttonClassName="min-h-[38px] max-w-[220px] rounded-xl px-3 text-xs font-bold"
                />
              )}

              {selectedSlot && (
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => setAvailabilityTick((t) => t + 1)}
                  aria-label="Refresh availability"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DFD2C5] bg-white px-3 text-xs font-bold text-[#241309] transition hover:border-[#E0530D] hover:text-[#C84E10] disabled:opacity-55"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${checking ? "animate-spin text-[#E0530D]" : ""}`}
                    aria-hidden="true"
                  />
                  <span>Check Availability</span>
                </button>
              )}
            </div>
          </div>

          {/* Availability Count Summary */}
          {!checking && !availabilityError && availabilityMeta && allTables.length > 0 && (
            <div className="mt-3 space-y-2">
              <p
                role="status"
                aria-live="polite"
                className="text-xs font-semibold text-[#574940]"
              >
                {availabilityMeta.availableTableCount ?? 0} of{" "}
                {availabilityMeta.matchingCapacityCount ?? 0} suitable tables available
                {availabilityMeta.reservedTableCount
                  ? ` · ${availabilityMeta.reservedTableCount} occupied for this slot`
                  : ""}
              </p>

              {availabilityMeta.statusReason === "EXCEEDS_MAX_CAPACITY" && (
                <p
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-[#F4D6B8] bg-[#FFF6EC] px-3 py-2 text-xs font-semibold text-[#7C2D12]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#E0530D]" aria-hidden="true" />
                  <span>
                    No single table seats {guestCount} guests at this branch
                    {availabilityMeta.maxTableCapacity
                      ? ` (largest table seats ${availabilityMeta.maxTableCapacity}).`
                      : "."}
                  </span>
                </p>
              )}

              {availabilityMeta.statusReason === "ALL_TABLES_RESERVED" && (
                <p
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-[#F3C8CD] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#991B1B]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    All suitable tables are already reserved for this time slot. Try another time or date.
                  </span>
                </p>
              )}
            </div>
          )}

          {/* Content Area */}
          <div className="mt-4 flex flex-1 flex-col">
            {checking ? (
              <div className="flex min-h-[340px] flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-[#ECE1D5] bg-[#FAF4EC] text-xs font-semibold text-[#6E5C50]">
                <Loader2 className="h-5 w-5 animate-spin text-[#E0530D]" aria-hidden="true" />
                <span>Checking table availability…</span>
              </div>
            ) : availabilityError ? (
              <div className="flex min-h-[300px] flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-[#F3C8CD] bg-[#FEF2F2] px-6 text-center text-xs font-semibold text-[#991B1B]">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
                <span>{availabilityError}</span>
                <button
                  type="button"
                  onClick={() => setAvailabilityTick((t) => t + 1)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#DC2626]/40 bg-white px-4 text-xs font-bold text-[#991B1B] hover:bg-[#FEE2E2]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            ) : !selectedSlot ? (
              <div className="flex min-h-[340px] flex-1 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#E4D5C5] bg-[#FAF4EC] px-6 py-10 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF1E6] text-[#E0530D]">
                  <Clock className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-1 font-serif text-xl font-bold text-[#241309]">
                  No {durationMinutes}-min slots left on {formatShortDate(dateStr)}
                </h2>
                <p className="max-w-sm text-xs leading-relaxed text-[#6E5C50]">
                  {selectedBranch?.name || "This branch"} doesn&apos;t have remaining {durationMinutes}-minute booking windows for this date. Switch to a shorter duration or check the next open day to view live tables.
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
                  {shorterTodaySlots.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDurationMinutes(60)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E0530D] bg-white px-4 text-xs font-bold text-[#C84E10] hover:bg-[#FFF5EB]"
                    >
                      Try 60 min today
                    </button>
                  )}
                  {nextBookableDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateManuallySelected(true);
                        setDateStr(nextBookableDate);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#E0530D] px-4 text-xs font-bold text-white hover:bg-[#C84E10]"
                    >
                      Check {formatShortDate(nextBookableDate)}
                    </button>
                  )}
                </div>
              </div>
            ) : allTables.length === 0 ? (
              <div className="flex min-h-[340px] flex-1 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#E4D5C5] bg-[#FAF4EC] px-6 py-10 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF1E6] text-[#E0530D]">
                  <LayoutGrid className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-1 font-serif text-xl font-bold text-[#241309]">
                  Table layout coming soon
                </h2>
                <p className="max-w-sm text-xs leading-relaxed text-[#6E5C50]">
                  {selectedBranch?.name || "This branch"} hasn&apos;t published an online table map yet. Submit your reservation request on the left and branch staff will confirm your seating.
                </p>
              </div>
            ) : layoutMode === "layout" ? (
              <div
                className={`relative min-h-[360px] flex-1 overflow-hidden rounded-2xl border-2 border-[#D4C2AF] bg-[#F8EFE3] p-5 ${
                  hasPositionedTables ? "min-h-[460px]" : ""
                }`}
              >
                {hasPositionedTables ? (
                  visibleTables.map((table) => (
                    <InteractiveFloorTable
                      key={table.id}
                      table={table}
                      positioned
                      isSelected={selectedTableId === table.id}
                      onToggle={() =>
                        setSelectedTableId((prev) => (prev === table.id ? "" : table.id))
                      }
                    />
                  ))
                ) : (
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                    {visibleTables.map((table) => (
                      <InteractiveFloorTable
                        key={table.id}
                        table={table}
                        isSelected={selectedTableId === table.id}
                        onToggle={() =>
                          setSelectedTableId((prev) => (prev === table.id ? "" : table.id))
                        }
                      />
                    ))}
                  </div>
                )}

                <div className="pointer-events-none mt-6 flex justify-end">
                  <span className="rounded-lg border border-[#D4C2AF] bg-white/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6E5C50]">
                    {selectedSection === "all" ? "Main Floor" : selectedSection}
                  </span>
                </div>
              </div>
            ) : (
              /* List View */
              <ul className="divide-y divide-[#F0E5DA] rounded-2xl border border-[#ECE1D5]">
                {visibleTables.map((table) => {
                  const isSelected = selectedTableId === table.id;
                  const isReserved = table.status === "reserved";
                  const isTooSmall = table.status === "too_small";
                  const disabled = isReserved || isTooSmall;
                  return (
                    <li key={table.id}>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          setSelectedTableId((prev) => (prev === table.id ? "" : table.id))
                        }
                        className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition ${
                          isSelected
                            ? "bg-[#FFF4E8]"
                            : disabled
                              ? "cursor-not-allowed bg-[#FAF8F5] opacity-70"
                              : "bg-white hover:bg-[#FCF9F6]"
                        }`}
                      >
                        <div>
                          <p className="text-sm font-bold text-[#241309]">
                            {table.label} ({table.tableCode})
                          </p>
                          <p className="text-xs text-[#6E5C50]">
                            {table.section || "Main Floor"} · {table.capacity} seats
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                            isSelected
                              ? "bg-[#E0530D] text-white"
                              : isReserved
                                ? "bg-[#E5E2DF] text-[#57534E]"
                                : isTooSmall
                                  ? "bg-[#F4ECE2] text-[#7A685B]"
                                  : "bg-[#E6F6EC] text-[#14663B]"
                          }`}
                        >
                          {isSelected
                            ? "Selected"
                            : isReserved
                              ? "Occupied"
                              : isTooSmall
                                ? "Too small"
                                : "Available"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Legend */}
          {allTables.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#574940]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3.5 w-3.5 rounded-[4px] border border-[#86C77F] bg-[#DCF5D8]" aria-hidden="true" />
                Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3.5 w-3.5 rounded-[4px] border border-[#E0530D] bg-[#FFE4CE]" aria-hidden="true" />
                Selected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3.5 w-3.5 rounded-[4px] border border-[#C8C3BE] bg-[#E5E2DF]" aria-hidden="true" />
                Occupied
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#6E5C50]" aria-hidden="true" />
                {guestCount}+ seats needed
              </span>
            </div>
          )}

          {availabilityMeta?.statusReason === "EXCEEDS_MAX_CAPACITY" && (
            <p className="mt-3 flex items-center gap-2 rounded-xl border border-[#F4D6B8] bg-[#FFF6EC] px-3.5 py-2.5 text-xs font-semibold text-[#7C2D12]">
              <XCircle className="h-4 w-4 shrink-0 text-[#E0530D]" aria-hidden="true" />
              <span>
                No single table fits {guestCount} guests
                {availabilityMeta.maxTableCapacity
                  ? ` (largest table seats ${availabilityMeta.maxTableCapacity})`
                  : ""}
                . You can still submit a request for group seating.
              </span>
            </p>
          )}
        </section>
      </div>
      </div>
    </form>
  );
}
