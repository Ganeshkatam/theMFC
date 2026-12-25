/**
 * Pure database-driven helpers for the Offers & Promotions editorial section.
 * Zero runtime relative imports so both Next.js Turbopack and
 * Node `--experimental-strip-types` execute directly.
 */

export interface OfferLike {
  id: string;
  title: string;
  description?: string | null;
  badgeLabel: string;
  couponCode?: string | null;
  discountType: "percentage" | "fixed_amount";
  discountValue: number;
  scope: "product" | "category" | "cart";
  minOrderInr?: number | null;
  maxDiscountInr?: number | null;
  customerEligibility?: "all" | "authenticated" | "new_customer";
  showBanner?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  productIds?: string[];
  categoryIds?: string[];
}

export interface OfferMediaCandidate {
  id: string;
  category?: string;
  imageUrl?: string | null;
}

export function isOfferCurrentlyEligible(
  offer: OfferLike | null | undefined,
  nowMs = Date.now()
): offer is OfferLike {
  if (!offer || typeof offer.id !== "string" || !offer.id.trim()) return false;
  if (!offer.title || !offer.title.trim()) return false;
  if (typeof offer.discountValue !== "number" || !Number.isFinite(offer.discountValue) || offer.discountValue <= 0) {
    return false;
  }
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

export function filterActiveEligibleOffers(
  offers: readonly OfferLike[] | null | undefined,
  { bannerOnly = true, nowMs = Date.now() }: { bannerOnly?: boolean; nowMs?: number } = {}
): OfferLike[] {
  if (!Array.isArray(offers) || offers.length === 0) return [];
  const seen = new Set<string>();
  const out: OfferLike[] = [];
  for (const offer of offers) {
    if (!isOfferCurrentlyEligible(offer, nowMs)) continue;
    if (bannerOnly && offer.showBanner === false) continue;
    if (seen.has(offer.id)) continue;
    seen.add(offer.id);
    out.push(offer);
  }
  return out;
}

export function resolveOfferHref(offer: OfferLike): string {
  if (
    offer.scope === "category" &&
    Array.isArray(offer.categoryIds) &&
    offer.categoryIds.length === 1 &&
    offer.categoryIds[0]
  ) {
    return `/menu/${encodeURIComponent(offer.categoryIds[0])}`;
  }
  return "/menu";
}

export function formatOfferDiscountBadge(offer: OfferLike): string {
  if (offer.badgeLabel && offer.badgeLabel.trim()) return offer.badgeLabel.trim();
  if (offer.discountType === "percentage") {
    return `${offer.discountValue}% OFF`;
  }
  return `₹${offer.discountValue} OFF`;
}

export function resolveOfferConditions(offer: OfferLike): string[] {
  const chips: string[] = [];
  if (typeof offer.minOrderInr === "number" && offer.minOrderInr > 0) {
    chips.push(`Min. Order ₹${offer.minOrderInr}`);
  }
  if (
    offer.discountType === "percentage" &&
    typeof offer.maxDiscountInr === "number" &&
    offer.maxDiscountInr > 0
  ) {
    chips.push(`Max. ₹${offer.maxDiscountInr} off`);
  }
  if (offer.customerEligibility === "new_customer") {
    chips.push("New customers");
  } else if (offer.customerEligibility === "authenticated") {
    chips.push("Members only");
  }
  if (offer.endsAt) {
    const ms = Date.parse(offer.endsAt);
    if (Number.isFinite(ms)) {
      const formatted = new Date(ms).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kolkata",
      });
      chips.push(`Ends ${formatted}`);
    }
  }
  return chips;
}

function isSafeOfferImageUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

/**
 * Returns ONLY a verified DB imageUrl linked directly to an eligible product
 * or category. Never substitutes hardcoded, stock, or AI-generated food photos.
 */
export function resolveOfferImage(
  offer: OfferLike,
  menuItems: readonly OfferMediaCandidate[] = [],
  categories: readonly OfferMediaCandidate[] = []
): { src: string; alt: string } | null {
  if (Array.isArray(offer.productIds) && offer.productIds.length > 0) {
    const idSet = new Set(offer.productIds);
    const matched = menuItems.find(
      (m) => idSet.has(m.id) && isSafeOfferImageUrl(m.imageUrl) !== null
    );
    const safeSrc = isSafeOfferImageUrl(matched?.imageUrl);
    if (safeSrc) {
      return { src: safeSrc, alt: offer.title };
    }
  }
  if (Array.isArray(offer.categoryIds) && offer.categoryIds.length > 0) {
    const catSet = new Set(offer.categoryIds);
    const matchedCat = categories.find(
      (c) => catSet.has(c.id) && isSafeOfferImageUrl(c.imageUrl) !== null
    );
    const safeCatSrc = isSafeOfferImageUrl(matchedCat?.imageUrl);
    if (safeCatSrc) {
      return { src: safeCatSrc, alt: offer.title };
    }
    const matchedItem = menuItems.find(
      (m) => m.category && catSet.has(m.category) && isSafeOfferImageUrl(m.imageUrl) !== null
    );
    const safeItemSrc = isSafeOfferImageUrl(matchedItem?.imageUrl);
    if (safeItemSrc) {
      return { src: safeItemSrc, alt: offer.title };
    }
  }
  return null;
}

export interface OfferShowcasePage {
  featured: OfferLike | null;
  supporting: OfferLike[];
  pageIndex: number;
  totalPages: number;
}

export function selectOfferShowcasePage(
  offers: readonly OfferLike[],
  requestedPage = 0,
  pageSize = 2
): OfferShowcasePage {
  if (offers.length === 0) {
    return { featured: null, supporting: [], pageIndex: 0, totalPages: 0 };
  }
  const featured = offers[0];
  const rest = offers.slice(1);
  if (rest.length === 0) {
    return { featured, supporting: [], pageIndex: 0, totalPages: 1 };
  }
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.ceil(rest.length / safeSize);
  const pageIndex = Math.max(0, Math.min(totalPages - 1, requestedPage));
  const start = pageIndex * safeSize;
  return {
    featured,
    supporting: rest.slice(start, start + safeSize),
    pageIndex,
    totalPages,
  };
}
