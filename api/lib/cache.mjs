import crypto from "node:crypto";
import { getCacheConfig, getRedisClient, isRedisReady } from "./redisClient.mjs";

const MIN_TTL_SECONDS = 5;
const MAX_TTL_SECONDS = 86_400; // 24h hard cap
const DEFAULT_OP_TIMEOUT_MS = 800;
const LOCK_TTL_MS = 3000;
const MAX_INVALIDATION_QUEUE = 100;

export const DOMAIN_TTL_SECONDS = {
  categories: Number(process.env.CACHE_TTL_CATEGORIES || 3600), // 60m
  menuList: Number(process.env.CACHE_TTL_MENU_LIST || 300), // 5m
  productDetail: Number(process.env.CACHE_TTL_PRODUCT_DETAIL || 300), // 5m
  homepage: Number(process.env.CACHE_TTL_HOMEPAGE || 1800), // 30m
  branchDirectory: Number(process.env.CACHE_TTL_BRANCH_DIRECTORY || 1800), // 30m
  branchDetail: Number(process.env.CACHE_TTL_BRANCH_DETAIL || 900), // 15m
  businessHours: Number(process.env.CACHE_TTL_BUSINESS_HOURS || 300), // 5m
  searchSuggestions: Number(process.env.CACHE_TTL_SEARCH_SUGGESTIONS || 120), // 2m
  store: Number(process.env.CACHE_TTL_STORE || 300), // 5m
};

function clampTtl(ttlSeconds) {
  const n = Number(ttlSeconds);
  if (!Number.isFinite(n)) return DOMAIN_TTL_SECONDS.menuList;
  return Math.max(MIN_TTL_SECONDS, Math.min(MAX_TTL_SECONDS, Math.round(n)));
}

function applyJitter(ttlSeconds, jitterRatio = 0.1, rand = Math.random) {
  const clamped = clampTtl(ttlSeconds);
  const spread = Math.max(0, Math.round(clamped * jitterRatio));
  if (spread === 0) return clamped;
  const offset = Math.round((rand() * 2 - 1) * spread);
  return Math.max(MIN_TTL_SECONDS, Math.min(MAX_TTL_SECONDS, clamped + offset));
}

function validateSegment(seg) {
  const s = String(seg ?? "").trim();
  if (!s || /[\r\n\0\s]/.test(s)) {
    throw new Error(`Invalid cache key segment: "${s.slice(0, 32)}"`);
  }
  return s;
}

export function buildFilterHash(filters = {}) {
  const entries = Object.entries(filters)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return "all";
  const canonical = JSON.stringify(entries);
  return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}

function withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Redis operation timeout after ${timeoutMs}ms`));
    }, timeoutMs);
    Promise.resolve(promise)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function logCache(level, event, meta = {}) {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    component: "cache",
    event,
    ...meta,
  });
  if (level === "error") console.error(payload);
  else console.log(payload);
}

export function createCacheService({
  getClient = getRedisClient,
  isReady = isRedisReady,
  getConfig = getCacheConfig,
  opTimeoutMs = DEFAULT_OP_TIMEOUT_MS,
  jitterRatio = 0.1,
  rand = Math.random,
} = {}) {
  /** @type {Map<string, Promise<unknown>>} */
  const inFlight = new Map();
  /** @type {string[]} */
  const failedInvalidations = [];

  const stats = {
    hits: 0,
    misses: 0,
    errors: 0,
    fallbacks: 0,
    coalescedMisses: 0,
    invalidations: 0,
    invalidationFailures: 0,
    dbLoads: 0,
    redisOps: 0,
    redisTotalLatencyMs: 0,
    byDomain: {},
  };

  function domainBucket(domain) {
    if (!stats.byDomain[domain]) {
      stats.byDomain[domain] = { hits: 0, misses: 0, errors: 0 };
    }
    return stats.byDomain[domain];
  }

  function buildKey(domain, identifier = "default") {
    const cfg = getConfig();
    return `${validateSegment(cfg.namespace)}:${validateSegment(cfg.version)}:${validateSegment(domain)}:${validateSegment(identifier)}`;
  }

  async function timedRedis(fn) {
    const start = Date.now();
    stats.redisOps += 1;
    try {
      return await withTimeout(fn(), opTimeoutMs);
    } finally {
      stats.redisTotalLatencyMs += Date.now() - start;
    }
  }

  function enqueueFailedInvalidation(key) {
    if (failedInvalidations.length >= MAX_INVALIDATION_QUEUE) {
      failedInvalidations.shift();
    }
    if (!failedInvalidations.includes(key)) {
      failedInvalidations.push(key);
    }
  }

  async function drainFailedInvalidations() {
    if (failedInvalidations.length === 0) return;
    const client = getClient();
    if (!client || !isReady()) return;

    const batch = failedInvalidations.splice(0, 20);
    for (const key of batch) {
      try {
        await timedRedis(() => client.del(key));
      } catch {
        enqueueFailedInvalidation(key);
      }
    }
  }

  async function get(domain, identifier = "default") {
    const cfg = getConfig();
    if (!cfg.enabled) return undefined;
    const client = getClient();
    if (!client || !isReady()) {
      stats.fallbacks += 1;
      return undefined;
    }

    const key = buildKey(domain, identifier);
    const bucket = domainBucket(domain);

    try {
      const raw = await timedRedis(() => client.get(key));
      if (raw === null || raw === undefined) {
        stats.misses += 1;
        bucket.misses += 1;
        return undefined;
      }
      const parsed = JSON.parse(raw);
      stats.hits += 1;
      bucket.hits += 1;
      return parsed;
    } catch (err) {
      stats.errors += 1;
      stats.fallbacks += 1;
      bucket.errors += 1;
      logCache("error", "cache_read_failed", {
        domain,
        message: err instanceof Error ? err.message : "Read error",
      });
      return undefined;
    }
  }

  async function set(domain, identifier, value, ttlSeconds) {
    const cfg = getConfig();
    if (!cfg.enabled) return false;
    const client = getClient();
    if (!client || !isReady()) return false;

    const key = buildKey(domain, identifier);
    const effectiveTtl = applyJitter(
      ttlSeconds ?? DOMAIN_TTL_SECONDS[domain] ?? 300,
      jitterRatio,
      rand
    );

    try {
      const serialized = JSON.stringify(value);
      await timedRedis(() => client.set(key, serialized, { EX: effectiveTtl }));
      return true;
    } catch (err) {
      stats.errors += 1;
      domainBucket(domain).errors += 1;
      logCache("error", "cache_write_failed", {
        domain,
        message: err instanceof Error ? err.message : "Write error",
      });
      return false;
    }
  }

  async function del(domain, identifier = "default") {
    const key = buildKey(domain, identifier);
    const cfg = getConfig();
    if (!cfg.enabled) return true;

    const client = getClient();
    if (!client || !isReady()) {
      stats.invalidationFailures += 1;
      enqueueFailedInvalidation(key);
      logCache("error", "cache_invalidation_queued_unavailable", { domain });
      return false;
    }

    try {
      await timedRedis(() => client.del(key));
      stats.invalidations += 1;
      return true;
    } catch (err) {
      stats.errors += 1;
      stats.invalidationFailures += 1;
      enqueueFailedInvalidation(key);
      logCache("error", "cache_invalidation_failed", {
        domain,
        message: err instanceof Error ? err.message : "Delete error",
      });
      return false;
    }
  }

  async function tryAcquireLock(lockKey) {
    const client = getClient();
    if (!client || !isReady()) return true; // Fail open when Redis unavailable
    try {
      const res = await timedRedis(() =>
        client.set(lockKey, "1", { NX: true, PX: LOCK_TTL_MS })
      );
      return res === "OK";
    } catch {
      return true;
    }
  }

  async function releaseLock(lockKey) {
    const client = getClient();
    if (!client || !isReady()) return;
    try {
      await timedRedis(() => client.del(lockKey));
    } catch {
      // Lock auto-expires via PX
    }
  }

  async function getOrSet(domain, identifier, loader, { ttlSeconds, hotKey = false } = {}) {
    const cfg = getConfig();
    if (!cfg.enabled) {
      stats.dbLoads += 1;
      return loader();
    }

    const key = buildKey(domain, identifier);

    // 1. Check shared Redis cache
    const cached = await get(domain, identifier);
    if (cached !== undefined) {
      return cached;
    }

    // 2. Single-flight in-process deduplication
    const pending = inFlight.get(key);
    if (pending) {
      stats.coalescedMisses += 1;
      return pending;
    }

    const work = (async () => {
      const lockKey = `lock:${key}`;
      let lockHeld = false;
      if (hotKey) {
        lockHeld = await tryAcquireLock(lockKey);
      }

      try {
        stats.dbLoads += 1;
        const value = await loader();
        // Store result (including empty arrays or null explicitly)
        await set(domain, identifier, value, ttlSeconds);
        void drainFailedInvalidations();
        return value;
      } finally {
        if (hotKey && lockHeld) {
          void releaseLock(lockKey);
        }
      }
    })().finally(() => {
      inFlight.delete(key);
    });

    inFlight.set(key, work);
    return work;
  }

  // Domain-specific invalidation (never FLUSHDB)
  async function invalidateKeys(targets) {
    const results = await Promise.all(
      targets.map(({ domain, identifier }) => del(domain, identifier))
    );
    return results.every(Boolean);
  }

  async function invalidateProduct(productId, categoryId) {
    const targets = [
      { domain: "store", identifier: "default" },
      { domain: "menuList", identifier: "all" },
      { domain: "homepage", identifier: "default" },
    ];
    if (productId) {
      targets.push({ domain: "productDetail", identifier: productId });
    }
    if (categoryId) {
      targets.push({
        domain: "menuList",
        identifier: buildFilterHash({ category: categoryId }),
      });
    }
    return invalidateKeys(targets);
  }

  async function invalidateCategory(categoryId) {
    const targets = [
      { domain: "categories", identifier: "all" },
      { domain: "store", identifier: "default" },
      { domain: "menuList", identifier: "all" },
      { domain: "homepage", identifier: "default" },
    ];
    if (categoryId) {
      targets.push({
        domain: "menuList",
        identifier: buildFilterHash({ category: categoryId }),
      });
    }
    return invalidateKeys(targets);
  }

  async function invalidateBranch(branchId) {
    const targets = [
      { domain: "branchDirectory", identifier: "all" },
      { domain: "store", identifier: "default" },
      { domain: "homepage", identifier: "default" },
    ];
    if (branchId) {
      targets.push({ domain: "branchDetail", identifier: branchId });
      targets.push({ domain: "businessHours", identifier: branchId });
    }
    return invalidateKeys(targets);
  }

  async function invalidateHomepage() {
    return invalidateKeys([
      { domain: "homepage", identifier: "default" },
      { domain: "store", identifier: "default" },
    ]);
  }

  function getStats() {
    const cfg = getConfig();
    const total = stats.hits + stats.misses;
    return {
      enabled: cfg.enabled,
      mode: !cfg.enabled
        ? "disabled"
        : isReady()
          ? "node-redis"
          : "db-fallback",
      namespace: cfg.namespace,
      version: cfg.version,
      redisReady: isReady(),
      hits: stats.hits,
      misses: stats.misses,
      errors: stats.errors,
      fallbacks: stats.fallbacks,
      coalescedMisses: stats.coalescedMisses,
      invalidations: stats.invalidations,
      invalidationFailures: stats.invalidationFailures,
      pendingInvalidations: failedInvalidations.length,
      dbLoads: stats.dbLoads,
      avgRedisLatencyMs:
        stats.redisOps > 0
          ? Number((stats.redisTotalLatencyMs / stats.redisOps).toFixed(2))
          : 0,
      hitRatio: total > 0 ? Number((stats.hits / total).toFixed(4)) : 0,
      byDomain: stats.byDomain,
    };
  }

  return {
    buildKey,
    get,
    set,
    del,
    getOrSet,
    invalidateProduct,
    invalidateCategory,
    invalidateBranch,
    invalidateHomepage,
    drainFailedInvalidations,
    getStats,
  };
}

export const publicCache = createCacheService();
