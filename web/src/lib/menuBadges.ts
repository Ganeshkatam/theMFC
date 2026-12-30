/**
 * Pure, database-driven badge and coupon-hint resolvers for `/menu`.
 * Zero runtime relative imports so Node `--experimental-strip-types` tests run directly.
 */

export interface MenuBadgeItemLike {
  id: string;
  name: string;
  category: string;
  featured?: boolean;
  isChefCombo?: boolean;
  note?: string | null;
}

export interface MenuBadgeOfferLike {
  id: string;
  title: string;
  badgeLabel: string;
  couponCode?: string | null;
  discountType: "percentage" | "fixed_amount";
  discountValue: number;
  scope: "product" | "category" | "cart";
  minOrderInr?: number | null;
  customerEligibility?: "all" | "authenticated" | "new_customer";
  showBanner?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  productIds?: string[];
  categoryIds?: string[];
}

export interface CouponHint {
  offerId: string;
  couponCode: string | null;
  badgeLabel: string;
  label: string;
  scope: "product" | "category";
}

export type CardPrimaryBadge =
  | { kind: "offer"; label: string }
  | { kind: "combo"; label: "Family Pack" | "Combo" }
  | { kind: "special"; label: "MFC Special" }
  | { kind: "popular"; label: "Popular" };

export function isMfcSpecialItem(name: string | null | undefined): boolean {
  if (typeof name !== "string") return false;
  return /\bmfc\s*(?:spl\.?|special)\b/i.test(name);
}

export function isFamilyPackItem(name: string | null | undefined): boolean {
  if (typeof name !== "string") return false;
  return /\bfamily\s*pack\b|\bkhazana\b|\bbig\s*bucket\b/i.test(name);
}

export function formatShortNoteTag(note: string | null | undefined): string | null {
  if (typeof note !== "string") return null;
  const trimmed = note.trim();
  if (!trimmed) return null;

  const prepMatch = trimmed.match(/prepar(?:ing|ation)\s*time\s*(\d+\s*(?:min|mins|hr|hrs))/i);
  if (prepMatch) {
    return `Prep ${prepMatch[1].replace(/\s+/g, " ")}`;
  }

  const normalized = trimmed.replace(/\s+/g, " ");
  if (normalized.length <= 40) return normalized;
  const sliced = normalized.slice(0, 38);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 20 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

function isOfferEligibleNow(offer: MenuBadgeOfferLike, nowMs: number): boolean {
  if (!offer?.id || !offer.title) return false;
  if (!Number.isFinite(offer.discountValue) || offer.discountValue <= 0) return false;
  if (offer.startsAt) {
    const startMs = Date.parse(offer.startsAt);
    if (Number.isFinite(startMs) && startMs > nowMs) return false;
  }
  if (offer.endsAt) {
    const endMs = Date.parse(offer.endsAt);
    if (Number.isFinite(endMs) && endMs < nowMs) return false;
  }
  return true;
}

function formatOfferBadge(offer: MenuBadgeOfferLike): string {
  if (offer.badgeLabel && offer.badgeLabel.trim()) return offer.badgeLabel.trim();
  return offer.discountType === "percentage"
    ? `${offer.discountValue}% OFF`
    : `₹${offer.discountValue} OFF`;
}

function formatHintLabel(offer: MenuBadgeOfferLike): string {
  const badge = formatOfferBadge(offer);
  const code = offer.couponCode?.trim();
  return code ? `${badge} · ${code}` : badge;
}

/**
 * Maps each eligible item ID to its best matching active coupon offer.
 * Product-scoped offers beat category-scoped offers; cart-wide offers are
 * intentionally omitted on individual cards (they appear in the top offers strip).
 */
export function buildCouponHintsByItem(
  items: readonly MenuBadgeItemLike[],
  offers: readonly MenuBadgeOfferLike[] = [],
  nowMs: number = Date.now()
): Map<string, CouponHint> {
  const result = new Map<string, CouponHint>();
  if (!Array.isArray(items) || !Array.isArray(offers) || offers.length === 0) {
    return result;
  }

  const active = offers.filter((o) => isOfferEligibleNow(o, nowMs));
  if (active.length === 0) return result;

  const productOfferMap = new Map<string, MenuBadgeOfferLike>();
  const categoryOfferMap = new Map<string, MenuBadgeOfferLike>();

  for (const offer of active) {
    if (offer.scope === "product" && Array.isArray(offer.productIds)) {
      for (const rawId of offer.productIds) {
        const id = String(rawId || "").trim().toLowerCase();
        if (!id) continue;
        const prev = productOfferMap.get(id);
        if (!prev || offer.discountValue > prev.discountValue) {
          productOfferMap.set(id, offer);
        }
      }
    } else if (offer.scope === "category" && Array.isArray(offer.categoryIds)) {
      for (const rawCat of offer.categoryIds) {
        const cat = String(rawCat || "").trim().toLowerCase();
        if (!cat) continue;
        const prev = categoryOfferMap.get(cat);
        if (!prev || offer.discountValue > prev.discountValue) {
          categoryOfferMap.set(cat, offer);
        }
      }
    }
  }

  for (const item of items) {
    const id = item.id.trim().toLowerCase();
    const cat = item.category.trim().toLowerCase();
    const productOffer = productOfferMap.get(id);
    if (productOffer) {
      result.set(item.id, {
        offerId: productOffer.id,
        couponCode: productOffer.couponCode?.trim() || null,
        badgeLabel: formatOfferBadge(productOffer),
        label: formatHintLabel(productOffer),
        scope: "product",
      });
      continue;
    }
    const categoryOffer = categoryOfferMap.get(cat);
    if (categoryOffer) {
      result.set(item.id, {
        offerId: categoryOffer.id,
        couponCode: categoryOffer.couponCode?.trim() || null,
        badgeLabel: formatOfferBadge(categoryOffer),
        label: formatHintLabel(categoryOffer),
        scope: "category",
      });
    }
  }

  return result;
}

/**
 * Selects the single highest-priority real badge for the photo corner so
 * mobile cards stay uncluttered.
 */
export function resolveCardPrimaryBadge(
  item: MenuBadgeItemLike,
  autoOfferLabel?: string | null
): CardPrimaryBadge | null {
  if (autoOfferLabel && autoOfferLabel.trim()) {
    return { kind: "offer", label: autoOfferLabel.trim() };
  }
  if (item.isChefCombo) {
    return {
      kind: "combo",
      label: isFamilyPackItem(item.name) ? "Family Pack" : "Combo",
    };
  }
  if (isMfcSpecialItem(item.name)) {
    return { kind: "special", label: "MFC Special" };
  }
  if (item.featured) {
    return { kind: "popular", label: "Popular" };
  }
  return null;
}

/**
 * Selects up to 1 secondary corner badge only when distinct from primary
 * (e.g. a Family Pack that is also Featured or MFC Special stays clean on `sm+`).
 */
export function resolveCardSecondaryBadge(
  item: MenuBadgeItemLike,
  primary: CardPrimaryBadge | null
): CardPrimaryBadge | null {
  if (!primary || primary.kind === "popular") return null;
  if (primary.kind === "combo" && item.featured) {
    return { kind: "popular", label: "Popular" };
  }
  if (primary.kind === "special" && item.featured) {
    return { kind: "popular", label: "Popular" };
  }
  if (primary.kind === "offer" && item.isChefCombo) {
    return {
      kind: "combo",
      label: isFamilyPackItem(item.name) ? "Family Pack" : "Combo",
    };
  }
  return null;
}
