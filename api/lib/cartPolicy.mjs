/**
 * Pure validation & canonical cart projection helpers for authenticated
 * PostgreSQL-backed customer carts (Phase 1).
 *
 * Client-supplied prices, discounts, totals, and customerId are NEVER trusted.
 */
export const MAX_CART_LINE_QTY = 50;
export const MAX_PACK_MULTIPLIER = 20;

export function buildEmptyCartResponse() {
  return {
    id: null,
    version: 0,
    status: "active",
    items: [],
    uniqueProductCount: 0,
    totalQuantity: 0,
    knownSubtotal: 0,
    hasUnlistedRates: false,
    updatedAt: null,
  };
}

export function validateExpectedVersion(raw) {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, expectedVersion: null };
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    return {
      ok: false,
      code: "INVALID_CART_ITEM",
      error: "expectedVersion must be a non-negative integer.",
    };
  }
  return { ok: true, expectedVersion: n };
}

export function validateAddCartItemInput(body = {}) {
  const productId = String(body.productId || "").trim();
  if (!productId || productId.length > 160) {
    return {
      ok: false,
      code: "INVALID_CART_ITEM",
      error: "A valid productId is required.",
    };
  }

  const quantity = body.quantity === undefined ? 1 : Number(body.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_CART_LINE_QTY) {
    return {
      ok: false,
      code: "INVALID_CART_ITEM",
      error: `Quantity must be a whole number between 1 and ${MAX_CART_LINE_QTY}.`,
    };
  }

  let variantId = null;
  if (body.variantId !== undefined && body.variantId !== null && body.variantId !== "") {
    const v = Number(body.variantId);
    if (!Number.isInteger(v) || v <= 0) {
      return {
        ok: false,
        code: "INVALID_CART_ITEM",
        error: "variantId must be a positive integer.",
      };
    }
    variantId = v;
  }

  const rawMult =
    body.packMultiplier === undefined || body.packMultiplier === null || body.packMultiplier === ""
      ? 1
      : Number(body.packMultiplier);
  if (!Number.isFinite(rawMult) || rawMult <= 0 || rawMult > MAX_PACK_MULTIPLIER) {
    return {
      ok: false,
      code: "INVALID_CART_ITEM",
      error: `packMultiplier must be greater than 0 and at most ${MAX_PACK_MULTIPLIER}.`,
    };
  }

  const versionCheck = validateExpectedVersion(body.expectedVersion);
  if (!versionCheck.ok) return versionCheck;

  return {
    ok: true,
    productId,
    quantity,
    variantId,
    packMultiplier: rawMult,
    expectedVersion: versionCheck.expectedVersion,
  };
}

export function validateUpdateCartItemInput(body = {}) {
  const quantity = Number(body.quantity);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_CART_LINE_QTY) {
    return {
      ok: false,
      code: "INVALID_CART_ITEM",
      error: `Quantity must be a whole number between 0 and ${MAX_CART_LINE_QTY}.`,
    };
  }
  const versionCheck = validateExpectedVersion(body.expectedVersion);
  if (!versionCheck.ok) return versionCheck;
  return {
    ok: true,
    quantity,
    expectedVersion: versionCheck.expectedVersion,
  };
}

/**
 * Computes authoritative unit price for a cart line from a unified public item.
 */
export function resolveCartLineUnitRate(item, variant = null, packMultiplier = 1) {
  if (!item) return null;
  if (variant) {
    if (variant.effectiveRate !== undefined && variant.effectiveRate !== null) {
      return Number(variant.effectiveRate);
    }
    if (variant.overrideRate !== undefined && variant.overrideRate !== null) {
      return Number(variant.overrideRate);
    }
    if (item.rate !== null && item.rate !== undefined) {
      return Math.round(Number(item.rate) * Number(variant.multiplier || packMultiplier || 1));
    }
    return null;
  }
  if (item.rate === null || item.rate === undefined) return null;
  const mult = Number(packMultiplier || 1);
  if (mult !== 1) return Math.round(Number(item.rate) * mult);
  return Number(item.rate);
}

/**
 * Hydrates persisted cart rows with authoritative public catalogue data.
 * Internal branch IDs, price sources, and allocation metadata are never included.
 */
export function hydrateCanonicalCart({ cart, rows = [], unifiedMenuById = new Map() }) {
  if (!cart) return buildEmptyCartResponse();

  const items = [];
  const uniqueProductIds = new Set();
  let totalQuantity = 0;
  let knownSubtotal = 0;
  let hasUnlistedRates = false;

  for (const row of rows) {
    const product = unifiedMenuById.get(row.menu_item_id);
    const variant =
      row.variant_id !== null && row.variant_id !== undefined && Array.isArray(product?.variants)
        ? product.variants.find((v) => Number(v.id) === Number(row.variant_id)) ?? null
        : null;
    const packMultiplier = Number(row.pack_multiplier ?? 1);
    const quantity = Number(row.quantity);
    const unitRate = resolveCartLineUnitRate(product, variant, packMultiplier);
    const lineSubtotal = unitRate !== null ? unitRate * quantity : null;

    uniqueProductIds.add(row.menu_item_id);
    totalQuantity += quantity;
    if (lineSubtotal !== null) {
      knownSubtotal += lineSubtotal;
    } else {
      hasUnlistedRates = true;
    }

    items.push({
      id: row.id,
      productId: row.menu_item_id,
      variantId: row.variant_id !== null && row.variant_id !== undefined ? Number(row.variant_id) : null,
      packMultiplier,
      quantity,
      available: Boolean(product && product.available !== false && (!row.variant_id || (variant && variant.available !== false))),
      unitRate,
      lineSubtotal,
      item: product
        ? {
            id: product.id,
            name: product.name,
            category: product.category,
            floor: product.floor,
            dietary: product.dietary,
            rate: unitRate,
            unit: product.unit,
            rateSource: product.rateSource || (unitRate !== null ? "in-store-confirmed" : "unlisted"),
            available: Boolean(product.available),
            featured: Boolean(product.featured),
            imageUrl: product.imageUrl,
            ...(product.description ? { description: product.description } : {}),
            ...(product.note ? { note: product.note } : {}),
            ...(product.variants ? { variants: product.variants } : {}),
            ...(product.activeOffer ? { activeOffer: product.activeOffer } : {}),
          }
        : null,
      updatedAt:
        row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at,
    });
  }

  return {
    id: cart.id,
    version: Number(cart.version),
    status: cart.status,
    items,
    uniqueProductCount: uniqueProductIds.size,
    totalQuantity,
    knownSubtotal,
    hasUnlistedRates,
    updatedAt:
      cart.updated_at instanceof Date ? cart.updated_at.toISOString() : cart.updated_at,
  };
}
