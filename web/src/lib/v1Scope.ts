import type { MenuCategory, MenuCategoryId, MenuItem, StoreData } from "@/lib/types";

/**
 * Authoritative MFC V1 Restaurant-Only Category Allowlist (FE-01A).
 *
 * Source of truth: docs/product/PRODUCT_SCOPE_V1.md & docs/decisions/OPEN_DECISIONS.md (D-05).
 * Enforced consistently at the customer web data boundary across homepage, desktop/mobile
 * navigation, menu explorer, category pages, search, featured carousel, and product modal.
 * Historical orders and backend/admin catalogue records are never deleted or filtered.
 */
export const V1_RESTAURANT_CATEGORY_IDS = [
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
] as const satisfies readonly MenuCategoryId[];

export type V1RestaurantCategoryId = (typeof V1_RESTAURANT_CATEGORY_IDS)[number];

export const DEFERRED_V1_CATEGORY_IDS = [
  "sweets",
  "namkeen",
  "bakery",
  "cakes",
  "pastries",
] as const satisfies readonly MenuCategoryId[];

const V1_RESTAURANT_CATEGORY_SET = new Set<string>(V1_RESTAURANT_CATEGORY_IDS);

export function isV1RestaurantCategory(categoryId: string | null | undefined): categoryId is V1RestaurantCategoryId {
  return (
    typeof categoryId === "string" &&
    V1_RESTAURANT_CATEGORY_SET.has(categoryId.trim().toLowerCase())
  );
}

export function filterV1RestaurantCategories(categories: MenuCategory[]): MenuCategory[] {
  if (!Array.isArray(categories)) return [];
  return categories.filter((c) => c && isV1RestaurantCategory(c.id));
}

export function filterV1RestaurantMenu(items: MenuItem[]): MenuItem[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => item && isV1RestaurantCategory(item.category));
}

export function filterV1StoreData(store: StoreData): StoreData {
  return {
    ...store,
    categories: filterV1RestaurantCategories(store.categories),
    menu: filterV1RestaurantMenu(store.menu),
  };
}
