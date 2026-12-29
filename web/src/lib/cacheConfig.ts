export interface WebCacheTtlConfig {
  storeVersionPollMs: number;
  storeVersionStaleMs: number;
  deploymentVersionPollMs: number;
  deploymentCheckThrottleMs: number;
  queryStaleMs: number;
  queryGcMs: number;
  cataloguePatchTtlMs: number;
  chunkReloadCooldownMs: number;
  apiRequestTimeoutMs: number;
  staticMetaTtlMs: number;
  galleryTtlMs: number;
  reviewsTtlMs: number;
  megaMenuTtlMs: number;
  notificationsTtlMs: number;
  offersTtlMs: number;
}

export const WEB_CACHE_TTL_BOUNDS = {
  storeVersionPollMs: { min: 10_000, max: 300_000, fallback: 30_000 },
  storeVersionStaleMs: { min: 5_000, max: 120_000, fallback: 15_000 },
  deploymentVersionPollMs: { min: 30_000, max: 900_000, fallback: 60_000 },
  deploymentCheckThrottleMs: { min: 10_000, max: 300_000, fallback: 15_000 },
  queryStaleMs: { min: 10_000, max: 600_000, fallback: 60_000 },
  queryGcMs: { min: 60_000, max: 30 * 60_000, fallback: 10 * 60_000 },
  cataloguePatchTtlMs: { min: 30_000, max: 30 * 60_000, fallback: 5 * 60_000 },
  chunkReloadCooldownMs: { min: 10_000, max: 180_000, fallback: 30_000 },
  apiRequestTimeoutMs: { min: 2_000, max: 15_000, fallback: 5_000 },
  // Tiered expiry-only cache TTLs (checked on demand / navigation, never background-polled)
  staticMetaTtlMs: { min: 60_000, max: 60 * 60_000, fallback: 15 * 60_000 },
  galleryTtlMs: { min: 60_000, max: 30 * 60_000, fallback: 10 * 60_000 },
  reviewsTtlMs: { min: 60_000, max: 30 * 60_000, fallback: 5 * 60_000 },
  megaMenuTtlMs: { min: 60_000, max: 30 * 60_000, fallback: 10 * 60_000 },
  notificationsTtlMs: { min: 30_000, max: 15 * 60_000, fallback: 2 * 60_000 },
  offersTtlMs: { min: 60_000, max: 30 * 60_000, fallback: 5 * 60_000 },
} as const;

function parseBoundedMs(
  raw: string | undefined,
  bound: { min: number; max: number; fallback: number }
): number {
  if (raw === undefined || raw.trim() === "") return bound.fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return bound.fallback;
  return Math.max(bound.min, Math.min(bound.max, Math.round(parsed)));
}

export function resolveWebCacheTtlConfig(
  env: Record<string, string | undefined> = process.env
): WebCacheTtlConfig {
  const storeVersionPollMs = parseBoundedMs(
    env.NEXT_PUBLIC_STORE_VERSION_POLL_MS,
    WEB_CACHE_TTL_BOUNDS.storeVersionPollMs
  );
  const rawStoreStale = parseBoundedMs(
    env.NEXT_PUBLIC_STORE_VERSION_STALE_MS,
    WEB_CACHE_TTL_BOUNDS.storeVersionStaleMs
  );
  const storeVersionStaleMs = Math.min(rawStoreStale, storeVersionPollMs);

  const queryStaleMs = parseBoundedMs(
    env.NEXT_PUBLIC_QUERY_STALE_TTL_MS,
    WEB_CACHE_TTL_BOUNDS.queryStaleMs
  );
  const rawQueryGc = parseBoundedMs(
    env.NEXT_PUBLIC_QUERY_GC_TTL_MS,
    WEB_CACHE_TTL_BOUNDS.queryGcMs
  );
  const queryGcMs = Math.max(rawQueryGc, queryStaleMs);

  return {
    storeVersionPollMs,
    storeVersionStaleMs,
    deploymentVersionPollMs: parseBoundedMs(
      env.NEXT_PUBLIC_VERSION_POLL_MS,
      WEB_CACHE_TTL_BOUNDS.deploymentVersionPollMs
    ),
    deploymentCheckThrottleMs: parseBoundedMs(
      env.NEXT_PUBLIC_VERSION_THROTTLE_MS,
      WEB_CACHE_TTL_BOUNDS.deploymentCheckThrottleMs
    ),
    queryStaleMs,
    queryGcMs,
    cataloguePatchTtlMs: parseBoundedMs(
      env.NEXT_PUBLIC_CATALOGUE_PATCH_TTL_MS,
      WEB_CACHE_TTL_BOUNDS.cataloguePatchTtlMs
    ),
    chunkReloadCooldownMs: parseBoundedMs(
      env.NEXT_PUBLIC_CHUNK_COOLDOWN_MS,
      WEB_CACHE_TTL_BOUNDS.chunkReloadCooldownMs
    ),
    apiRequestTimeoutMs: parseBoundedMs(
      env.NEXT_PUBLIC_API_TIMEOUT_MS,
      WEB_CACHE_TTL_BOUNDS.apiRequestTimeoutMs
    ),
    staticMetaTtlMs: parseBoundedMs(
      env.NEXT_PUBLIC_STATIC_META_TTL_MS,
      WEB_CACHE_TTL_BOUNDS.staticMetaTtlMs
    ),
    galleryTtlMs: parseBoundedMs(
      env.NEXT_PUBLIC_GALLERY_TTL_MS,
      WEB_CACHE_TTL_BOUNDS.galleryTtlMs
    ),
    reviewsTtlMs: parseBoundedMs(
      env.NEXT_PUBLIC_REVIEWS_TTL_MS,
      WEB_CACHE_TTL_BOUNDS.reviewsTtlMs
    ),
    megaMenuTtlMs: parseBoundedMs(
      env.NEXT_PUBLIC_MEGA_MENU_TTL_MS,
      WEB_CACHE_TTL_BOUNDS.megaMenuTtlMs
    ),
    notificationsTtlMs: parseBoundedMs(
      env.NEXT_PUBLIC_NOTIFICATIONS_TTL_MS,
      WEB_CACHE_TTL_BOUNDS.notificationsTtlMs
    ),
    offersTtlMs: parseBoundedMs(
      env.NEXT_PUBLIC_OFFERS_TTL_MS,
      WEB_CACHE_TTL_BOUNDS.offersTtlMs
    ),
  };
}

export const WEB_CACHE_TTLS: WebCacheTtlConfig = resolveWebCacheTtlConfig();

export function isSecureOriginOrLocal(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "https:") return true;
    if (parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

export function pruneExpiredEntries<T>(
  entries: Record<string, { value: T; expiresAt: number }>,
  nowMs: number = Date.now()
): Record<string, { value: T; expiresAt: number }> {
  let dirty = false;
  const next: Record<string, { value: T; expiresAt: number }> = {};
  for (const [id, entry] of Object.entries(entries)) {
    if (entry.expiresAt > nowMs) {
      next[id] = entry;
    } else {
      dirty = true;
    }
  }
  return dirty ? next : entries;
}
