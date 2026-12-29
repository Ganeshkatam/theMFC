import crypto from "node:crypto";
import { getRedisClient, isRedisReady } from "./redisClient.mjs";

const MAX_LOCAL_BUCKETS = 5_000;

/**
 * Atomic single-RTT Redis rate-limit Lua script:
 *   1. INCR key
 *   2. If newly created (count == 1) OR missing expiry (PTTL == -1), set PEXPIRE windowMs
 *      so a crash can never leave a permanent lockout key behind.
 *   3. Return { count, pttl } in a single round trip.
 */
const ATOMIC_CONSUME_LUA = `
local current = redis.call("INCR", KEYS[1])
local ttl = redis.call("PTTL", KEYS[1])
if current == 1 or ttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { current, ttl }
`;

function hashRateLimitKey(rawKey) {
  const safe = String(rawKey || "unknown").trim().slice(0, 128);
  return crypto.createHash("sha256").update(safe).digest("hex").slice(0, 24);
}

/**
 * Concurrency-safe distributed rate limiter.
 * - Uses atomic single-RTT Lua script (INCR + self-healing PEXPIRE + PTTL) when node-redis is ready.
 * - Hashes keys with SHA-256 so raw IP addresses / emails are never stored in Redis.
 * - Falls back cleanly to INCR/PEXPIRE/PTTL (for basic mocks) and bounded in-memory Map on outage.
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  maxAttempts = 10,
  namespace = "mfc:rl",
  maxLocalBuckets = MAX_LOCAL_BUCKETS,
  getClient = getRedisClient,
  isReady = isRedisReady,
  now = () => Date.now(),
} = {}) {
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const localBuckets = new Map();

  function pruneExpiredLocal(currentTime) {
    if (localBuckets.size < maxLocalBuckets) return;
    for (const [k, v] of localBuckets) {
      if (v.resetAt <= currentTime) localBuckets.delete(k);
    }
  }

  function soonestRetryAfterSec(currentTime) {
    let soonest = currentTime + windowMs;
    for (const v of localBuckets.values()) {
      if (v.resetAt > currentTime && v.resetAt < soonest) {
        soonest = v.resetAt;
      }
    }
    return Math.max(1, Math.ceil((soonest - currentTime) / 1000));
  }

  function checkLocal(key) {
    const currentTime = now();
    const existing = localBuckets.get(key);
    if (!existing || existing.resetAt <= currentTime) {
      pruneExpiredLocal(currentTime);
      // Fail closed when all local buckets are active so attackers cannot evict active lockouts.
      if (!existing && localBuckets.size >= maxLocalBuckets) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSec: soonestRetryAfterSec(currentTime),
          backend: "memory",
          saturated: true,
        };
      }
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
    const hashedKey = hashRateLimitKey(rawKey);
    const redisKey = `${namespace}:${hashedKey}`;
    const client = getClient();

    if (client && isReady()) {
      try {
        let count;
        let ttlMs;
        if (typeof client.eval === "function") {
          const res = await client.eval(ATOMIC_CONSUME_LUA, {
            keys: [redisKey],
            arguments: [String(windowMs)],
          });
          count = Number(res?.[0] ?? 1);
          ttlMs = Number(res?.[1] ?? windowMs);
        } else {
          count = await client.incr(redisKey);
          ttlMs = count === 1 ? windowMs : await client.pTTL(redisKey);
          if (count === 1 || ttlMs < 0) {
            await client.pExpire(redisKey, windowMs);
            ttlMs = windowMs;
          }
        }
        const allowed = count <= maxAttempts;
        const retryAfterSec = allowed
          ? 0
          : ttlMs > 0
            ? Math.max(1, Math.ceil(ttlMs / 1000))
            : Math.ceil(windowMs / 1000);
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

    return checkLocal(hashedKey);
  }

  async function reset(rawKey) {
    const hashedKey = hashRateLimitKey(rawKey);
    localBuckets.delete(hashedKey);
    const client = getClient();
    if (client && isReady()) {
      try {
        await client.del(`${namespace}:${hashedKey}`);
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

export const riderLocationLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxAttempts: 30,
  namespace: "mfc:rl:rider-location",
});

export const mapsSearchLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxAttempts: 60,
  namespace: "mfc:rl:maps-search",
});

export const mapsGeocodeLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxAttempts: 60,
  namespace: "mfc:rl:maps-geocode",
});
