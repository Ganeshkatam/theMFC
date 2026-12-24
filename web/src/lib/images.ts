import type { MenuCategoryId, MenuItem } from "./types";

const CATEGORY_THUMBNAILS: Partial<Record<MenuCategoryId, string>> = {
  biryani: "/images/categories/biryani.webp",
  curries: "/images/categories/curries.webp",
  "roti-naans": "/images/categories/roti-naans.webp",
  kababs: "/images/categories/kababs.webp",
  starters: "/images/categories/starters.webp",
  "fried-chicken": "/images/categories/fried-chicken.webp",
  noodles: "/images/categories/noodles.webp",
  "fried-rice": "/images/categories/fried-rice.webp",
  burgers: "/images/categories/burgers.webp",
  beverages: "/images/categories/beverages.webp",
};

export function getMenuItemImage(
  item: Pick<MenuItem, "category" | "imageUrl">
): string {
  const url = item.imageUrl?.trim();
  if (
    url &&
    !/\/(dish|combo|sweet|fullcake|gulab-jamun|snacks)\.webp(\?|$)/i.test(url)
  ) {
    return url;
  }
  return CATEGORY_THUMBNAILS[item.category] || "/images/categories/biryani.webp";
}
