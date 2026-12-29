/**
 * Tiered client-side TTL cache with expiry-only reloads and in-flight deduplication.
 *
 * Design principles:
 *  - Check expiry FIRST: fresh entries return immediately with zero network calls.
 *  - Never poll or auto-refresh unexpired entries in the background.
 *  - Reload ONLY when an entry is missing, expired, or explicitly refreshed (`force: true`).
 *  - Safe in SSR, Node tests, and private browsing (storage errors are ignored gracefully).
 */

export interface TtlCacheEntry<T> {
  value: T;
  fetchedAt: number;
  expiresAt: number;
}

const STORAGE_PREFIX = "mfc_web_ttl:";
const memoryCache = new Map<string, TtlCacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function getSessionStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function isCacheEntryFresh(
  entry: { expiresAt?: unknown } | null | undefined,
  nowMs: number = Date.now()
): boolean {
  return (
    Boolean(entry) &&
    typeof entry!.expiresAt === "number" &&
    Number.isFinite(entry!.expiresAt) &&
    entry!.expiresAt > nowMs
  );
}

export function getTtlCacheEntry<T>(
  key: string,
  nowMs: number = Date.now()
): TtlCacheEntry<T> | null {
  const inMemory = memoryCache.get(key) as TtlCacheEntry<T> | undefined;
  if (inMemory) {
    if (isCacheEntryFresh(inMemory, nowMs)) {
      return inMemory;
    }
    memoryCache.delete(key);
  }

  const storage = getSessionStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TtlCacheEntry<T>;
    if (!isCacheEntryFresh(parsed, nowMs) || !("value" in parsed)) {
      storage.removeItem(`${STORAGE_PREFIX}${key}`);
      return null;
    }
    memoryCache.set(key, parsed as TtlCacheEntry<unknown>);
    return parsed;
  } catch {
    try {
      storage.removeItem(`${STORAGE_PREFIX}${key}`);
    } catch {
      // Ignore storage restrictions
    }
    return null;
  }
}

export function setTtlCacheEntry<T>(
  key: string,
  value: T,
  ttlMs: number,
  nowMs: number = Date.now()
): TtlCacheEntry<T> {
  const safeTtl = Math.max(0, Number.isFinite(ttlMs) ? Math.round(ttlMs) : 0);
  const entry: TtlCacheEntry<T> = {
    value,
    fetchedAt: nowMs,
    expiresAt: nowMs + safeTtl,
  };
  memoryCache.set(key, entry as TtlCacheEntry<unknown>);

  const storage = getSessionStorage();
  if (storage) {
    try {
      storage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(entry));
    } catch {
      // Ignore quota / privacy mode errors; in-memory entry remains valid
    }
  }
  return entry;
}

export function removeTtlCacheEntry(key: string): void {
  memoryCache.delete(key);
  inFlightRequests.delete(key);
  const storage = getSessionStorage();
  if (storage) {
    try {
      storage.removeItem(`${STORAGE_PREFIX}${key}`);
    } catch {
      // Ignore storage restrictions
    }
  }
}

export function clearTtlCachePrefix(prefix: string): void {
  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(prefix)) memoryCache.delete(key);
  }
  for (const key of Array.from(inFlightRequests.keys())) {
    if (key.startsWith(prefix)) inFlightRequests.delete(key);
  }
  const storage = getSessionStorage();
  if (storage) {
    try {
      const fullPrefix = `${STORAGE_PREFIX}${prefix}`;
      const toRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k && k.startsWith(fullPrefix)) toRemove.push(k);
      }
      for (const k of toRemove) storage.removeItem(k);
    } catch {
      // Ignore storage restrictions
    }
  }
}

export function resetTtlMemoryCacheForTests(): void {
  memoryCache.clear();
  inFlightRequests.clear();
}

export interface LoadWithTtlCacheOptions<T> {
  key: string;
  ttlMs: number;
  fetcher: () => Promise<T>;
  /** Set true ONLY for explicit user-initiated refresh or post-mutation reload. */
  force?: boolean;
  nowMs?: number;
}

export async function loadWithTtlCache<T>({
  key,
  ttlMs,
  fetcher,
  force = false,
  nowMs,
}: LoadWithTtlCacheOptions<T>): Promise<{ value: T; fromCache: boolean; fetchedAt: number; expiresAt: number }> {
  const effectiveNow = nowMs ?? Date.now();
  if (!force) {
    const cached = getTtlCacheEntry<T>(key, effectiveNow);
    if (cached) {
      return {
        value: cached.value,
        fromCache: true,
        fetchedAt: cached.fetchedAt,
        expiresAt: cached.expiresAt,
      };
    }

    const existing = inFlightRequests.get(key) as
      | Promise<{ value: T; fromCache: boolean; fetchedAt: number; expiresAt: number }>
      | undefined;
    if (existing) {
      return existing;
    }
  }

  const task = (async () => {
    const value = await fetcher();
    const saved = setTtlCacheEntry(key, value, ttlMs, nowMs ?? Date.now());
    return {
      value: saved.value,
      fromCache: false,
      fetchedAt: saved.fetchedAt,
      expiresAt: saved.expiresAt,
    };
  })();

  if (!force) {
    inFlightRequests.set(key, task as Promise<unknown>);
    task
      .finally(() => {
        if (inFlightRequests.get(key) === task) {
          inFlightRequests.delete(key);
        }
      })
      .catch(() => {
        // Rejection is propagated to callers via returned `task`
      });
  }
  return task;
}
