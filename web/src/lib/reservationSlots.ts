/**
 * Pure reservation helpers aligned strictly with api/lib/reservationPolicy.mjs
 * and live branch operating hours from /store.
 * Zero fake availability, zero hardcoded hours, zero instant-confirmation promises.
 */

export const V1_RESERVATION_BRANCH_KEYS = new Set([
  "thagarapuvalasa",
  "sangivalasa",
]);

export const RESERVATION_MIN_GUESTS = 1;
export const RESERVATION_MAX_GUESTS = 20;
export const RESERVATION_DEFAULT_DURATION_MINUTES = 90;
export const RESERVATION_DURATION_OPTIONS = [60, 90, 120] as const;
export const RESERVATION_MAX_ADVANCE_DAYS = 90;
export const RESERVATION_SLOT_STEP_MINUTES = 30;
const IST_OFFSET_MS = 5.5 * 60 * 60_000;
const LEAD_TIME_BUFFER_MS = 15 * 60_000;

export interface ReservationBranchLike {
  id: string;
  slug?: string;
  name: string;
  active?: boolean;
  openHour: number;
  openMinute: number;
  closeHour: number;
  closeMinute: number;
  hoursSummary?: string;
  isHoursVerified?: boolean;
}

export interface ReservationTimeSlot {
  value: string; // HH:MM (24h IST)
  label: string; // e.g., 7:30 PM
  startIso: string; // UTC ISO string matching +05:30
}

export function filterReservationBranches<T extends ReservationBranchLike>(
  branches: T[]
): T[] {
  if (!Array.isArray(branches)) return [];
  return branches.filter((branch) => {
    const idKey = String(branch.id || "").trim().toLowerCase();
    const slugKey = String(branch.slug || "").trim().toLowerCase();
    const isV1 =
      V1_RESERVATION_BRANCH_KEYS.has(idKey) ||
      V1_RESERVATION_BRANCH_KEYS.has(slugKey);
    return isV1 && branch.active !== false;
  });
}

export function formatIstDateString(utcMs: number): string {
  const shifted = new Date(utcMs + IST_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getReservationDateBounds(nowMs = Date.now()): {
  minDate: string;
  maxDate: string;
} {
  return {
    minDate: formatIstDateString(nowMs),
    maxDate: formatIstDateString(nowMs + RESERVATION_MAX_ADVANCE_DAYS * 24 * 60 * 60_000),
  };
}

export function toIstTimestampIso(dateStr: string, timeHHMM: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(timeHHMM)) {
    return "";
  }
  const parsed = new Date(`${dateStr}T${timeHHMM}:00+05:30`);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

function formatSlotTimeLabel(totalMinutes: number): string {
  const hh = Math.floor(totalMinutes / 60) % 24;
  const mm = totalMinutes % 60;
  const period = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${period}`;
}

export function buildBranchTimeSlots(
  branch: ReservationBranchLike | null | undefined,
  dateStr: string,
  durationMinutes = RESERVATION_DEFAULT_DURATION_MINUTES,
  nowMs = Date.now()
): ReservationTimeSlot[] {
  if (!branch || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return [];
  const openH = Number(branch.openHour);
  const openM = Number(branch.openMinute);
  const closeH = Number(branch.closeHour);
  const closeM = Number(branch.closeMinute);
  if (
    !Number.isFinite(openH) ||
    !Number.isFinite(openM) ||
    !Number.isFinite(closeH) ||
    !Number.isFinite(closeM)
  ) {
    return [];
  }

  const startMin = Math.round(openH * 60 + openM);
  const closeMin = Math.round(closeH * 60 + closeM);
  const safeDuration = Math.max(30, Math.min(240, Math.round(durationMinutes)));
  if (closeMin <= startMin + safeDuration) return [];

  const { minDate, maxDate } = getReservationDateBounds(nowMs);
  if (dateStr < minDate || dateStr > maxDate) return [];

  const maxFutureMs = nowMs + RESERVATION_MAX_ADVANCE_DAYS * 24 * 60 * 60_000;
  const earliestAllowedMs = nowMs + LEAD_TIME_BUFFER_MS;
  const slots: ReservationTimeSlot[] = [];

  for (let mins = startMin; mins + safeDuration <= closeMin; mins += RESERVATION_SLOT_STEP_MINUTES) {
    const hh = String(Math.floor(mins / 60)).padStart(2, "0");
    const mm = String(mins % 60).padStart(2, "0");
    const value = `${hh}:${mm}`;
    const startIso = toIstTimestampIso(dateStr, value);
    if (!startIso) continue;
    const ms = Date.parse(startIso);
    if (ms < earliestAllowedMs || ms > maxFutureMs) continue;
    slots.push({
      value,
      label: formatSlotTimeLabel(mins),
      startIso,
    });
  }

  return slots;
}

/**
 * Returns today (IST) when at least one valid slot remains; otherwise advances
 * to tomorrow (if within the 90-day window and slots exist) so late-evening
 * visitors immediately see bookable availability and published tables.
 */
export function resolveInitialReservationDate(
  branch: ReservationBranchLike | null | undefined,
  durationMinutes = RESERVATION_DEFAULT_DURATION_MINUTES,
  nowMs = Date.now()
): string {
  const { minDate, maxDate } = getReservationDateBounds(nowMs);
  if (!branch) return minDate;
  if (buildBranchTimeSlots(branch, minDate, durationMinutes, nowMs).length > 0) {
    return minDate;
  }
  const tomorrow = formatIstDateString(nowMs + 24 * 60 * 60_000);
  if (
    tomorrow <= maxDate &&
    buildBranchTimeSlots(branch, tomorrow, durationMinutes, nowMs).length > 0
  ) {
    return tomorrow;
  }
  return minDate;
}

export function describeServerReservationOutcome(status?: string | null): {
  isConfirmed: boolean;
  title: string;
  description: string;
} {
  const s = String(status || "").trim().toUpperCase();
  if (s === "CONFIRMED") {
    return {
      isConfirmed: true,
      title: "Reservation confirmed",
      description:
        "Your table reservation has been confirmed by the branch. View or manage it anytime in My Account → Reservations.",
    };
  }
  if (s === "PENDING") {
    return {
      isConfirmed: false,
      title: "Reservation request submitted",
      description:
        "Your booking is pending confirmation by branch staff. It is not confirmed until approved — track status or cancel anytime in My Account → Reservations.",
    };
  }
  const clean = s
    ? s.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())
    : "Submitted";
  return {
    isConfirmed: false,
    title: `Reservation status: ${clean}`,
    description:
      "Check the latest status of your reservation in My Account → Reservations.",
  };
}
