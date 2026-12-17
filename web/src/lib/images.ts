import type { MenuCategoryId, MenuItem } from "./types";

const CATEGORY_THUMBNAILS: Record<MenuCategoryId, string> = {
  sweets: "/images/gulab-jamun.webp",
  namkeen: "/images/snacks.webp",
  bakery: "/images/fullcake.webp",
  "biryani-meals": "/images/biryaniplate.webp",
  "chinese-tandoor": "/images/dish.webp",
  "fast-food-beverages": "/images/combo.webp",
};

export function getMenuItemImage(
  item: Pick<MenuItem, "category" | "imageUrl">
): string {
  if (item.imageUrl && item.imageUrl.trim()) {
    return item.imageUrl.trim();
  }
  return CATEGORY_THUMBNAILS[item.category] || "/images/sweet.webp";
}
