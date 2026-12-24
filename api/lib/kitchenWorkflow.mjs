/**
 * MFC V1 Kitchen Ticket Workflow & State Machine (Batch 5).
 *
 * Strictly separate from canonical order lifecycle states (SUBMITTED/ACCEPTED/REJECTED).
 * Permitted transitions:
 *   QUEUED -> IN_PREPARATION -> READY
 */

export const KITCHEN_TICKET_STATUSES = Object.freeze([
  "QUEUED",
  "IN_PREPARATION",
  "READY",
  "CANCELLED",
]);

export const INITIAL_KITCHEN_STATUS = "QUEUED";

export const ALLOWED_KITCHEN_TRANSITIONS = Object.freeze({
  QUEUED: new Set(["IN_PREPARATION"]),
  IN_PREPARATION: new Set(["READY"]),
  READY: new Set([]),
  CANCELLED: new Set([]),
});

export function isValidKitchenStatus(status) {
  return typeof status === "string" && KITCHEN_TICKET_STATUSES.includes(status);
}

export function evaluateKitchenTransition({
  currentStatus,
  nextStatus,
  expectedCurrentStatus = undefined,
}) {
  if (!isValidKitchenStatus(nextStatus)) {
    return {
      allowed: false,
      status: 400,
      code: "INVALID_KITCHEN_STATUS",
      error: `Invalid kitchen ticket status '${String(nextStatus)}'. Allowed: ${KITCHEN_TICKET_STATUSES.join(", ")}.`,
    };
  }

  if (!isValidKitchenStatus(currentStatus)) {
    return {
      allowed: false,
      status: 409,
      code: "INVALID_CURRENT_KITCHEN_STATE",
      error: `Ticket is in invalid state '${String(currentStatus)}'.`,
    };
  }

  if (
    expectedCurrentStatus !== undefined &&
    expectedCurrentStatus !== null &&
    expectedCurrentStatus !== ""
  ) {
    if (!isValidKitchenStatus(expectedCurrentStatus)) {
      return {
        allowed: false,
        status: 400,
        code: "INVALID_EXPECTED_KITCHEN_STATUS",
        error: `Invalid expectedCurrentStatus '${String(expectedCurrentStatus)}'.`,
      };
    }
    if (currentStatus !== expectedCurrentStatus) {
      return {
        allowed: false,
        status: 409,
        code: "KITCHEN_STATE_CONFLICT",
        error: `Ticket state mismatch: expected ${expectedCurrentStatus}, found ${currentStatus}.`,
        from: currentStatus,
        to: nextStatus,
      };
    }
  }

  const allowed = ALLOWED_KITCHEN_TRANSITIONS[currentStatus];
  if (!allowed || !allowed.has(nextStatus)) {
    return {
      allowed: false,
      status: 409,
      code:
        currentStatus === "READY"
          ? "TICKET_ALREADY_READY"
          : "INVALID_KITCHEN_TRANSITION",
      error: `Cannot move kitchen ticket from ${currentStatus} to ${nextStatus}.`,
      from: currentStatus,
      to: nextStatus,
    };
  }

  return {
    allowed: true,
    from: currentStatus,
    to: nextStatus,
  };
}

/**
 * Single canonical predicate determining whether a dine-in order may be quoted
 * or placed against a dining table and session.
 *
 * Enforces:
 *  - Table exists and is active === true AND available === true
 *  - Session exists, is status === "OPEN"
 *  - Session belongs to the exact table and branch (when expected IDs provided)
 */
export function canPlaceDineInOrder({
  table = null,
  session = null,
  expectedBranchId = null,
  expectedTableId = null,
} = {}) {
  if (!table) {
    return {
      ok: false,
      status: 404,
      code: "TABLE_NOT_FOUND",
      error: "Dining table not found.",
    };
  }
  if (!session) {
    return {
      ok: false,
      status: 404,
      code: "SESSION_NOT_FOUND",
      error: "Dine-in session not found.",
    };
  }
  if (expectedBranchId && session.branchId !== expectedBranchId) {
    return {
      ok: false,
      status: 403,
      code: "SESSION_BRANCH_MISMATCH",
      error: "Dine-in session does not belong to this branch.",
    };
  }
  if (table.branchId !== session.branchId) {
    return {
      ok: false,
      status: 403,
      code: "SESSION_BRANCH_MISMATCH",
      error: "Dine-in session does not belong to this table's branch.",
    };
  }
  if (
    session.tableId !== table.id ||
    (expectedTableId && session.tableId !== expectedTableId)
  ) {
    return {
      ok: false,
      status: 409,
      code: "TABLE_SESSION_MISMATCH",
      error: "Dine-in session does not belong to this table.",
    };
  }
  if (table.active !== true) {
    return {
      ok: false,
      status: 409,
      code: "TABLE_INACTIVE",
      error: "This dining table is inactive and cannot accept dine-in orders.",
    };
  }
  if (table.available !== true) {
    return {
      ok: false,
      status: 409,
      code: "TABLE_UNAVAILABLE",
      error: "This dining table is currently unavailable for dine-in orders.",
    };
  }
  if (session.status !== "OPEN") {
    return {
      ok: false,
      status: 409,
      code: "SESSION_CLOSED",
      error: "Cannot place an order on a closed dine-in session.",
    };
  }
  return { ok: true };
}
