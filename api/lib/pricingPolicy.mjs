/**
 * MFC V1 Pricing Validation & Bulk Update Policy Helpers.
 *
 * Shared pure validation for base prices, branch overrides, and bulk updates.
 * Guarantees prices are either `null` (inherit / unlisted) or non-negative
 * whole-rupee integers, preventing silent floats, negatives, or NaNs.
 */

export const MAX_BULK_PRICE_UPDATES = 200;
export const MAX_PRICE_AUDIT_REASON_LEN = 500;

export function isValidPriceRate(value) {
  return (
    value === null ||
    (typeof value === "number" && Number.isFinite(value) && Number.isInteger(value) && value >= 0)
  );
}

export function computePriceDelta(previousRate, nextRate) {
  if (
    previousRate === null ||
    previousRate === undefined ||
    nextRate === null ||
    nextRate === undefined
  ) {
    return null;
  }
  const diff = Number(nextRate) - Number(previousRate);
  if (!Number.isFinite(diff) || diff === 0) return null;
  return diff;
}

export function sanitizePriceAuditReason(rawReason) {
  if (typeof rawReason !== "string") return null;
  const trimmed = rawReason.trim();
  return trimmed ? trimmed.slice(0, MAX_PRICE_AUDIT_REASON_LEN) : null;
}

/**
 * Validates a bulk pricing request payload before any database query runs.
 */
export function validateBulkPricingRequest({ scope, branchId, updates, reason } = {}) {
  if (scope !== "global" && scope !== "branch") {
    return { ok: false, status: 400, error: "scope must be 'global' or 'branch'." };
  }

  let normalizedBranchId = null;
  if (scope === "branch") {
    normalizedBranchId = typeof branchId === "string" ? branchId.trim() : "";
    if (!normalizedBranchId) {
      return { ok: false, status: 400, error: "branchId is required when scope is 'branch'." };
    }
  }

  if (!Array.isArray(updates) || updates.length === 0) {
    return { ok: false, status: 400, error: "At least one price update is required." };
  }
  if (updates.length > MAX_BULK_PRICE_UPDATES) {
    return {
      ok: false,
      status: 400,
      error: `Bulk pricing supports at most ${MAX_BULK_PRICE_UPDATES} updates per request.`,
    };
  }

  const seen = new Set();
  const normalizedUpdates = [];
  const errors = [];

  for (let i = 0; i < updates.length; i += 1) {
    const row = updates[i] || {};
    const entityType = row.entityType === "variant" ? "variant" : row.entityType === "item" ? "item" : "";
    if (!entityType) {
      errors.push({ index: i, error: "entityType must be 'item' or 'variant'." });
      continue;
    }

    const rawId = entityType === "variant" ? Number(row.id) : typeof row.id === "string" ? row.id.trim() : "";
    if (entityType === "variant") {
      if (!Number.isInteger(rawId) || rawId <= 0) {
        errors.push({ index: i, entityType, id: row.id, error: "Variant id must be a positive integer." });
        continue;
      }
    } else if (!rawId) {
      errors.push({ index: i, entityType, id: row.id, error: "Item id is required." });
      continue;
    }

    const dedupeKey = `${entityType}:${rawId}`;
    if (seen.has(dedupeKey)) {
      errors.push({ index: i, entityType, id: rawId, error: "Duplicate item/variant in bulk payload." });
      continue;
    }
    seen.add(dedupeKey);

    if (!isValidPriceRate(row.rate)) {
      errors.push({
        index: i,
        entityType,
        id: rawId,
        error: "rate must be null or a non-negative whole number.",
      });
      continue;
    }

    normalizedUpdates.push({ entityType, id: rawId, rate: row.rate });
  }

  if (errors.length > 0) {
    return {
      ok: false,
      status: 400,
      error: "One or more price updates failed validation.",
      errors,
    };
  }

  return {
    ok: true,
    value: {
      scope,
      branchId: normalizedBranchId,
      updates: normalizedUpdates,
      reason: sanitizePriceAuditReason(reason),
    },
  };
}
