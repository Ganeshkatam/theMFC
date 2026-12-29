import { cache } from "react";
import { apiFetch } from "@/lib/api/client";
import { GalleryResponseSchema, StoreDataSchema } from "@/lib/api/schemas";
import { filterV1StoreData } from "@/lib/v1Scope";
import { normalizeGalleryImages } from "@/lib/galleryCore";
import type { GalleryImage, StoreData } from "./types";

export { getApiBase } from "@/lib/env";

export type StoreFetchResult =
  | { ok: true; data: StoreData }
  | { ok: false; reason: "not-configured" | "unreachable" };

export type GalleryFetchResult =
  | { ok: true; images: GalleryImage[] }
  | { ok: false; images: GalleryImage[]; error: string };

export const readStoreSafe = cache(
  async (branchId?: string): Promise<StoreFetchResult> => {
    const trimmedBranch = branchId?.trim() || "";
    const query = trimmedBranch
      ? `?branchId=${encodeURIComponent(trimmedBranch)}`
      : "";
    // Branch-scoped reads stay uncached for live branch pricing; global catalogue
    // uses a 5-minute Next.js Data Cache (StoreSyncPoller handles live invalidation).
    const result = await apiFetch(
      `/store${query}`,
      StoreDataSchema,
      trimmedBranch ? { cache: "no-store" } : { next: { revalidate: 300 } }
    );
    if (!result.ok) {
      return {
        ok: false,
        reason:
          result.error.code === "API_NOT_CONFIGURED"
            ? "not-configured"
            : "unreachable",
      };
    }
    return { ok: true, data: filterV1StoreData(result.data) };
  }
);

export async function readStore(branchId?: string): Promise<StoreData> {
  const result = await readStoreSafe(branchId);
  if (!result.ok) {
    throw new Error(
      result.reason === "not-configured"
        ? "MFC_API_URL is not configured."
        : "Could not reach the MFC API server."
    );
  }
  return result.data;
}

export const readGallerySafe = cache(
  async (limit = 60): Promise<GalleryFetchResult> => {
    const safeLimit = Math.max(1, Math.min(60, Math.floor(Number(limit) || 60)));
    const result = await apiFetch(
      `/gallery?limit=${safeLimit}`,
      GalleryResponseSchema,
      {
        next: { revalidate: 60 },
      }
    );
    if (!result.ok) {
      return {
        ok: false,
        images: [],
        error: "Unable to load gallery photographs right now.",
      };
    }
    return {
      ok: true,
      images: normalizeGalleryImages(result.data.images),
    };
  }
);
