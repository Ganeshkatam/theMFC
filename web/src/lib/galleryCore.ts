/**
 * Pure gallery normalization and asymmetric layout helpers.
 * Zero runtime relative imports so both Next.js Turbopack and
 * Node `--experimental-strip-types` tests can execute directly.
 */

export type GalleryGroup = "food" | "dining" | "kitchen" | "general";

export interface GalleryImageLike {
  id: string;
  imageUrl?: string | null;
  altText?: string | null;
  caption?: string | null;
  categoryGroup?: GalleryGroup | string | null;
  sortOrder?: number | null;
  updatedAt?: string | null;
}

export interface NormalizedGalleryImage {
  id: string;
  imageUrl: string;
  altText: string;
  caption: string | null;
  categoryGroup: GalleryGroup;
  sortOrder: number;
  updatedAt: string | null;
}

const SAFE_LOCAL_PATH_RE = /^\/(?:images|media)\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g)$/i;
const VALID_GROUPS = new Set<GalleryGroup>(["food", "dining", "kitchen", "general"]);

export function isSafeGalleryImageUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== "string") return false;
  const value = rawUrl.trim();
  if (!value || value.length > 500) return false;
  if (/[\s\r\n\0\\]/.test(value) || value.includes("..")) return false;
  if (value.startsWith("/")) {
    return SAFE_LOCAL_PATH_RE.test(value);
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.search || parsed.hash) return false;
    return true;
  } catch {
    return false;
  }
}

export function normalizeGalleryImages(
  items: readonly GalleryImageLike[] | null | undefined
): NormalizedGalleryImage[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const seen = new Set<string>();
  const valid: NormalizedGalleryImage[] = [];

  for (const item of items) {
    if (!item || typeof item.id !== "string" || !item.id.trim()) continue;
    if (seen.has(item.id)) continue;
    if (!isSafeGalleryImageUrl(item.imageUrl)) continue;
    const alt = typeof item.altText === "string" ? item.altText.trim() : "";
    if (alt.length < 3) continue;

    seen.add(item.id);
    const groupRaw =
      typeof item.categoryGroup === "string"
        ? item.categoryGroup.trim().toLowerCase()
        : "general";
    const categoryGroup: GalleryGroup = VALID_GROUPS.has(groupRaw as GalleryGroup)
      ? (groupRaw as GalleryGroup)
      : "general";
    const sortOrder =
      typeof item.sortOrder === "number" && Number.isFinite(item.sortOrder)
        ? item.sortOrder
        : 0;
    const caption =
      typeof item.caption === "string" && item.caption.trim()
        ? item.caption.trim()
        : null;

    valid.push({
      id: item.id.trim(),
      imageUrl: item.imageUrl.trim(),
      altText: alt,
      caption,
      categoryGroup,
      sortOrder,
      updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : null,
    });
  }

  valid.sort((a, b) => a.sortOrder - b.sortOrder);
  return valid;
}

export interface GalleryHomepageSlots {
  /** Primary large images rendered in the left column (up to 2). */
  primary: NormalizedGalleryImage[];
  /** Supporting smaller images rendered in the right column (up to 3). */
  secondary: NormalizedGalleryImage[];
  /** Total images available beyond the homepage showcase preview. */
  overflowCount: number;
}

/**
 * Splits normalized images into the approved asymmetric "Inside MFC" showcase
 * without inventing blank placeholder tiles for missing slots.
 *   - 0 items: primary [], secondary []
 *   - 1 item:  primary [0], secondary []
 *   - 2 items: primary [0, 1], secondary []
 *   - 3 items: primary [0, 1], secondary [2]
 *   - 4 items: primary [0, 1], secondary [2, 3]
 *   - 5+ items: primary [0, 1], secondary [2, 3, 4], overflowCount = len - 5
 */
export function buildGalleryHomepageSlots(
  images: readonly NormalizedGalleryImage[]
): GalleryHomepageSlots {
  const capped = images.slice(0, 5);
  return {
    primary: capped.slice(0, 2),
    secondary: capped.slice(2, 5),
    overflowCount: Math.max(0, images.length - 5),
  };
}

export function listAvailableGalleryGroups(
  images: readonly NormalizedGalleryImage[]
): GalleryGroup[] {
  const found = new Set<GalleryGroup>();
  for (const img of images) {
    found.add(img.categoryGroup);
  }
  const order: GalleryGroup[] = ["food", "dining", "kitchen", "general"];
  return order.filter((g) => found.has(g));
}
