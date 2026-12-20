/**
 * MFC Cache-Aside Layer
 * - Supports Upstash Redis REST (when UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN are set)
 * - Falls back gracefully to a bounded L1 in-memory Map on cold/local environments or Redis outage
 * - Namespaced, versioned keys (mfc:v1:*)
 * - Single-flight stampede protection for concurrent cache misses
 * - Bounded HTTP timeout so cache outages never stall API requests
 *
 * SECURITY RULE: Only store explicitly public, authorization-independent data.
 * Never store authenticated responses, orders, staff records, audit logs, or payment states.
 */

const NAMESPACE = "mfc:v1";
const DEFAULT_TTL_SECONDS = 30;
const REDIS_TIMEOUT_MS = 1500;
const MAX_L1_ENTRIES = 100;

export function createCacheClient({
  redisUrl = process.env.UPSTASH_REDIS_REST_URL || "",
  redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || "",
  timeoutMs = REDIS_TIMEOUT_MS,
  maxL1Entries = MAX_L1_ENTRIES,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
} = {}) {
  const cleanUrl = redisUrl.trim().replace(/\/+$/, "");
  const cleanToken = redisToken.trim();
  const hasRedis = Boolean(cleanUrl && cleanToken && typeof fetchImpl === "function");

  /** @type {Map<string, { value: unknown, expiresAt: number }>} */
  const l1 = new Map();
  /** @type {Map<string, Promise<unknown>>} */
  const inFlight = new Map();

  const stats = {
    l1Hits: 0,
    l1Misses: 0,
    redisHits: 0,
    redisMisses: 0,
    redisErrors: 0,
    coalescedMisses: 0,
    invalidations: 0,
    dbLoads: 0,
  };

  function keyOf(key) {
    return key.startsWith(`${NAMESPACE}:`) ? key : `${NAMESPACE}:${key}`;
  }

  function l1Get(namespacedKey) {
    const entry = l1.get(namespacedKey);
    if (!entry) return undefined;
    if (now() >= entry.expiresAt) {
      l1.delete(namespacedKey);
      return undefined;
    }
    // Refresh insertion order for basic LRU eviction
    l1.delete(namespacedKey);
    l1.set(namespacedKey, entry);
    return entry.value;
  }

  function l1Set(namespacedKey, value, ttlSeconds) {
    if (ttlSeconds <= 0) return;
    if (l1.size >= maxL1Entries && !l1.has(namespacedKey)) {
      const oldestKey = l1.keys().next().value;
      if (oldestKey !== undefined) l1.delete(oldestKey);
    }
    l1.set(namespacedKey, {
      value,
      expiresAt: now() + ttlSeconds * 1000,
    });
  }

  async function redisCommand(commandArgs) {
    if (!hasRedis) return null;
    try {
      const res = await fetchImpl(cleanUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cleanToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(commandArgs),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        stats.redisErrors += 1;
        return null;
      }
      const data = await res.json();
      if (data && data.error) {
        stats.redisErrors += 1;
        return null;
      }
      return data ? data.result : null;
    } catch {
      stats.redisErrors += 1;
      return null;
    }
  }

  async function getOrSet(key, loader, { ttlSeconds = DEFAULT_TTL_SECONDS } = {}) {
    const nsKey = keyOf(key);

    // 1. L1 RAM hit
    const localHit = l1Get(nsKey);
    if (localHit !== undefined) {
      stats.l1Hits += 1;
      return localHit;
    }
    stats.l1Misses += 1;

    // 2. Single-flight stampede protection
    const pending = inFlight.get(nsKey);
    if (pending) {
      stats.coalescedMisses += 1;
      return pending;
    }

    const work = (async () => {
      // 3. Upstash Redis L2 hit (when configured)
      if (hasRedis) {
        const raw = await redisCommand(["GET", nsKey]);
        if (typeof raw === "string") {
          try {
            const parsed = JSON.parse(raw);
            stats.redisHits += 1;
            l1Set(nsKey, parsed, Math.min(ttlSeconds, 15));
            return parsed;
          } catch {
            stats.redisErrors += 1;
          }
        } else {
          stats.redisMisses += 1;
        }
      }

      // 4. Authoritative loader (PostgreSQL)
      stats.dbLoads += 1;
      const value = await loader();
      l1Set(nsKey, value, ttlSeconds);

      if (hasRedis) {
        // Fire-and-forget bounded write to L2
        void redisCommand(["SET", nsKey, JSON.stringify(value), "EX", ttlSeconds]);
      }

      return value;
    })().finally(() => {
      inFlight.delete(nsKey);
    });

    inFlight.set(nsKey, work);
    return work;
  }

  async function invalidate(...keys) {
    stats.invalidations += 1;
    const nsKeys = keys.map(keyOf);
    for (const nsKey of nsKeys) {
      l1.delete(nsKey);
    }
    if (hasRedis && nsKeys.length > 0) {
      await redisCommand(["DEL", ...nsKeys]);
    }
  }

  function getStats() {
    const totalHits = stats.l1Hits + stats.redisHits;
    const totalLookups = totalHits + stats.dbLoads;
    return {
      mode: hasRedis ? "upstash-redis+l1" : "l1-memory",
      namespace: NAMESPACE,
      l1Entries: l1.size,
      ...stats,
      hitRatio: totalLookups > 0 ? Number((totalHits / totalLookups).toFixed(4)) : 0,
    };
  }

  return { getOrSet, invalidate, getStats, hasRedis };
}

export const publicCache = createCacheClient();
