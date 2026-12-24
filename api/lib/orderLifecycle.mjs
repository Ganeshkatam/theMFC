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

// --- Batch 20 (DB-GAP-001): Separate Payment Method & Payment Status ---
export const PAYMENT_METHODS = Object.freeze(["cod", "pay_at_counter"]);

export const PAYMENT_STATUSES = Object.freeze([
  "unpaid",
  "pending",
  "paid",
  "refunded",
  "failed",
]);

export const DEFAULT_PAYMENT_STATUS = "unpaid";

export function defaultPaymentMethodForFulfillment(fulfillment) {
  return fulfillment === "delivery" ? "cod" : "pay_at_counter";
}

/**
 * Resolve and validate payment_method against fulfillment mode.
 * Never accepts or trusts a client-provided payment_status.
 */
export function resolveOrderPayment({ fulfillment, requestedPaymentMethod } = {}) {
  const defaultMethod = defaultPaymentMethodForFulfillment(fulfillment);
  const raw =
    requestedPaymentMethod !== undefined && requestedPaymentMethod !== null
      ? String(requestedPaymentMethod).trim().toLowerCase()
      : "";

  const method = raw || defaultMethod;
  if (!PAYMENT_METHODS.includes(method)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_PAYMENT_METHOD",
      error: `Unsupported payment method '${method}'. Allowed in V1: ${PAYMENT_METHODS.join(", ")}.`,
    };
  }

  if (fulfillment === "delivery" && method !== "cod") {
    return {
      ok: false,
      status: 400,
      code: "INCOMPATIBLE_PAYMENT_METHOD",
      error: "Delivery orders must use Cash on Delivery (cod) in V1.",
    };
  }
  if ((fulfillment === "pickup" || fulfillment === "dine_in") && method !== "pay_at_counter") {
    return {
      ok: false,
      status: 400,
      code: "INCOMPATIBLE_PAYMENT_METHOD",
      error: "Pickup and dine-in orders must use pay_at_counter in V1.",
    };
  }

  return {
    ok: true,
    paymentMethod: method,
    paymentStatus: DEFAULT_PAYMENT_STATUS,
  };
}

/**
 * Pure validator for V1 cash collection recording (Batch 22B + P1 integrity fix).
 *
 * Rules:
 *   - Only ACCEPTED orders may have payment collected.
 *   - Already-paid orders are rejected (409 PAYMENT_ALREADY_COLLECTED).
 *   - Only unpaid/pending orders may transition to paid.
 *   - Actor-to-method separation:
 *       * rider -> cod ONLY (delivery must be PICKED_UP or DELIVERED)
 *       * staff -> pay_at_counter ONLY
 *   - Authoritative server-side total enforcement:
 *       * Rejects orders with unresolved/unlisted pricing (409 UNRESOLVED_ORDER_PRICING)
 *       * Rejects zero or negative payable totals (409 INVALID_PAYABLE_TOTAL)
 *       * Requires client-supplied amountInr (if provided) to equal payableAmountInr exactly
 *         (400 UNDERPAYMENT_NOT_ALLOWED / 400 OVERPAYMENT_NOT_ALLOWED)
 *       * Defaults to server-derived payableAmountInr when amountInr is omitted
 */
export function evaluatePaymentCollection({
  orderStatus,
  paymentMethod,
  currentPaymentStatus,
  actorType,
  deliveryStatus = null,
  knownSubtotal = 0,
  payableAmountInr = undefined,
  hasUnlistedRates = false,
  hasNullLineSubtotal = false,
  amountInr = undefined,
} = {}) {
  if (orderStatus !== "ACCEPTED") {
    return {
      ok: false,
      status: 409,
      code: "ORDER_NOT_ACCEPTED",
      error: "Payment can only be collected for accepted orders.",
    };
  }

  if (deliveryStatus === "CANCELLED") {
    return {
      ok: false,
      status: 409,
      code: "DELIVERY_CANCELLED",
      error: "Cannot collect payment for a cancelled delivery.",
    };
  }

  if (currentPaymentStatus === "paid") {
    return {
      ok: false,
      status: 409,
      code: "PAYMENT_ALREADY_COLLECTED",
      error: "Payment has already been collected for this order.",
    };
  }

  if (currentPaymentStatus !== "unpaid" && currentPaymentStatus !== "pending") {
    return {
      ok: false,
      status: 409,
      code: "INVALID_PAYMENT_STATE",
      error: `Cannot collect payment when status is '${String(currentPaymentStatus)}'.`,
    };
  }

  if (actorType === "rider") {
    if (paymentMethod !== "cod") {
      return {
        ok: false,
        status: 403,
        code: "PAYMENT_METHOD_ROLE_MISMATCH",
        error: "Riders can only record collection for Cash on Delivery (cod) orders.",
      };
    }
    if (deliveryStatus !== "PICKED_UP" && deliveryStatus !== "DELIVERED") {
      return {
        ok: false,
        status: 409,
        code: "DELIVERY_NOT_READY_FOR_COLLECTION",
        error: "COD payment can only be collected after the order is picked up.",
      };
    }
  } else if (actorType === "staff") {
    if (paymentMethod !== "pay_at_counter") {
      return {
        ok: false,
        status: 403,
        code: "PAYMENT_METHOD_ROLE_MISMATCH",
        error: "Branch staff can only record collection for pay_at_counter orders in V1.",
      };
    }
  } else {
    return {
      ok: false,
      status: 403,
      code: "INVALID_COLLECTOR_TYPE",
      error: "Unauthorized payment collector.",
    };
  }

  if (hasUnlistedRates || hasNullLineSubtotal) {
    return {
      ok: false,
      status: 409,
      code: "UNRESOLVED_ORDER_PRICING",
      error: "Order total is incomplete because one or more items have unlisted prices. Resolve pricing before recording payment.",
    };
  }

  const authoritativeTotal = Number(
    payableAmountInr !== undefined ? payableAmountInr : knownSubtotal ?? 0
  );
  if (!Number.isInteger(authoritativeTotal) || authoritativeTotal <= 0 || authoritativeTotal > 1_000_000) {
    return {
      ok: false,
      status: 409,
      code: "INVALID_PAYABLE_TOTAL",
      error: "Order payable total must be a whole number greater than zero before recording payment.",
    };
  }

  const hasClientAmount =
    amountInr !== undefined && amountInr !== null && amountInr !== "";
  if (hasClientAmount) {
    const submitted = Number(amountInr);
    if (!Number.isInteger(submitted) || submitted < 0 || submitted > 1_000_000) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_COLLECTION_AMOUNT",
        error: "Collected amount must be a whole number (INR) of 0 or more.",
      };
    }
    if (submitted < authoritativeTotal) {
      return {
        ok: false,
        status: 400,
        code: "UNDERPAYMENT_NOT_ALLOWED",
        error: `Collected amount (₹${submitted}) is less than the payable order total (₹${authoritativeTotal}). Partial payments are not supported in V1.`,
      };
    }
    if (submitted > authoritativeTotal) {
      return {
        ok: false,
        status: 400,
        code: "OVERPAYMENT_NOT_ALLOWED",
        error: `Collected amount (₹${submitted}) exceeds the payable order total (₹${authoritativeTotal}).`,
      };
    }
  }

  return {
    ok: true,
    fromStatus: currentPaymentStatus,
    toStatus: "paid",
    amountInr: authoritativeTotal,
  };
}
