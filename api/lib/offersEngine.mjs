import crypto from "node:crypto";
import { V1_PARTICIPATING_BRANCH_IDS, isV1ParticipatingBranch } from "./v1BranchScope.mjs";
import { isV1RestaurantCategory } from "./v1RestaurantScope.mjs";

export const DISCOUNT_TYPES = Object.freeze(["percentage", "fixed_amount"]);
export const OFFER_SCOPES = Object.freeze(["product", "category", "cart"]);
export const OFFER_STATUSES = Object.freeze(["draft", "active", "paused", "expired"]);
export const CUSTOMER_ELIGIBILITY_TYPES = Object.freeze([
  "all",
  "authenticated",
  "new_customer",
]);

const COUPON_RE = /^[A-Z0-9_-]{3,32}$/;

export function normalizeCouponCode(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

export function hashGuestIdentity(phone) {
  const digits = String(phone || "").replace(/\D+/g, "");
  if (!digits) return null;
  const normalized = digits.length > 10 && digits.startsWith("91") ? digits.slice(-10) : digits;
  return crypto.createHash("sha256").update(`mfc-offer-guest:${normalized}`).digest("hex");
}

export function buildOfferBadgeLabel(offer) {
  if (offer?.badgeLabel && String(offer.badgeLabel).trim()) {
    return String(offer.badgeLabel).trim().slice(0, 32);
  }
  const value = Number(offer?.discountValue ?? 0);
  if (offer?.discountType === "percentage") {
    const clean = Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");
    return `${clean}% OFF`;
  }
  return `Save ₹${Math.round(value)}`;
}

export function isOfferWithinWindow(offer, now = new Date()) {
  const ts = now instanceof Date ? now.getTime() : new Date(now).getTime();
  if (!Number.isFinite(ts)) return false;
  if (offer?.status !== "active") return false;
  const startsAt = offer?.startsAt ? new Date(offer.startsAt).getTime() : 0;
  if (Number.isFinite(startsAt) && ts < startsAt) return false;
  if (offer?.endsAt) {
    const endsAt = new Date(offer.endsAt).getTime();
    if (Number.isFinite(endsAt) && ts >= endsAt) return false;
  }
  return true;
}

export function validateOfferDefinition(input = {}, { isUpdate = false } = {}) {
  const errors = [];

  const title =
    input.title !== undefined ? String(input.title || "").trim() : undefined;
  if (!isUpdate || title !== undefined) {
    if (!title || title.length < 2 || title.length > 120) {
      errors.push("Offer title must be between 2 and 120 characters.");
    }
  }

  const description =
    input.description !== undefined
      ? input.description === null || String(input.description).trim() === ""
        ? null
        : String(input.description).trim().slice(0, 400)
      : undefined;

  const badgeLabel =
    input.badgeLabel !== undefined
      ? input.badgeLabel === null || String(input.badgeLabel).trim() === ""
        ? null
        : String(input.badgeLabel).trim().slice(0, 32)
      : undefined;

  const couponCode =
    input.couponCode !== undefined ? normalizeCouponCode(input.couponCode) : undefined;
  if (couponCode !== undefined && couponCode !== null && !COUPON_RE.test(couponCode)) {
    errors.push("Coupon code must be 3–32 characters using A–Z, 0–9, underscore, or hyphen.");
  }

  const discountType =
    input.discountType !== undefined ? String(input.discountType).trim() : undefined;
  if (!isUpdate || discountType !== undefined) {
    if (!DISCOUNT_TYPES.includes(discountType)) {
      errors.push("Discount type must be 'percentage' or 'fixed_amount'.");
    }
  }

  const discountValueRaw = input.discountValue;
  const discountValue =
    discountValueRaw !== undefined ? Number(discountValueRaw) : undefined;
  if (!isUpdate || discountValue !== undefined) {
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      errors.push("Discount value must be greater than 0.");
    } else if (discountType === "percentage" && discountValue > 100) {
      errors.push("Percentage discount cannot exceed 100%.");
    }
  }

  const scope = input.scope !== undefined ? String(input.scope).trim() : undefined;
  if (!isUpdate || scope !== undefined) {
    if (!OFFER_SCOPES.includes(scope)) {
      errors.push("Scope must be 'product', 'category', or 'cart'.");
    }
  }

  const minOrderInr =
    input.minOrderInr !== undefined ? Math.floor(Number(input.minOrderInr)) : undefined;
  if (minOrderInr !== undefined && (!Number.isFinite(minOrderInr) || minOrderInr < 0)) {
    errors.push("Minimum order value must be a non-negative integer.");
  }

  let maxDiscountInr;
  if (input.maxDiscountInr !== undefined) {
    if (input.maxDiscountInr === null || input.maxDiscountInr === "") {
      maxDiscountInr = null;
    } else {
      maxDiscountInr = Math.floor(Number(input.maxDiscountInr));
      if (!Number.isFinite(maxDiscountInr) || maxDiscountInr <= 0) {
        errors.push("Maximum discount limit must be a positive integer.");
      }
    }
  }

  let totalUsageLimit;
  if (input.totalUsageLimit !== undefined) {
    if (input.totalUsageLimit === null || input.totalUsageLimit === "") {
      totalUsageLimit = null;
    } else {
      totalUsageLimit = Math.floor(Number(input.totalUsageLimit));
      if (!Number.isFinite(totalUsageLimit) || totalUsageLimit <= 0) {
        errors.push("Total usage limit must be a positive integer.");
      }
    }
  }

  let perCustomerUsageLimit;
  if (input.perCustomerUsageLimit !== undefined) {
    if (input.perCustomerUsageLimit === null || input.perCustomerUsageLimit === "") {
      perCustomerUsageLimit = null;
    } else {
      perCustomerUsageLimit = Math.floor(Number(input.perCustomerUsageLimit));
      if (!Number.isFinite(perCustomerUsageLimit) || perCustomerUsageLimit <= 0) {
        errors.push("Per-customer usage limit must be a positive integer.");
      }
    }
  }

  const customerEligibility =
    input.customerEligibility !== undefined
      ? String(input.customerEligibility).trim()
      : undefined;
  if (customerEligibility !== undefined && !CUSTOMER_ELIGIBILITY_TYPES.includes(customerEligibility)) {
    errors.push("Customer eligibility must be 'all', 'authenticated', or 'new_customer'.");
  }

  let branchIds;
  if (input.branchIds !== undefined) {
    if (input.branchIds === null || (Array.isArray(input.branchIds) && input.branchIds.length === 0)) {
      branchIds = null;
    } else if (Array.isArray(input.branchIds)) {
      const cleaned = [...new Set(input.branchIds.map((b) => String(b || "").trim()).filter(Boolean))];
      for (const bId of cleaned) {
        if (!isV1ParticipatingBranch(bId)) {
          errors.push(`Branch '${bId}' is not eligible in MFC V1 (${V1_PARTICIPATING_BRANCH_IDS.join(", ")}).`);
        }
      }
      branchIds = cleaned.length > 0 ? cleaned : null;
    } else {
      errors.push("branchIds must be an array or null.");
    }
  }

  const status = input.status !== undefined ? String(input.status).trim() : undefined;
  if (status !== undefined && !OFFER_STATUSES.includes(status)) {
    errors.push("Status must be 'draft', 'active', 'paused', or 'expired'.");
  }

  const showBanner =
    input.showBanner !== undefined ? Boolean(input.showBanner) : undefined;

  let startsAt;
  if (input.startsAt !== undefined) {
    const parsed = new Date(input.startsAt);
    if (Number.isNaN(parsed.getTime())) {
      errors.push("Invalid start date/time.");
    } else {
      startsAt = parsed.toISOString();
    }
  }

  let endsAt;
  if (input.endsAt !== undefined) {
    if (input.endsAt === null || input.endsAt === "") {
      endsAt = null;
    } else {
      const parsed = new Date(input.endsAt);
      if (Number.isNaN(parsed.getTime())) {
        errors.push("Invalid expiry date/time.");
      } else {
        endsAt = parsed.toISOString();
      }
    }
  }

  if (startsAt && endsAt && new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
    errors.push("Expiry date must be after start date.");
  }

  let productIds;
  if (input.productIds !== undefined) {
    productIds = Array.isArray(input.productIds)
      ? [...new Set(input.productIds.map((p) => String(p || "").trim()).filter(Boolean))]
      : [];
  }

  let categoryIds;
  if (input.categoryIds !== undefined) {
    categoryIds = Array.isArray(input.categoryIds)
      ? [...new Set(input.categoryIds.map((c) => String(c || "").trim()).filter(Boolean))]
      : [];
    for (const cId of categoryIds) {
      if (!isV1RestaurantCategory(cId)) {
        errors.push(`Category '${cId}' is not part of the active V1 restaurant scope.`);
      }
    }
  }

  const effectiveScope = scope;
  if (!isUpdate && effectiveScope === "product" && (!productIds || productIds.length === 0)) {
    errors.push("Select at least one product for a product-specific offer.");
  }
  if (!isUpdate && effectiveScope === "category" && (!categoryIds || categoryIds.length === 0)) {
    errors.push("Select at least one category for a category-specific offer.");
  }

  if (errors.length > 0) {
    return { ok: false, status: 400, error: errors[0], errors };
  }

  return {
    ok: true,
    value: {
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(badgeLabel !== undefined ? { badgeLabel } : {}),
      ...(couponCode !== undefined ? { couponCode } : {}),
      ...(discountType !== undefined ? { discountType } : {}),
      ...(discountValue !== undefined ? { discountValue } : {}),
      ...(scope !== undefined ? { scope } : {}),
      ...(minOrderInr !== undefined ? { minOrderInr } : {}),
      ...(maxDiscountInr !== undefined ? { maxDiscountInr } : {}),
      ...(totalUsageLimit !== undefined ? { totalUsageLimit } : {}),
      ...(perCustomerUsageLimit !== undefined ? { perCustomerUsageLimit } : {}),
      ...(customerEligibility !== undefined ? { customerEligibility } : {}),
      ...(branchIds !== undefined ? { branchIds } : {}),
      ...(showBanner !== undefined ? { showBanner } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(startsAt !== undefined ? { startsAt } : {}),
      ...(endsAt !== undefined ? { endsAt } : {}),
      ...(productIds !== undefined ? { productIds } : {}),
      ...(categoryIds !== undefined ? { categoryIds } : {}),
    },
  };
}

export function computeDiscountAmount({ offer, eligibleBaseInr, totalSubtotalInr }) {
  const base = Math.max(0, Math.floor(Number(eligibleBaseInr || 0)));
  const total = Math.max(0, Math.floor(Number(totalSubtotalInr ?? base)));
  if (base <= 0 || total <= 0) return 0;

  let discount = 0;
  const val = Number(offer?.discountValue ?? 0);
  if (offer?.discountType === "percentage") {
    discount = Math.floor((base * val) / 100);
  } else if (offer?.discountType === "fixed_amount") {
    discount = Math.floor(val);
  } else {
    return 0;
  }

  if (offer?.maxDiscountInr !== null && offer?.maxDiscountInr !== undefined) {
    discount = Math.min(discount, Math.floor(Number(offer.maxDiscountInr)));
  }

  // Never discount more than the eligible base or total order subtotal
  discount = Math.min(discount, base, total);
  return Math.max(0, discount);
}

export function computeEligibleBaseAmount({ offer, lines = [] }) {
  if (!offer) return 0;
  if (offer.scope === "cart") {
    return lines.reduce(
      (sum, l) => sum + (l.lineSubtotal !== null && l.lineSubtotal !== undefined ? Number(l.lineSubtotal) : 0),
      0
    );
  }
  if (offer.scope === "product") {
    const productSet = new Set(offer.productIds || []);
    return lines.reduce((sum, l) => {
      if (!productSet.has(l.productId)) return sum;
      return sum + (l.lineSubtotal !== null && l.lineSubtotal !== undefined ? Number(l.lineSubtotal) : 0);
    }, 0);
  }
  if (offer.scope === "category") {
    const catSet = new Set(offer.categoryIds || []);
    return lines.reduce((sum, l) => {
      if (!catSet.has(l.categoryId)) return sum;
      return sum + (l.lineSubtotal !== null && l.lineSubtotal !== undefined ? Number(l.lineSubtotal) : 0);
    }, 0);
  }
  return 0;
}

export function evaluateOfferForCart({
  offer,
  lines = [],
  branchIds = [],
  customerId = null,
  priorCompletedOrderCount = 0,
  offerUsedByCustomerCount = 0,
  requireIdentityForNewCustomer = false,
  hasCustomerIdentity = true,
  now = new Date(),
}) {
  if (!offer) {
    return { eligible: false, code: "OFFER_NOT_FOUND", error: "Offer not found." };
  }
  if (offer.status === "expired") {
    return { eligible: false, code: "OFFER_EXPIRED", error: "This offer has expired." };
  }
  if (offer.status !== "active") {
    return { eligible: false, code: "OFFER_INACTIVE", error: "This offer is currently inactive." };
  }
  const ts = now instanceof Date ? now.getTime() : new Date(now).getTime();
  if (offer.startsAt && ts < new Date(offer.startsAt).getTime()) {
    return { eligible: false, code: "OFFER_NOT_STARTED", error: "This offer is not active yet." };
  }
  if (offer.endsAt && ts >= new Date(offer.endsAt).getTime()) {
    return { eligible: false, code: "OFFER_EXPIRED", error: "This offer has expired." };
  }

  // Branch scope check (fail closed when offer is branch-restricted and cart branch is unknown)
  if (Array.isArray(offer.branchIds) && offer.branchIds.length > 0) {
    if (!Array.isArray(branchIds) || branchIds.length === 0) {
      return {
        eligible: false,
        code: "OFFER_BRANCH_REQUIRED",
        error: "Set your delivery location to check eligibility for this offer.",
      };
    }
    const allowed = new Set(offer.branchIds);
    const allMatch = branchIds.every((b) => allowed.has(b));
    if (!allMatch) {
      return {
        eligible: false,
        code: "OFFER_BRANCH_INELIGIBLE",
        error: "This offer is not available for your delivery area.",
      };
    }
  }

  // Global usage limit
  if (
    offer.totalUsageLimit !== null &&
    offer.totalUsageLimit !== undefined &&
    Number(offer.usedCount ?? 0) >= Number(offer.totalUsageLimit)
  ) {
    return {
      eligible: false,
      code: "OFFER_USAGE_LIMIT_REACHED",
      error: "This offer has reached its maximum redemptions.",
    };
  }

  // Customer eligibility
  if (offer.customerEligibility === "authenticated" && !customerId) {
    return {
      eligible: false,
      code: "OFFER_LOGIN_REQUIRED",
      error: "Sign in to use this offer.",
    };
  }
  if (offer.customerEligibility === "new_customer") {
    if (requireIdentityForNewCustomer && !customerId && !hasCustomerIdentity) {
      return {
        eligible: false,
        code: "OFFER_LOGIN_REQUIRED",
        error: "Sign in or provide your phone number to verify first-order eligibility.",
      };
    }
    if (Number(priorCompletedOrderCount ?? 0) > 0) {
      return {
        eligible: false,
        code: "OFFER_NEW_CUSTOMER_ONLY",
        error: "This offer is only valid on your first order.",
      };
    }
  }

  // Per-customer usage limit
  if (
    offer.perCustomerUsageLimit !== null &&
    offer.perCustomerUsageLimit !== undefined &&
    Number(offerUsedByCustomerCount ?? 0) >= Number(offer.perCustomerUsageLimit)
  ) {
    return {
      eligible: false,
      code: "OFFER_CUSTOMER_LIMIT_REACHED",
      error: "You have already used this offer the maximum number of times.",
    };
  }

  const totalSubtotalInr = lines.reduce(
    (sum, l) => sum + (l.lineSubtotal !== null && l.lineSubtotal !== undefined ? Number(l.lineSubtotal) : 0),
    0
  );
  const minOrder = Math.max(0, Number(offer.minOrderInr ?? 0));
  if (totalSubtotalInr < minOrder) {
    return {
      eligible: false,
      code: "OFFER_MIN_ORDER_NOT_MET",
      error: `Add ₹${Math.ceil(minOrder - totalSubtotalInr)} more to unlock this offer.`,
    };
  }

  const eligibleBaseInr = computeEligibleBaseAmount({ offer, lines });
  if (eligibleBaseInr <= 0) {
    return {
      eligible: false,
      code: "OFFER_ITEMS_INELIGIBLE",
      error: "Your cart does not contain items eligible for this offer.",
    };
  }

  const discountInr = computeDiscountAmount({
    offer,
    eligibleBaseInr,
    totalSubtotalInr,
  });

  if (discountInr <= 0) {
    return {
      eligible: false,
      code: "OFFER_ZERO_DISCOUNT",
      error: "This offer does not produce a discount for your current cart.",
    };
  }

  return {
    eligible: true,
    offer,
    discountInr,
    eligibleBaseInr,
    originalSubtotalInr: totalSubtotalInr,
    payableTotalInr: Math.max(0, totalSubtotalInr - discountInr),
    badgeLabel: buildOfferBadgeLabel(offer),
  };
}

/**
 * Resolve the single best auto-applied product/category offer for a menu item.
 * Excludes coupon-gated offers and cart-level offers. Strictly non-stacking.
 */
export function resolveBestProductOffer({ item, offers = [], now = new Date() }) {
  if (!item || item.rate === null || item.rate === undefined || item.rate <= 0) {
    return null;
  }
  const basePrice = Math.floor(Number(item.rate));
  if (!Number.isFinite(basePrice) || basePrice <= 0) return null;

  let best = null;
  for (const offer of offers) {
    if (!isOfferWithinWindow(offer, now)) continue;
    // Coupon-gated offers & cart-wide offers do not alter displayed dish prices automatically
    if (offer.couponCode) continue;
    if (offer.scope !== "product" && offer.scope !== "category") continue;
    // Offers requiring minOrder above single unit or new-customer/login restrictions
    // cannot be shown as an unconditional dish price discount
    if (Number(offer.minOrderInr ?? 0) > basePrice) continue;
    if (offer.customerEligibility && offer.customerEligibility !== "all") continue;
    if (
      offer.totalUsageLimit !== null &&
      offer.totalUsageLimit !== undefined &&
      Number(offer.usedCount ?? 0) >= Number(offer.totalUsageLimit)
    ) {
      continue;
    }

    const matchesProduct =
      offer.scope === "product" &&
      Array.isArray(offer.productIds) &&
      offer.productIds.includes(item.id);
    const matchesCategory =
      offer.scope === "category" &&
      Array.isArray(offer.categoryIds) &&
      offer.categoryIds.includes(item.category);
    if (!matchesProduct && !matchesCategory) continue;

    const discountInr = computeDiscountAmount({
      offer,
      eligibleBaseInr: basePrice,
      totalSubtotalInr: basePrice,
    });
    if (discountInr <= 0) continue;

    if (!best || discountInr > best.discountInr) {
      best = {
        offerId: offer.id,
        title: offer.title,
        discountType: offer.discountType,
        discountValue: Number(offer.discountValue),
        originalPrice: basePrice,
        sellingPrice: Math.max(0, basePrice - discountInr),
        discountInr,
        offerLabel: buildOfferBadgeLabel(offer),
        ...(offer.endsAt ? { endsAt: offer.endsAt } : {}),
      };
    }
  }

  return best;
}

/**
 * Select the single best eligible cart-level discount (no stacking in V1).
 * If `couponCode` is explicitly provided, validates strictly that coupon only.
 */
export function selectBestCartOffer({
  couponCode = null,
  offers = [],
  lines = [],
  branchIds = [],
  customerId = null,
  priorCompletedOrderCount = 0,
  usageByOfferId = new Map(),
  requireIdentityForNewCustomer = false,
  hasCustomerIdentity = true,
  now = new Date(),
}) {
  const normalizedCode = normalizeCouponCode(couponCode);

  if (normalizedCode) {
    const matched = offers.find(
      (o) => normalizeCouponCode(o.couponCode) === normalizedCode
    );
    if (!matched) {
      return {
        ok: false,
        status: 404,
        code: "COUPON_INVALID",
        error: "Invalid coupon code. Please check and try again.",
      };
    }
    const evaluated = evaluateOfferForCart({
      offer: matched,
      lines,
      branchIds,
      customerId,
      priorCompletedOrderCount,
      offerUsedByCustomerCount: usageByOfferId.get(matched.id) ?? 0,
      requireIdentityForNewCustomer,
      hasCustomerIdentity,
      now,
    });
    if (!evaluated.eligible) {
      return {
        ok: false,
        status: 409,
        code: evaluated.code,
        error: evaluated.error,
      };
    }
    return { ok: true, applied: evaluated };
  }

  // Otherwise pick the single best auto-applied (no coupon code) eligible offer
  let best = null;
  for (const offer of offers) {
    if (offer.couponCode) continue;
    const evaluated = evaluateOfferForCart({
      offer,
      lines,
      branchIds,
      customerId,
      priorCompletedOrderCount,
      offerUsedByCustomerCount: usageByOfferId.get(offer.id) ?? 0,
      requireIdentityForNewCustomer,
      hasCustomerIdentity,
      now,
    });
    if (!evaluated.eligible) continue;
    if (!best || evaluated.discountInr > best.discountInr) {
      best = evaluated;
    }
  }

  return { ok: true, applied: best };
}

/**
 * Returns strictly the coupon-gated offers the caller's cart is eligible for right now,
 * sorted by highest savings first. Ineligible offers are excluded entirely.
 */
export function listEligibleCouponOffers({
  offers = [],
  lines = [],
  branchIds = [],
  customerId = null,
  priorCompletedOrderCount = 0,
  usageByOfferId = new Map(),
  requireIdentityForNewCustomer = true,
  hasCustomerIdentity = false,
  now = new Date(),
}) {
  const eligible = [];
  for (const offer of offers) {
    if (!normalizeCouponCode(offer?.couponCode)) continue;
    const evaluated = evaluateOfferForCart({
      offer,
      lines,
      branchIds,
      customerId,
      priorCompletedOrderCount,
      offerUsedByCustomerCount: usageByOfferId.get(offer.id) ?? 0,
      requireIdentityForNewCustomer,
      hasCustomerIdentity,
      now,
    });
    if (!evaluated.eligible) continue;
    eligible.push(evaluated);
  }
  eligible.sort((a, b) => b.discountInr - a.discountInr);
  return eligible;
}

export function sanitizeOfferForPublic(offer) {
  if (!offer) return null;
  return {
    id: offer.id,
    title: offer.title,
    description: offer.description ?? null,
    badgeLabel: buildOfferBadgeLabel(offer),
    couponCode: offer.couponCode ?? null,
    discountType: offer.discountType,
    discountValue: Number(offer.discountValue),
    scope: offer.scope,
    minOrderInr: Number(offer.minOrderInr ?? 0),
    maxDiscountInr:
      offer.maxDiscountInr !== null && offer.maxDiscountInr !== undefined
        ? Number(offer.maxDiscountInr)
        : null,
    customerEligibility: offer.customerEligibility || "all",
    showBanner: Boolean(offer.showBanner),
    startsAt: offer.startsAt ?? null,
    endsAt: offer.endsAt ?? null,
    ...(offer.scope === "product" ? { productIds: offer.productIds || [] } : {}),
    ...(offer.scope === "category" ? { categoryIds: offer.categoryIds || [] } : {}),
  };
}
