/**
 * MFC V1 Canonical Order Lifecycle & Transition Policy (Batch 4).
 *
 * Canonical V1 statuses:
 *   - SUBMITTED: Initial state when an order is created.
 *   - ACCEPTED:  Approved by authorized branch staff (terminal for Batch 4 review stage).
 *   - REJECTED:  Declined by authorized branch staff with reason (terminal).
 *
 * No arbitrary status updates are allowed. Downstream kitchen/handover/delivery
 * states will be added strictly in later batches.
 */

export const CANONICAL_ORDER_STATUSES = Object.freeze([
  "SUBMITTED",
  "ACCEPTED",
  "REJECTED",
]);

export const INITIAL_ORDER_STATUS = "SUBMITTED";

export const TERMINAL_ORDER_STATUSES = Object.freeze([
  "ACCEPTED",
  "REJECTED",
]);

export const ACTIVE_ORDER_STATUSES = Object.freeze([
  "SUBMITTED",
  "ACCEPTED",
]);

export const ALLOWED_ORDER_TRANSITIONS = Object.freeze({
  SUBMITTED: new Set(["ACCEPTED", "REJECTED"]),
  ACCEPTED: new Set([]),
  REJECTED: new Set([]),
});

export const ORDER_STATUS_MESSAGES = Object.freeze({
  SUBMITTED: "Your order has been submitted and is awaiting branch review.",
  ACCEPTED: "Your order has been accepted by the branch.",
  REJECTED: "Your order was rejected by the branch.",
});

/**
 * Safe one-way mapping for migrating pre-V1 legacy statuses while preserving
 * the original value in `legacy_status` for lossless rollback/audit.
 */
export const LEGACY_STATUS_MAP = Object.freeze({
  ORDER_PLACED: "SUBMITTED",
  CONFIRMED: "ACCEPTED",
  PREPARING: "ACCEPTED",
  READY_FOR_PICKUP: "ACCEPTED",
  OUT_FOR_DELIVERY: "ACCEPTED",
  DELIVERED: "ACCEPTED",
  CANCELLED: "REJECTED",
});

export function isCanonicalOrderStatus(status) {
  return (
    typeof status === "string" && CANONICAL_ORDER_STATUSES.includes(status)
  );
}

export function isTerminalOrderStatus(status) {
  return (
    typeof status === "string" && TERMINAL_ORDER_STATUSES.includes(status)
  );
}

export function mapLegacyStatus(status) {
  if (isCanonicalOrderStatus(status)) return status;
  if (typeof status === "string" && LEGACY_STATUS_MAP[status]) {
    return LEGACY_STATUS_MAP[status];
  }
  return null;
}

/**
 * Pure deterministic transition validator used by both the transition service
 * and unit tests.
 */
export function evaluateOrderTransition({
  currentStatus,
  nextStatus,
  expectedCurrentStatus = undefined,
  reason = undefined,
}) {
  if (!isCanonicalOrderStatus(nextStatus)) {
    return {
      allowed: false,
      status: 400,
      code: "INVALID_ORDER_STATUS",
      error: `Invalid order status '${String(nextStatus)}'. Allowed: ${CANONICAL_ORDER_STATUSES.join(", ")}.`,
    };
  }

  if (!isCanonicalOrderStatus(currentStatus)) {
    return {
      allowed: false,
      status: 409,
      code: "INVALID_CURRENT_STATE",
      error: `Order is in non-canonical state '${String(currentStatus)}'.`,
    };
  }

  if (
    expectedCurrentStatus !== undefined &&
    expectedCurrentStatus !== null &&
    expectedCurrentStatus !== ""
  ) {
    if (!isCanonicalOrderStatus(expectedCurrentStatus)) {
      return {
        allowed: false,
        status: 400,
        code: "INVALID_EXPECTED_STATUS",
        error: `Invalid expectedCurrentStatus '${String(expectedCurrentStatus)}'.`,
      };
    }
    if (currentStatus !== expectedCurrentStatus) {
      return {
        allowed: false,
        status: 409,
        code: "ORDER_STATE_CONFLICT",
        error: `Order state mismatch: expected ${expectedCurrentStatus}, found ${currentStatus}.`,
        from: currentStatus,
        to: nextStatus,
      };
    }
  }

  const allowedTargets = ALLOWED_ORDER_TRANSITIONS[currentStatus];
  if (!allowedTargets || !allowedTargets.has(nextStatus)) {
    return {
      allowed: false,
      status: 409,
      code: isTerminalOrderStatus(currentStatus)
        ? "ORDER_ALREADY_FINALIZED"
        : "INVALID_ORDER_TRANSITION",
      error: `Cannot transition order from ${currentStatus} to ${nextStatus}.`,
      from: currentStatus,
      to: nextStatus,
    };
  }

  const cleanReason =
    typeof reason === "string" ? reason.trim().slice(0, 500) : "";
  if (nextStatus === "REJECTED" && cleanReason.length < 3) {
    return {
      allowed: false,
      status: 400,
      code: "REJECTION_REASON_REQUIRED",
      error: "A rejection reason of at least 3 characters is required.",
    };
  }

  return {
    allowed: true,
    from: currentStatus,
    to: nextStatus,
    reason: cleanReason || null,
    customerMessage:
      nextStatus === "REJECTED" && cleanReason
        ? `Your order was rejected: ${cleanReason}`
        : ORDER_STATUS_MESSAGES[nextStatus],
  };
}
