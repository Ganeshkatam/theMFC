/**
 * Pure normalization & validation helpers for Admin-managed Signature Specialties.
 * Persisted under `brand_settings.data.signatureSpecialties`.
 */

import { isV1RestaurantCategory } from "./v1RestaurantScope.mjs";

export const DEFAULT_SIGNATURE_SPECIALTIES = Object.freeze({
  visible: true,
  featuredItemId: null,
  specialtyItemIds: [],
  promotionalPricing: {},
});

export function normalizeSignatureSpecialties(raw = {}) {
  if (!raw || typeof raw !== "object") {
    return {
      visible: true,
      featuredItemId: null,
      specialtyItemIds: [],
      promotionalPricing: {},
    };
  }

  const visible = raw.visible !== false;
  const featuredItemId =
    typeof raw.featuredItemId === "string" && raw.featuredItemId.trim()
      ? raw.featuredItemId.trim()
      : null;

  const seen = new Set();
  const specialtyItemIds = [];
  if (Array.isArray(raw.specialtyItemIds)) {
    for (const id of raw.specialtyItemIds) {
      if (typeof id !== "string") continue;
      const trimmed = id.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      specialtyItemIds.push(trimmed);
    }
  }

  const promotionalPricing = {};
  if (raw.promotionalPricing && typeof raw.promotionalPricing === "object" && !Array.isArray(raw.promotionalPricing)) {
    for (const [rawId, entry] of Object.entries(raw.promotionalPricing)) {
      const id = String(rawId || "").trim();
      if (!id || !entry || typeof entry !== "object") continue;
      const promoRate = Number(entry.promoRate);
      if (!Number.isInteger(promoRate) || promoRate < 0) continue;

      let originalRate = null;
      if (entry.originalRate !== undefined && entry.originalRate !== null && entry.originalRate !== "") {
        const orig = Number(entry.originalRate);
        if (Number.isInteger(orig) && orig >= promoRate) {
          originalRate = orig;
        }
      }

      const label =
        typeof entry.label === "string" && entry.label.trim()
          ? entry.label.trim().slice(0, 40)
          : null;

      promotionalPricing[id] = {
        promoRate,
        originalRate,
        label,
        active: entry.active !== false,
      };
    }
  }

  return {
    visible,
    featuredItemId,
    specialtyItemIds,
    promotionalPricing,
  };
}

export function validateSignatureSpecialtiesInput(body = {}, menuItems = []) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid signature specialties payload." };
  }

  const menuById = new Map((menuItems || []).map((m) => [m.id, m]));
  const isValidRestaurantItem = (id) => {
    const item = menuById.get(id);
    if (!item) return { ok: false, error: `Menu item "${id}" does not exist.` };
    if (!isV1RestaurantCategory(item.category)) {
      return {
        ok: false,
        error: `Menu item "${item.name}" is outside the approved V1 restaurant menu.`,
      };
    }
    return { ok: true, item };
  };

  if (body.visible !== undefined && typeof body.visible !== "boolean") {
    return { ok: false, error: "visible must be a boolean." };
  }
  const visible = body.visible !== false;

  let featuredItemId = null;
  if (body.featuredItemId !== undefined && body.featuredItemId !== null && body.featuredItemId !== "") {
    if (typeof body.featuredItemId !== "string") {
      return { ok: false, error: "featuredItemId must be a string or null." };
    }
    const candidate = body.featuredItemId.trim();
    const check = isValidRestaurantItem(candidate);
    if (!check.ok) return check;
    featuredItemId = candidate;
  }

  const specialtyItemIds = [];
  const seen = new Set();
  if (body.specialtyItemIds !== undefined) {
    if (!Array.isArray(body.specialtyItemIds)) {
      return { ok: false, error: "specialtyItemIds must be an array of menu item IDs." };
    }
    if (body.specialtyItemIds.length > 24) {
      return { ok: false, error: "You can feature at most 24 specialty dishes." };
    }
    for (const rawId of body.specialtyItemIds) {
      if (typeof rawId !== "string" || !rawId.trim()) {
        return { ok: false, error: "Each specialtyItemIds entry must be a non-empty string." };
      }
      const id = rawId.trim();
      if (seen.has(id)) continue;
      const check = isValidRestaurantItem(id);
      if (!check.ok) return check;
      seen.add(id);
      specialtyItemIds.push(id);
    }
  }

  const promotionalPricing = {};
  if (body.promotionalPricing !== undefined) {
    if (
      !body.promotionalPricing ||
      typeof body.promotionalPricing !== "object" ||
      Array.isArray(body.promotionalPricing)
    ) {
      return { ok: false, error: "promotionalPricing must be an object keyed by menu item ID." };
    }
    for (const [rawId, entry] of Object.entries(body.promotionalPricing)) {
      const id = String(rawId || "").trim();
      if (!id || entry === null) continue;
      const check = isValidRestaurantItem(id);
      if (!check.ok) return check;
      if (typeof entry !== "object" || Array.isArray(entry)) {
        return { ok: false, error: `Promotional pricing for "${id}" must be an object.` };
      }
      const promoRate = Number(entry.promoRate);
      if (!Number.isInteger(promoRate) || promoRate < 0 || promoRate > 100000) {
        return {
          ok: false,
          error: `Promotional price for "${check.item.name}" must be a whole number >= 0.`,
        };
      }
      let originalRate = null;
      if (
        entry.originalRate !== undefined &&
        entry.originalRate !== null &&
        entry.originalRate !== ""
      ) {
        const orig = Number(entry.originalRate);
        if (!Number.isInteger(orig) || orig < promoRate || orig > 100000) {
          return {
            ok: false,
            error: `Original price for "${check.item.name}" must be a whole number >= promotional price.`,
          };
        }
        originalRate = orig;
      }
      const label =
        typeof entry.label === "string" && entry.label.trim()
          ? entry.label.trim().slice(0, 40)
          : null;

      promotionalPricing[id] = {
        promoRate,
        originalRate,
        label,
        active: entry.active !== false,
      };
    }
  }

  return {
    ok: true,
    value: {
      visible,
      featuredItemId,
      specialtyItemIds,
      promotionalPricing,
    },
  };
}
