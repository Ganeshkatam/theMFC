import type { MenuItem, ProductOffer } from "./types";

export interface ChefShowcaseSelection {
  featured: MenuItem | null;
  combos: MenuItem[];
}

export interface ShowcasePricing {
  sellingPrice: number | null;
  mrp: number | null;
  offerLabel: string | null;
  hasValidOffer: boolean;
  isStartingPrice: boolean;
}

/**
 * Validates that a server-supplied product offer is currently active and
 * mathematically consistent. Never computes or invents discounts client-side.
 */
export function isValidActiveOffer(
  offer: ProductOffer | null | undefined,
  nowMs: number = Date.now()
): offer is ProductOffer {
  if (!offer || typeof offer !== "object") return false;
  if (
    !Number.isFinite(offer.discountInr) ||
    offer.discountInr <= 0 ||
    !Number.isFinite(offer.originalPrice) ||
    !Number.isFinite(offer.sellingPrice) ||
    offer.sellingPrice < 0 ||
    offer.originalPrice <= offer.sellingPrice
  ) {
    return false;
  }
  if (typeof offer.offerLabel !== "string" || offer.offerLabel.trim().length === 0) {
    return false;
  }
  if (offer.endsAt) {
    const endsMs = Date.parse(offer.endsAt);
    if (!Number.isFinite(endsMs) || endsMs <= nowMs) {
      return false;
    }
  }
  return true;
}

/**
 * Resolves authoritative display pricing strictly from backend fields.
 * Shows crossed-out MRP and offer label ONLY when a valid activeOffer is confirmed.
 */
export function resolveShowcasePricing(
  item: Pick<MenuItem, "rate" | "variants" | "activeOffer">,
  nowMs: number = Date.now()
): ShowcasePricing {
  if (isValidActiveOffer(item.activeOffer, nowMs)) {
    return {
      sellingPrice: item.activeOffer.sellingPrice,
      mrp: item.activeOffer.originalPrice,
      offerLabel: item.activeOffer.offerLabel.trim(),
      hasValidOffer: true,
      isStartingPrice: false,
    };
  }

  const variantRates = (item.variants ?? [])
    .filter((v) => v.available !== false)
    .map((v) => v.effectiveRate ?? v.overrideRate ?? null)
    .filter((r): r is number => typeof r === "number" && Number.isFinite(r) && r >= 0);

  if (variantRates.length > 0) {
    const minRate = Math.min(...variantRates);
    const maxRate = Math.max(...variantRates);
    return {
      sellingPrice: minRate,
      mrp: null,
      offerLabel: null,
      hasValidOffer: false,
      isStartingPrice: minRate !== maxRate,
    };
  }

  return {
    sellingPrice:
      typeof item.rate === "number" && Number.isFinite(item.rate) && item.rate >= 0
        ? item.rate
        : null,
    mrp: null,
    offerLabel: null,
    hasValidOffer: false,
    isStartingPrice: false,
  };
}

/**
 * Returns ONLY the actual database-provided image URL for the product, or null
 * when missing/blank. Never substitutes hardcoded dish photography.
 */
export function resolveCatalogueImageUrl(
  item: Pick<MenuItem, "imageUrl">
): string | null {
  const raw = typeof item.imageUrl === "string" ? item.imageUrl.trim() : "";
  if (!raw) return null;
  if (raw.startsWith("/") || /^https?:\/\//i.test(raw)) {
    return raw;
  }
  return null;
}

/**
 * Selects the single featured chef recommendation and ordered combo collection
 * strictly from backend-provided flags (`featured`, `isChefCombo`, `comboSortOrder`).
 * Never hardcodes product IDs, names, or counts, and never duplicates the featured
 * item inside the combos list.
 */
export function selectChefShowcase(items: MenuItem[]): ChefShowcaseSelection {
  const safe = (Array.isArray(items) ? items : []).filter(
    (item) => item && item.visible !== false
  );

  const featuredNonCombo = safe.find(
    (item) => item.featured === true && !item.isChefCombo
  );
  const featured = featuredNonCombo ?? safe.find((item) => item.featured === true) ?? null;

  const combos = safe
    .filter((item) => Boolean(item.isChefCombo) && item.id !== featured?.id)
    .sort((a, b) => {
      const aOrder = a.comboSortOrder ?? Number.MAX_SAFE_INTEGER;
      const bOrder = b.comboSortOrder ?? Number.MAX_SAFE_INTEGER;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.name.localeCompare(b.name);
    });

  return { featured, combos };
}
