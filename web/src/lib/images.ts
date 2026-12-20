import type { MenuCategoryId, MenuItem } from "./types";

const SUPABASE_PUBLIC_BUCKET =
  "https://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/public/menu-images";

const CATEGORY_THUMBNAILS: Record<MenuCategoryId, string> = {
  sweets: `${SUPABASE_PUBLIC_BUCKET}/gulab-jamun.webp`,
  namkeen: `${SUPABASE_PUBLIC_BUCKET}/snacks.webp`,
  bakery: `${SUPABASE_PUBLIC_BUCKET}/fullcake.webp`,
  cakes: `${SUPABASE_PUBLIC_BUCKET}/fullcake.webp`,
  biryani: `${SUPABASE_PUBLIC_BUCKET}/biryaniplate.webp`,
  curries: `${SUPABASE_PUBLIC_BUCKET}/dish.webp`,
  tandoori: `${SUPABASE_PUBLIC_BUCKET}/dish.webp`,
  "indo-chinese": `${SUPABASE_PUBLIC_BUCKET}/dish.webp`,
  "fast-food": `${SUPABASE_PUBLIC_BUCKET}/combo.webp`,
  beverages: `${SUPABASE_PUBLIC_BUCKET}/combo.webp`,
};

export function getMenuItemImage(
  item: Pick<MenuItem, "category" | "imageUrl">
): string {
  if (item.imageUrl && item.imageUrl.trim()) {
    return item.imageUrl.trim();
  }
  return CATEGORY_THUMBNAILS[item.category] || `${SUPABASE_PUBLIC_BUCKET}/sweet.webp`;
}
