import crypto from "node:crypto";

/**
 * MFC V1 Delivery Workflow & Verification Helpers (Batch 6).
 *
 * Strictly separate from canonical order lifecycle (SUBMITTED/ACCEPTED/REJECTED)
 * and kitchen ticket workflow (QUEUED/IN_PREPARATION/READY).
 *
 * Permitted delivery transitions:
 *   UNASSIGNED -> ASSIGNED
 *   ASSIGNED   -> ACCEPTED | UNASSIGNED (reassignment/unassign before pickup)
 *   ACCEPTED   -> PICKED_UP | UNASSIGNED (reassignment/unassign before pickup)
 *   PICKED_UP  -> DELIVERED
 *   DELIVERED  -> (terminal)
 */

export const DELIVERY_STATUSES = Object.freeze([
  "UNASSIGNED",
  "ASSIGNED",
  "ACCEPTED",
  "PICKED_UP",
  "DELIVERED",
  "CANCELLED",
]);

export const INITIAL_DELIVERY_STATUS = "UNASSIGNED";

export const RIDER_ACCOUNT_STATUSES = Object.freeze([
  "active",
  "suspended",
  "revoked",
]);

export const ALLOWED_DELIVERY_TRANSITIONS = Object.freeze({
  UNASSIGNED: new Set(["ASSIGNED"]),
  ASSIGNED: new Set(["ACCEPTED", "UNASSIGNED"]),
  ACCEPTED: new Set(["PICKED_UP", "UNASSIGNED"]),
  PICKED_UP: new Set(["DELIVERED"]),
  DELIVERED: new Set([]),
  CANCELLED: new Set([]),
});

export function isValidDeliveryStatus(status) {
  return typeof status === "string" && DELIVERY_STATUSES.includes(status);
}

export function isValidRiderStatus(status) {
  return typeof status === "string" && RIDER_ACCOUNT_STATUSES.includes(status);
}

export function normalizeLatLngPair(latitude, longitude) {
  const lat = typeof latitude === "number" ? latitude : Number(latitude);
  const lng = typeof longitude === "number" ? longitude : Number(longitude);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return {
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
  };
}

export function parseCoordsFromAddress(address) {
  if (typeof address !== "string" || !address) return null;
  const match = address.match(/\(\s*Pin:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/i);
  if (!match) return null;
  return normalizeLatLngPair(Number(match[1]), Number(match[2]));
}

export function validateRiderLocationInput(body) {
  const rawLat = body?.latitude ?? body?.lat;
  const rawLng = body?.longitude ?? body?.lng;
  if (
    typeof rawLat !== "number" ||
    typeof rawLng !== "number" ||
    !Number.isFinite(rawLat) ||
    !Number.isFinite(rawLng) ||
    rawLat < -90 ||
    rawLat > 90 ||
    rawLng < -180 ||
    rawLng > 180
  ) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_COORDINATES",
      error: "Valid numeric latitude (-90..90) and longitude (-180..180) are required.",
    };
  }

  let heading = null;
  if (body?.heading !== undefined && body?.heading !== null) {
    if (
      typeof body.heading !== "number" ||
      !Number.isFinite(body.heading) ||
      body.heading < 0 ||
      body.heading > 360
    ) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_HEADING",
        error: "heading must be between 0 and 360 degrees.",
      };
    }
    heading = Number(body.heading.toFixed(2));
  }

  let accuracyM = null;
  if (body?.accuracyM !== undefined && body?.accuracyM !== null) {
    if (
      typeof body.accuracyM !== "number" ||
      !Number.isFinite(body.accuracyM) ||
      body.accuracyM < 0 ||
      body.accuracyM > 5000
    ) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_ACCURACY",
        error: "accuracyM must be between 0 and 5000 meters.",
      };
    }
    accuracyM = Number(body.accuracyM.toFixed(1));
  }

  return {
    ok: true,
    latitude: Number(rawLat.toFixed(6)),
    longitude: Number(rawLng.toFixed(6)),
    heading,
    accuracyM,
  };
}

export function canReassignDelivery(status) {
  return status === "ASSIGNED" || status === "ACCEPTED";
}

export function generateVerificationCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function getHandoverCodeSecret() {
  const secret =
    process.env.HANDOVER_CODE_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "";
  if (!secret) {
    throw new Error("Server secret is required to derive handover verification codes.");
  }
  return secret;
}

/**
 * Derives ONE deterministic, unpredictable 6-digit handover code per order
 * using HMAC-SHA256 with a server-only secret so the customer always sees the
 * same code without storing plaintext codes in PostgreSQL.
 */
export function deriveOrderVerificationCode(orderId, secretOverride) {
  const id = String(orderId || "").trim();
  if (!id) {
    throw new Error("orderId is required to derive a handover verification code.");
  }
  const secret = secretOverride ? String(secretOverride) : getHandoverCodeSecret();
  const digest = crypto
    .createHmac("sha256", secret)
    .update(`mfc:handover-code-v1:${id}`)
    .digest();
  const num = digest.readUInt32BE(0) % 900000;
  return String(100000 + num);
}

export function hashVerificationCode(code) {
  return crypto
    .createHash("sha256")
    .update(String(code || "").trim())
    .digest("hex");
}

export function verifySecretCodeConstantTime(candidate, storedHash) {
  if (!candidate || !storedHash || typeof candidate !== "string" || typeof storedHash !== "string") {
    return false;
  }
  const candBuf = Buffer.from(hashVerificationCode(candidate));
  const storedBuf = Buffer.from(storedHash);
  if (candBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(candBuf, storedBuf);
}

export function evaluateDeliveryTransition({
  currentStatus,
  nextStatus,
  expectedCurrentStatus = undefined,
}) {
  if (!isValidDeliveryStatus(nextStatus)) {
    return {
      allowed: false,
      status: 400,
      code: "INVALID_DELIVERY_STATUS",
      error: `Invalid delivery status '${String(nextStatus)}'. Allowed: ${DELIVERY_STATUSES.join(", ")}.`,
    };
  }

  if (!isValidDeliveryStatus(currentStatus)) {
    return {
      allowed: false,
      status: 409,
      code: "INVALID_CURRENT_DELIVERY_STATE",
      error: `Delivery is in invalid state '${String(currentStatus)}'.`,
    };
  }

  if (
    expectedCurrentStatus !== undefined &&
    expectedCurrentStatus !== null &&
    expectedCurrentStatus !== ""
  ) {
    if (!isValidDeliveryStatus(expectedCurrentStatus)) {
      return {
        allowed: false,
        status: 400,
        code: "INVALID_EXPECTED_DELIVERY_STATUS",
        error: `Invalid expectedCurrentStatus '${String(expectedCurrentStatus)}'.`,
      };
    }
    if (currentStatus !== expectedCurrentStatus) {
      return {
        allowed: false,
        status: 409,
        code: "DELIVERY_STATE_CONFLICT",
        error: `Delivery state mismatch: expected ${expectedCurrentStatus}, found ${currentStatus}.`,
        from: currentStatus,
        to: nextStatus,
      };
    }
  }

  const allowed = ALLOWED_DELIVERY_TRANSITIONS[currentStatus];
  if (!allowed || !allowed.has(nextStatus)) {
    return {
      allowed: false,
      status: 409,
      code:
        currentStatus === "DELIVERED"
          ? "DELIVERY_ALREADY_DELIVERED"
          : "INVALID_DELIVERY_TRANSITION",
      error: `Cannot move delivery from ${currentStatus} to ${nextStatus}.`,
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
