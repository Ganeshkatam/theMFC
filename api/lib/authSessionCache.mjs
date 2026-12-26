import { getCacheConfig, getRedisClient, isRedisReady } from "./redisClient.mjs";

const DEFAULT_SESSION_TTL_SECONDS = 60;
const INDEX_TTL_BUFFER_SECONDS = 30;

/**
 * Short-TTL Redis read-through cache for active sessions (customer, staff, rider).
 *
 * Security & correctness guarantees:
 *   - PostgreSQL remains the single authoritative source of truth.
 *   - Only non-secret session projections + token hashes are stored (never raw tokens or password hashes).
 *   - Keys are capped to `min(defaultTtl, remainingExpiry)` so expired sessions are never served.
 *   - Secondary Redis Sets (`<ns>:auth:<kind>-idx:<ownerId>`) enable instant O(1)-scan-free
 *     invalidation of ALL sessions for a user on logout, password change/reset, status change,
 *     role change, or profile update — zero `KEYS` commands.
 *   - Any Redis error or outage transparently falls back to PostgreSQL.
 */
export function createAuthSessionCache({
  getClient = getRedisClient,
  isReady = isRedisReady,
  namespace = getCacheConfig().namespace,
  ttlSeconds = DEFAULT_SESSION_TTL_SECONDS,
  now = () => Date.now(),
} = {}) {
  const safeNs = String(namespace || "mfc").replace(/[^a-zA-Z0-9_-]/g, "") || "mfc";
  const prefix = `${safeNs}:auth`;

  const stats = {
    hits: 0,
    misses: 0,
    sets: 0,
    invalidations: 0,
    errors: 0,
  };

  function sessionKey(kind, tokenHash) {
    return `${prefix}:${kind}:${tokenHash}`;
  }

  function indexKey(kind, ownerId) {
    return `${prefix}:${kind}-idx:${ownerId}`;
  }

  function computeTtlSeconds(expiresAt) {
    const base = Math.max(1, Number(ttlSeconds) || DEFAULT_SESSION_TTL_SECONDS);
    if (!expiresAt) return base;
    const expMs = new Date(expiresAt).getTime();
    if (!Number.isFinite(expMs)) return base;
    const remainingSec = Math.floor((expMs - now()) / 1000);
    if (remainingSec <= 0) return 0;
    return Math.min(base, remainingSec);
  }

  async function getSession(kind, tokenHash) {
    if (!tokenHash) return null;
    const client = getClient();
    if (!client || !isReady()) return null;
    try {
      const raw = await client.get(sessionKey(kind, tokenHash));
      if (!raw) {
        stats.misses += 1;
        return null;
      }
      const parsed = JSON.parse(raw);
      if (parsed?.expiresAt) {
        const expMs = new Date(parsed.expiresAt).getTime();
        if (!Number.isFinite(expMs) || expMs <= now()) {
          await client.del(sessionKey(kind, tokenHash)).catch(() => {});
          stats.misses += 1;
          return null;
        }
      }
      stats.hits += 1;
      return parsed;
    } catch {
      stats.errors += 1;
      return null;
    }
  }

  async function setSession(kind, tokenHash, ownerId, sessionData, expiresAt) {
    if (!tokenHash || !sessionData) return;
    const client = getClient();
    if (!client || !isReady()) return;
    const ttl = computeTtlSeconds(expiresAt);
    if (ttl <= 0) return;

    try {
      const payload = JSON.stringify({
        ...sessionData,
        ...(expiresAt ? { expiresAt } : {}),
      });
      const sk = sessionKey(kind, tokenHash);
      await client.set(sk, payload, { EX: ttl });
      if (ownerId) {
        const ik = indexKey(kind, ownerId);
        await client.sAdd(ik, tokenHash);
        await client.expire(ik, ttl + INDEX_TTL_BUFFER_SECONDS);
      }
      stats.sets += 1;
    } catch {
      stats.errors += 1;
    }
  }

  async function invalidateSession(kind, tokenHash) {
    if (!tokenHash) return;
    const client = getClient();
    if (!client || !isReady()) return;
    try {
      await client.del(sessionKey(kind, tokenHash));
      stats.invalidations += 1;
    } catch {
      stats.errors += 1;
    }
  }

  async function invalidateAllForOwner(kind, ownerId) {
    if (!ownerId) return;
    const client = getClient();
    if (!client || !isReady()) return;
    const ik = indexKey(kind, ownerId);
    try {
      const members = await client.sMembers(ik);
      const keysToDelete = [ik];
      if (Array.isArray(members)) {
        for (const tokenHash of members) {
          if (tokenHash) keysToDelete.push(sessionKey(kind, tokenHash));
        }
      }
      await client.del(keysToDelete);
      stats.invalidations += 1;
    } catch {
      stats.errors += 1;
    }
  }

  return {
    getCustomerSession: (tokenHash) => getSession("cs", tokenHash),
    setCustomerSession: (tokenHash, customerId, data, expiresAt) =>
      setSession("cs", tokenHash, customerId, data, expiresAt),
    invalidateCustomerSession: (tokenHash) => invalidateSession("cs", tokenHash),
    invalidateAllCustomerSessions: (customerId) => invalidateAllForOwner("cs", customerId),

    getStaffSession: (tokenHash) => getSession("ss", tokenHash),
    setStaffSession: (tokenHash, userId, data, expiresAt) =>
      setSession("ss", tokenHash, userId, data, expiresAt),
    invalidateStaffSession: (tokenHash) => invalidateSession("ss", tokenHash),
    invalidateAllStaffSessions: (userId) => invalidateAllForOwner("ss", userId),

    getRiderSession: (tokenHash) => getSession("rs", tokenHash),
    setRiderSession: (tokenHash, riderId, data, expiresAt) =>
      setSession("rs", tokenHash, riderId, data, expiresAt),
    invalidateRiderSession: (tokenHash) => invalidateSession("rs", tokenHash),
    invalidateAllRiderSessions: (riderId) => invalidateAllForOwner("rs", riderId),

    getStats() {
      const total = stats.hits + stats.misses;
      return {
        ttlSeconds: DEFAULT_SESSION_TTL_SECONDS,
        hits: stats.hits,
        misses: stats.misses,
        sets: stats.sets,
        invalidations: stats.invalidations,
        errors: stats.errors,
        hitRatio: total > 0 ? Number((stats.hits / total).toFixed(4)) : 0,
      };
    },
  };
}

export const authSessionCache = createAuthSessionCache();
