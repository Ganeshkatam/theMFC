/**
 * Authoritative MFC V1 Restaurant-Only Category Allowlist.
 *
 * Source of truth: docs/product/PRODUCT_SCOPE_V1.md & docs/decisions/OPEN_DECISIONS.md (D-05).
 * Independent sweets, bakery, namkeen, cakes, pastries and catering storefronts are
 * deferred from V1 customer presentation. Historical database records, order lines,
 * product images, and admin catalogue management remain intact.
 */

export const V1_RESTAURANT_CATEGORY_IDS = Object.freeze([
  "biryani",
  "curries",
  "roti-naans",
  "kababs",
  "starters",
  "fried-chicken",
  "noodles",
  "fried-rice",
  "burgers",
  "mocktails",
  "milkshakes",
  "beverages",
]);

export const DEFERRED_V1_CATEGORY_IDS = Object.freeze([
  "sweets",
  "namkeen",
  "bakery",
  "cakes",
  "pastries",
]);

const V1_RESTAURANT_CATEGORY_SET = new Set(V1_RESTAURANT_CATEGORY_IDS);

export function isV1RestaurantCategory(categoryId) {
  return (
    typeof categoryId === "string" &&
    V1_RESTAURANT_CATEGORY_SET.has(categoryId.trim().toLowerCase())
  );
}

export function filterV1RestaurantCategories(categories = []) {
  if (!Array.isArray(categories)) return [];
  return categories.filter((c) => c && isV1RestaurantCategory(c.id));
}

export function filterV1RestaurantMenu(items = []) {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => item && isV1RestaurantCategory(item.category));
}
