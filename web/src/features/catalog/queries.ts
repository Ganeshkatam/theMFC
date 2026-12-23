import { readStore } from "@/lib/store";
import type { MenuCategory, MenuCategoryId, MenuItem } from "@/lib/types";

export async function getCatalogData(branchId?: string) {
  const store = await readStore(branchId);
  return {
    categories: store.categories,
    items: store.menu,
    branches: store.branches,
  };
}

export async function getCategoryPageData(categorySlug: string): Promise<{
  category: MenuCategory | null;
  categories: MenuCategory[];
  items: MenuItem[];
}> {
  const store = await readStore();
  const category =
    store.categories.find((c) => c.id === (categorySlug as MenuCategoryId)) ??
    null;

  if (!category) {
    return { category: null, categories: store.categories, items: [] };
  }

  return {
    category,
    categories: store.categories,
    items: store.menu.filter((item) => item.category === category.id),
  };
}

export async function searchCatalogItems(query: string): Promise<{
  query: string;
  categories: MenuCategory[];
  items: MenuItem[];
}> {
  const store = await readStore();
  const q = query.trim().toLowerCase();
  if (!q) {
    return { query: "", categories: store.categories, items: store.menu };
  }

  const items = store.menu.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      (item.note ?? "").toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
  );

  return { query: query.trim(), categories: store.categories, items };
}
