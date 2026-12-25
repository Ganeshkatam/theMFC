/**
 * Canonical MFC V1 Table Reservation Lifecycle & Validation Policy (Phase 3).
 *
 * Reservations are strictly distinct from physical dining tables and active
 * dine-in sessions. A reservation becomes an OPEN dine-in session ONLY through
 * the authorized staff check-in transition.
 */
export const RESERVATION_STATUSES = Object.freeze([
  "PENDING",
  "CONFIRMED",
  "REJECTED",
  "CANCELLED",
  "CHECKED_IN",
  "COMPLETED",
  "NO_SHOW",
]);

export const ACTIVE_RESERVATION_STATUSES = Object.freeze([
  "PENDING",
  "CONFIRMED",
  "CHECKED_IN",
]);

export const TERMINAL_RESERVATION_STATUSES = Object.freeze([
  "REJECTED",
  "CANCELLED",
  "COMPLETED",
  "NO_SHOW",
]);

export const DEFAULT_RESERVATION_DURATION_MIN = 90;
export const MIN_RESERVATION_DURATION_MIN = 30;
export const MAX_RESERVATION_DURATION_MIN = 240;
export const MAX_GUEST_COUNT = 20;

export const ALLOWED_RESERVATION_TRANSITIONS = Object.freeze({
  PENDING: Object.freeze(["CONFIRMED", "REJECTED", "CANCELLED"]),
  CONFIRMED: Object.freeze(["CONFIRMED", "CHECKED_IN", "CANCELLED", "NO_SHOW"]),
  CHECKED_IN: Object.freeze(["COMPLETED"]),
  REJECTED: Object.freeze([]),
  CANCELLED: Object.freeze([]),
  COMPLETED: Object.freeze([]),
  NO_SHOW: Object.freeze([]),
});

export function canTransitionReservation(fromStatus, toStatus) {
  const allowed = ALLOWED_RESERVATION_TRANSITIONS[fromStatus];
  return Array.isArray(allowed) && allowed.includes(toStatus);
}

export function validateReservationWindow(
  rawStart,
  rawDurationMinutes = DEFAULT_RESERVATION_DURATION_MIN,
  { allowPastForTests = false, nowMs = Date.now() } = {}
) {
  const startStr = String(rawStart || "").trim();
  const startDate = new Date(startStr);
  if (!startStr || Number.isNaN(startDate.getTime())) {
    return {
      ok: false,
      code: "INVALID_RESERVATION_TIME",
      error: "A valid reservation date and time is required.",
    };
  }
  const duration = Number(rawDurationMinutes);
  if (
    !Number.isInteger(duration) ||
    duration < MIN_RESERVATION_DURATION_MIN ||
    duration > MAX_RESERVATION_DURATION_MIN
  ) {
    return {
      ok: false,
      code: "INVALID_RESERVATION_TIME",
      error: `Duration must be between ${MIN_RESERVATION_DURATION_MIN} and ${MAX_RESERVATION_DURATION_MIN} minutes.`,
    };
  }
  if (!allowPastForTests && startDate.getTime() < nowMs - 5 * 60_000) {
    return {
      ok: false,
      code: "INVALID_RESERVATION_TIME",
      error: "Reservation time must be in the future.",
    };
  }
  const maxFutureMs = nowMs + 90 * 24 * 60 * 60_000;
  if (startDate.getTime() > maxFutureMs) {
    return {
      ok: false,
      code: "INVALID_RESERVATION_TIME",
      error: "Reservations can be booked up to 90 days in advance.",
    };
  }
  const endDate = new Date(startDate.getTime() + duration * 60_000);
  return {
    ok: true,
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
    durationMinutes: duration,
  };
}

export function validateCreateReservationInput(body = {}, opts = {}) {
  const branchId = String(body.branchId || "").trim();
  if (!branchId) {
    return {
      ok: false,
      code: "INVALID_RESERVATION",
      error: "branchId is required.",
    };
  }

  const guestCount = Number(body.guestCount);
  if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > MAX_GUEST_COUNT) {
    return {
      ok: false,
      code: "INVALID_RESERVATION",
      error: `Guest count must be a whole number between 1 and ${MAX_GUEST_COUNT}.`,
    };
  }

  const windowCheck = validateReservationWindow(
    body.reservationStart,
    body.durationMinutes ?? DEFAULT_RESERVATION_DURATION_MIN,
    opts
  );
  if (!windowCheck.ok) return windowCheck;

  const tableId =
    typeof body.tableId === "string" && body.tableId.trim()
      ? body.tableId.trim().slice(0, 80)
      : null;

  const notes =
    typeof body.notes === "string" && body.notes.trim()
      ? body.notes.trim().slice(0, 500)
      : null;

  return {
    ok: true,
    branchId,
    guestCount,
    tableId,
    notes,
    startIso: windowCheck.startIso,
    endIso: windowCheck.endIso,
  };
}
