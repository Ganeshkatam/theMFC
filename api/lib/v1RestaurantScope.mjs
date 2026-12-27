/**
 * Authoritative MFC V1 Restaurant-Only Category Allowlist.
 *
 * MFC V1 allows the 12 restaurant and drink categories below.
 * Non-restaurant categories (sweets, bakery, cakes, namkeen, pastries, catering)
 * are strictly rejected by the runtime allowlist so they never leak into
 * customer-facing catalogue, navigation, or search.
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
  "catering",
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
