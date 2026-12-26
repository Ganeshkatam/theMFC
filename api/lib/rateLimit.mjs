import { getRedisClient, isRedisReady } from "./redisClient.mjs";

const MAX_LOCAL_BUCKETS = 5_000;

/**
 * Concurrency-safe distributed rate limiter.
 * - Uses atomic Redis INCR + PEXPIRE when node-redis is ready.
 * - Falls back to a bounded in-memory Map when Redis is unavailable.
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  maxAttempts = 10,
  namespace = "mfc:rl",
  getClient = getRedisClient,
  isReady = isRedisReady,
  now = () => Date.now(),
} = {}) {
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const localBuckets = new Map();

  function pruneLocal(currentTime) {
    if (localBuckets.size < MAX_LOCAL_BUCKETS) return;
    for (const [k, v] of localBuckets) {
      if (v.resetAt <= currentTime) localBuckets.delete(k);
    }
    if (localBuckets.size >= MAX_LOCAL_BUCKETS) {
      const oldest = localBuckets.keys().next().value;
      if (oldest !== undefined) localBuckets.delete(oldest);
    }
  }

  function checkLocal(key) {
    const currentTime = now();
    const existing = localBuckets.get(key);
    if (!existing || existing.resetAt <= currentTime) {
      pruneLocal(currentTime);
      localBuckets.set(key, { count: 1, resetAt: currentTime + windowMs });
      return { allowed: true, remaining: maxAttempts - 1, retryAfterSec: 0, backend: "memory" };
    }
    existing.count += 1;
    const allowed = existing.count <= maxAttempts;
    const retryAfterSec = allowed
      ? 0
      : Math.max(1, Math.ceil((existing.resetAt - currentTime) / 1000));
    return {
      allowed,
      remaining: Math.max(0, maxAttempts - existing.count),
      retryAfterSec,
      backend: "memory",
    };
  }

  async function consume(rawKey) {
    const safeKey = String(rawKey || "unknown").trim().slice(0, 128);
    const redisKey = `${namespace}:${safeKey}`;
    const client = getClient();

    if (client && isReady()) {
      try {
        const count = await client.incr(redisKey);
        if (count === 1) {
          await client.pExpire(redisKey, windowMs);
        }
        const allowed = count <= maxAttempts;
        let retryAfterSec = 0;
        if (!allowed) {
          const ttlMs = await client.pTTL(redisKey);
          retryAfterSec = ttlMs > 0 ? Math.max(1, Math.ceil(ttlMs / 1000)) : Math.ceil(windowMs / 1000);
        }
        return {
          allowed,
          remaining: Math.max(0, maxAttempts - count),
          retryAfterSec,
          backend: "redis",
        };
      } catch {
        // Fall through to bounded local limiter on transient Redis failure
      }
    }

    return checkLocal(safeKey);
  }

  async function reset(rawKey) {
    const safeKey = String(rawKey || "unknown").trim().slice(0, 128);
    localBuckets.delete(safeKey);
    const client = getClient();
    if (client && isReady()) {
      try {
        await client.del(`${namespace}:${safeKey}`);
      } catch {
        // Non-fatal
      }
    }
  }

  return { consume, reset };
}

export const staffLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 10,
  namespace: "mfc:rl:staff-login",
});

export const customerLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 10,
  namespace: "mfc:rl:cust-login",
});

export const customerRegisterLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxAttempts: 10,
  namespace: "mfc:rl:cust-register",
});

export const customerResetLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxAttempts: 5,
  namespace: "mfc:rl:cust-reset",
});

export const customerVerifyResendLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxAttempts: 5,
  namespace: "mfc:rl:cust-verify-resend",
});

export const riderLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 10,
  namespace: "mfc:rl:rider-login",
});

export const reviewSubmitLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxAttempts: 10,
  namespace: "mfc:rl:review-submit",
});
