import { readStore } from "@/lib/store";
import {
  filterV1RestaurantCategories,
  filterV1RestaurantMenu,
  isV1RestaurantCategory,
} from "@/lib/v1Scope";
import type { MenuCategory, MenuItem } from "@/lib/types";

export async function getCatalogData(branchId?: string) {
  const store = await readStore(branchId);
  return {
    categories: filterV1RestaurantCategories(store.categories),
    items: filterV1RestaurantMenu(store.menu),
    branches: store.branches,
  };
}

export async function getCategoryPageData(categorySlug: string): Promise<{
  category: MenuCategory | null;
  categories: MenuCategory[];
  items: MenuItem[];
}> {
  const store = await readStore();
  const categories = filterV1RestaurantCategories(store.categories);
  const items = filterV1RestaurantMenu(store.menu);

  if (!isV1RestaurantCategory(categorySlug)) {
    return { category: null, categories, items: [] };
  }

  const category = categories.find((c) => c.id === categorySlug) ?? null;

  if (!category) {
    return { category: null, categories, items: [] };
  }

  return {
    category,
    categories,
    items: items.filter((item) => item.category === category.id),
  };
}

export async function searchCatalogItems(query: string): Promise<{
  query: string;
  categories: MenuCategory[];
  items: MenuItem[];
}> {
  const store = await readStore();
  const categories = filterV1RestaurantCategories(store.categories);
  const allowedItems = filterV1RestaurantMenu(store.menu);
  const q = query.trim().toLowerCase();
  if (!q) {
    return { query: "", categories, items: allowedItems };
  }

  const items = allowedItems.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      (item.note ?? "").toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
  );

  return { query: query.trim(), categories, items };
}
