import type {
  MenuCategory,
  MenuItem,
  SignaturePromoPricing,
  SignatureSpecialtiesConfig,
} from "./types";

export interface DisplayPrice {
  sellingPrice: number | null;
  isStartingPrice: boolean;
  originalPrice: number | null;
  discountAmount: number | null;
  offerLabel: string | null;
  formattedSellingPrice: string | null;
  formattedOriginalPrice: string | null;
}

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatInrPrice(amount: number): string {
  return INR_FORMATTER.format(Math.round(amount));
}

export function resolveSafeDishImage(item: Pick<MenuItem, "imageUrl">): string | null {
  const url = item.imageUrl?.trim();
  if (!url) return null;
  return url;
}

export function resolveSpecialtyDisplayPrice(
  item: MenuItem,
  promo?: SignaturePromoPricing | null
): DisplayPrice {
  if (promo && promo.active && typeof promo.promoRate === "number" && Number.isFinite(promo.promoRate)) {
    const compareAt =
      typeof promo.originalRate === "number" &&
        Number.isFinite(promo.originalRate) &&
        promo.originalRate > promo.promoRate
        ? promo.originalRate
        : typeof item.rate === "number" &&
          Number.isFinite(item.rate) &&
          item.rate > promo.promoRate
          ? item.rate
          : null;
    const discountAmount = compareAt !== null ? compareAt - promo.promoRate : null;
    const offerLabel =
      promo.label?.trim() ||
      (discountAmount !== null ? `Save ${formatInrPrice(discountAmount)}` : null);

    return {
      sellingPrice: promo.promoRate,
      isStartingPrice: false,
      originalPrice: compareAt,
      discountAmount,
      offerLabel,
      formattedSellingPrice: formatInrPrice(promo.promoRate),
      formattedOriginalPrice: compareAt !== null ? formatInrPrice(compareAt) : null,
    };
  }

  const variants = Array.isArray(item.variants)
    ? item.variants.filter((v) => v.available !== false)
    : [];

  if (variants.length > 0) {
    const prices = variants
      .map((v) => {
        if (typeof v.effectiveRate === "number" && Number.isFinite(v.effectiveRate)) {
          return v.effectiveRate;
        }
        if (typeof v.overrideRate === "number" && Number.isFinite(v.overrideRate)) {
          return v.overrideRate;
        }
        if (typeof item.rate === "number" && Number.isFinite(item.rate)) {
          return Math.round(item.rate * v.multiplier);
        }
        return null;
      })
      .filter((p): p is number => typeof p === "number" && Number.isFinite(p));

    if (prices.length > 0) {
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      const isStartingPrice = max > min;
      const originalPrice =
        !isStartingPrice &&
          typeof item.globalRate === "number" &&
          Number.isFinite(item.globalRate) &&
          item.globalRate > min
          ? item.globalRate
          : null;
      const discountAmount = originalPrice !== null ? originalPrice - min : null;

      return {
        sellingPrice: min,
        isStartingPrice,
        originalPrice,
        discountAmount,
        offerLabel: discountAmount !== null ? `Save ${formatInrPrice(discountAmount)}` : null,
        formattedSellingPrice: formatInrPrice(min),
        formattedOriginalPrice: originalPrice !== null ? formatInrPrice(originalPrice) : null,
      };
    }
  }

  if (typeof item.rate === "number" && Number.isFinite(item.rate)) {
    const originalPrice =
      typeof item.globalRate === "number" &&
        Number.isFinite(item.globalRate) &&
        item.globalRate > item.rate
        ? item.globalRate
        : null;
    const discountAmount =
      originalPrice !== null ? originalPrice - item.rate : null;

    return {
      sellingPrice: item.rate,
      isStartingPrice: false,
      originalPrice,
      discountAmount,
      offerLabel: discountAmount !== null ? `Save ${formatInrPrice(discountAmount)}` : null,
      formattedSellingPrice: formatInrPrice(item.rate),
      formattedOriginalPrice: originalPrice !== null ? formatInrPrice(originalPrice) : null,
    };
  }

  return {
    sellingPrice: null,
    isStartingPrice: false,
    originalPrice: null,
    discountAmount: null,
    offerLabel: null,
    formattedSellingPrice: null,
    formattedOriginalPrice: null,
  };
}

export interface SelectedSignatureSpecialties {
  hidden: boolean;
  featuredDish: MenuItem | null;
  specialtyDishes: MenuItem[];
  categoryMap: Map<string, MenuCategory>;
}

/**
 * Pure selector enforcing Section 03 rules:
 *  - Zero hardcoded dish IDs, categories, names, descriptions, images, or prices.
 *  - Strictly hides unavailable dishes.
 *  - Preserves admin-defined display ordering and deduplicates dishes.
 *  - Never substitutes an arbitrary hardcoded category/item fallback.
 */
export function selectSignatureSpecialties({
  items,
  categories = [],
  config,
  isAllowedCategory = () => true,
}: {
  items: MenuItem[];
  categories?: MenuCategory[];
  config?: SignatureSpecialtiesConfig;
  isAllowedCategory?: (categoryId: string) => boolean;
}): SelectedSignatureSpecialties {
  const categoryMap = new Map<string, MenuCategory>();
  for (const cat of categories) {
    if (cat && isAllowedCategory(cat.id)) {
      categoryMap.set(cat.id, cat);
    }
  }

  if (config && config.visible === false) {
    return { hidden: true, featuredDish: null, specialtyDishes: [], categoryMap };
  }

  const available = items.filter(
    (i) => i && i.available === true && isAllowedCategory(i.category)
  );
  const byId = new Map<string, MenuItem>();
  for (const item of available) {
    byId.set(item.id, item);
  }

  // Admin-configured featured dish first; otherwise first admin-ordered specialty dish;
  // otherwise first DB-flagged featured dish (never a hardcoded category/name).
  const featuredIdsToTry: string[] = [];
  if (config?.featuredItemId) featuredIdsToTry.push(config.featuredItemId);
  if (Array.isArray(config?.specialtyItemIds)) {
    featuredIdsToTry.push(...config.specialtyItemIds);
  }

  let featuredDish: MenuItem | null = null;
  for (const id of featuredIdsToTry) {
    const candidate = byId.get(id);
    if (candidate) {
      featuredDish = candidate;
      break;
    }
  }
  if (!featuredDish) {
    featuredDish = available.find((i) => i.featured === true) ?? null;
  }

  // Specialty carousel: preserve exact admin-defined order with zero duplicates.
  // When no admin list is configured, use DB-flagged featured dishes (no hardcoded count cap or fake items).
  const seen = new Set<string>();
  if (featuredDish) seen.add(featuredDish.id);

  const specialtyDishes: MenuItem[] = [];
  const sourceList =
    Array.isArray(config?.specialtyItemIds) && config.specialtyItemIds.length > 0
      ? config.specialtyItemIds.map((id) => byId.get(id)).filter((x): x is MenuItem => Boolean(x))
      : available.filter((i) => i.featured === true);

  for (const item of sourceList) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    specialtyDishes.push(item);
  }

  return {
    hidden: false,
    featuredDish,
    specialtyDishes,
    categoryMap,
  };
}
