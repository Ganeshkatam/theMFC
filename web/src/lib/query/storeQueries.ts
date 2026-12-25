import { getPublicApiBase } from "@/lib/env";
import { WEB_CACHE_TTLS } from "@/lib/cacheConfig";
import type { MenuItem } from "@/lib/types";
import type { StoreVersionPayload } from "@/lib/cataloguePatchCore";

export const queryKeys = {
  store: ["store"] as const,
  storeVersion: ["store", "version"] as const,
  branches: ["branches"] as const,
  menu: (filters?: {
    category?: string;
    dietary?: string;
    availableOnly?: boolean;
  }) => ["menu", filters ?? {}] as const,
  menuItem: (id: string) => ["menu", "item", id] as const,
};

export async function fetchStoreVersion(
  since?: string | null
): Promise<StoreVersionPayload> {
  const apiBase = getPublicApiBase();
  if (!apiBase) {
    throw new Error("API base URL is not configured");
  }
  const qs = since ? `?since=${encodeURIComponent(since)}` : "";
  const res = await fetch(`${apiBase}/store/version${qs}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(WEB_CACHE_TTLS.apiRequestTimeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Store version check failed (${res.status})`);
  }
  return (await res.json()) as StoreVersionPayload;
}

export async function fetchMenuItemsByIds(ids: string[]): Promise<{
  items: MenuItem[];
  removedIds: string[];
  updatedAt: string;
}> {
  const apiBase = getPublicApiBase();
  if (!apiBase) {
    throw new Error("API base URL is not configured");
  }
  const cleaned = [...new Set(ids.map((id) => id.trim()).filter(Boolean))].slice(0, 50);
  if (cleaned.length === 0) {
    return { items: [], removedIds: [], updatedAt: "" };
  }
  const res = await fetch(
    `${apiBase}/menu/items?ids=${encodeURIComponent(cleaned.join(","))}`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(WEB_CACHE_TTLS.apiRequestTimeoutMs),
    }
  );
  if (!res.ok) {
    throw new Error(`Targeted menu item fetch failed (${res.status})`);
  }
  return (await res.json()) as {
    items: MenuItem[];
    removedIds: string[];
    updatedAt: string;
  };
}
