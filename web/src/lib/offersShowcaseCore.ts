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

const SAFE_OFFER_SLUG_RE = /^[a-z0-9-]+$/;

function normalizeOfferSlugList(raw: unknown, maxItems: number): string[] {
  if (!Array.isArray(raw)) return [];
  return [
    ...new Set(
      raw
        .map((v) => String(v ?? "").trim().toLowerCase())
        .filter((s) => s.length > 0 && s.length <= 80 && SAFE_OFFER_SLUG_RE.test(s))
    ),
  ]
    .sort()
    .slice(0, maxItems);
}

/**
 * Resolves an offer CTA destination using ONLY supported `/menu` query params:
 *   - product scope: `/menu?ids=<sorted,deduped>`
 *   - single category: `/menu?category=<id>`
 *   - multi-category: `/menu?categories=<sorted,deduped>`
 *   - cart-wide or empty scope: `/menu`
 *
 * Intentionally avoids `/menu?offer=true` because coupon-gated offers do not
 * populate `item.activeOffer` on menu sticker prices.
 */
export function resolveOfferHref(offer: OfferLike): string {
  if (offer.scope === "product") {
    const ids = normalizeOfferSlugList(offer.productIds, 25);
    if (ids.length > 0) {
      return `/menu?ids=${ids.map(encodeURIComponent).join(",")}`;
    }
    return "/menu";
  }

  if (offer.scope === "category") {
    const cats = normalizeOfferSlugList(offer.categoryIds, 20);
    if (cats.length === 1) {
      return `/menu?category=${encodeURIComponent(cats[0])}`;
    }
    if (cats.length > 1) {
      return `/menu?categories=${cats.map(encodeURIComponent).join(",")}`;
    }
    return "/menu";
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

export type OfferFilterKey = "all" | "combo" | "flat" | "percentage";
export type OfferSortKey = "latest" | "ending_soon" | "highest_discount" | "lowest_min";

export const OFFER_FILTER_LABELS: Record<OfferFilterKey, string> = {
  all: "All Offers",
  combo: "Combo Offers",
  flat: "Flat Discount",
  percentage: "Percentage Off",
};

export const OFFER_SORT_LABELS: Record<OfferSortKey, string> = {
  latest: "Latest",
  ending_soon: "Ending Soon",
  highest_discount: "Highest Value",
  lowest_min: "Lowest Min. Order",
};

export function isOfferFilterKey(value: string | null | undefined): value is OfferFilterKey {
  return value === "all" || value === "combo" || value === "flat" || value === "percentage";
}

export function isOfferSortKey(value: string | null | undefined): value is OfferSortKey {
  return (
    value === "latest" ||
    value === "ending_soon" ||
    value === "highest_discount" ||
    value === "lowest_min"
  );
}

export function isComboOffer(offer: OfferLike): boolean {
  if (/combo|family pack/i.test(offer.title) || /combo/i.test(offer.description || "")) {
    return true;
  }
  return offer.scope === "product" && Array.isArray(offer.productIds) && offer.productIds.length >= 2;
}

export function matchesOfferFilter(offer: OfferLike, filter: OfferFilterKey): boolean {
  switch (filter) {
    case "all":
      return true;
    case "combo":
      return isComboOffer(offer);
    case "flat":
      return offer.discountType === "fixed_amount";
    case "percentage":
      return offer.discountType === "percentage";
    default:
      return true;
  }
}

export function getAvailableOfferFilters(offers: readonly OfferLike[]): OfferFilterKey[] {
  const keys: OfferFilterKey[] = ["all"];
  if (offers.some((o) => matchesOfferFilter(o, "combo"))) keys.push("combo");
  if (offers.some((o) => matchesOfferFilter(o, "flat"))) keys.push("flat");
  if (offers.some((o) => matchesOfferFilter(o, "percentage"))) keys.push("percentage");
  return keys;
}

export function filterOffersByDiscovery(
  offers: readonly OfferLike[],
  filter: OfferFilterKey
): OfferLike[] {
  if (filter === "all") return [...offers];
  return offers.filter((offer) => matchesOfferFilter(offer, filter));
}

export function sortOffersForDiscovery(
  offers: readonly OfferLike[],
  sort: OfferSortKey
): OfferLike[] {
  const copy = [...offers];
  const toMs = (iso: string | null | undefined, fallback: number) => {
    if (!iso) return fallback;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : fallback;
  };
  copy.sort((a, b) => {
    if (sort === "ending_soon") {
      const diff = toMs(a.endsAt, Number.MAX_SAFE_INTEGER) - toMs(b.endsAt, Number.MAX_SAFE_INTEGER);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    }
    if (sort === "highest_discount") {
      const aScore = a.maxDiscountInr ?? a.discountValue;
      const bScore = b.maxDiscountInr ?? b.discountValue;
      if (bScore !== aScore) return bScore - aScore;
      return b.discountValue - a.discountValue || a.id.localeCompare(b.id);
    }
    if (sort === "lowest_min") {
      const diff = (a.minOrderInr ?? 0) - (b.minOrderInr ?? 0);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    }
    // latest (startsAt desc, deterministic tie-break by id)
    const startDiff = toMs(b.startsAt, 0) - toMs(a.startsAt, 0);
    if (startDiff !== 0) return startDiff;
    return a.id.localeCompare(b.id);
  });
  return copy;
}

export function formatOfferValidity(offer: OfferLike): string | null {
  if (!offer.endsAt) return null;
  const ms = Date.parse(offer.endsAt);
  if (!Number.isFinite(ms)) return null;
  const formatted = new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  return `Valid till ${formatted}`;
}

export function resolveOfferTag(offer: OfferLike): {
  label: string;
  tone: "new_customer" | "combo" | "limited" | "member" | "discount";
} {
  if (offer.customerEligibility === "new_customer") {
    return { label: "New Customer Offer", tone: "new_customer" };
  }
  if (offer.customerEligibility === "authenticated") {
    return { label: "Members Only", tone: "member" };
  }
  if (isComboOffer(offer)) {
    return { label: "Combo Offer", tone: "combo" };
  }
  if (offer.endsAt) {
    return { label: "Limited Time", tone: "limited" };
  }
  return {
    label: offer.discountType === "fixed_amount" ? "Flat Discount" : "Percentage Off",
    tone: "discount",
  };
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
