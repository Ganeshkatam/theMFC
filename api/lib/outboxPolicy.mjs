/**
 * MFC V1 Transactional Outbox Policy & Template Rendering (Batch 7).
 */

export const OUTBOX_STATUSES = Object.freeze([
  "PENDING",
  "PROCESSING",
  "SENT",
  "FAILED",
  "DEAD_LETTER",
]);

export const OUTBOX_EVENT_TYPES = Object.freeze([
  "ORDER_SUBMITTED",
  "ORDER_ACCEPTED",
  "ORDER_REJECTED",
  "KITCHEN_READY",
  "RIDER_ASSIGNED",
  "RIDER_REASSIGNED",
  "DELIVERY_ACCEPTED",
  "DELIVERY_PICKED_UP",
  "DELIVERY_DELIVERED",
  "PICKUP_COMPLETED",
]);

export const DEFAULT_MAX_ATTEMPTS = 5;
export const DEFAULT_BASE_BACKOFF_MS = 5_000;
export const DEFAULT_MAX_BACKOFF_MS = 300_000; // 5 min cap

export function computeBackoffMs(
  attemptCount,
  { baseMs = DEFAULT_BASE_BACKOFF_MS, maxMs = DEFAULT_MAX_BACKOFF_MS } = {}
) {
  const safeAttempt = Math.max(1, Number(attemptCount) || 1);
  const raw = baseMs * Math.pow(2, safeAttempt - 1);
  return Math.min(maxMs, Math.max(baseMs, Math.round(raw)));
}

export function decideRetryOutcome({
  attemptCount,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  errorMessage = "Unknown error",
  nowMs = Date.now(),
  baseMs = DEFAULT_BASE_BACKOFF_MS,
  maxMs = DEFAULT_MAX_BACKOFF_MS,
}) {
  const safeError = String(errorMessage || "Unknown error").slice(0, 500);
  if (attemptCount >= maxAttempts) {
    return {
      status: "DEAD_LETTER",
      nextAttemptAt: null,
      deadLetteredAt: new Date(nowMs).toISOString(),
      lastError: safeError,
    };
  }
  const delayMs = computeBackoffMs(attemptCount, { baseMs, maxMs });
  return {
    status: "FAILED",
    nextAttemptAt: new Date(nowMs + delayMs).toISOString(),
    deadLetteredAt: null,
    lastError: safeError,
    delayMs,
  };
}

/**
 * Safe placeholder renderer — never uses eval or Function constructor.
 */
export function renderNotificationTemplate(template, vars = {}) {
  return String(template || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const val = vars[key];
    return val !== undefined && val !== null ? String(val) : "";
  });
}

/**
 * Strips any personal rider contact info before exposing delivery info to customers.
 */
export function sanitizeRiderForCustomer(riderRow) {
  if (!riderRow) return null;
  const fullName = String(riderRow.name || "").trim();
  const firstName = fullName.split(/\s+/)[0] || "Delivery Partner";
  return {
    assigned: true,
    firstName,
  };
}
