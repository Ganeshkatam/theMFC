import { getCacheConfig, getRedisClient, isRedisReady } from "./redisClient.mjs";

const DEFAULT_CART_TTL_SECONDS = 600; // 10 minutes
const MIN_CART_TTL_SECONDS = 30;
const MAX_CART_TTL_SECONDS = 3600;

/**
 * Atomic monotonic compare-and-set script for customer cart snapshots.
 *
 * Prevents out-of-order writers (e.g., an older GET miss-fill or delayed write-through)
 * from overwriting a newer PostgreSQL cart version in Redis.
 *
 * KEYS[1] = snapshot key
 * ARGV[1] = JSON payload
 * ARGV[2] = incoming cart version (integer >= 0; 0 means empty/no-row sentinel)
 * ARGV[3] = TTL in seconds
 *
 * Returns 1 if written, 0 if skipped because a strictly newer version is already cached.
 */
const SET_IF_NOT_STALE_LUA = `
local current = redis.call('GET', KEYS[1])
local incomingVer = tonumber(ARGV[2]) or 0
if current then
  local ok, parsed = pcall(cjson.decode, current)
  if ok and type(parsed) == 'table' then
    local storedVer = tonumber(parsed['v']) or 0
    if incomingVer < storedVer then
      return 0
    end
  end
end
redis.call('SET', KEYS[1], ARGV[1], 'EX', tonumber(ARGV[3]))
return 1
`;

function clampTtl(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_CART_TTL_SECONDS;
  return Math.max(MIN_CART_TTL_SECONDS, Math.min(MAX_CART_TTL_SECONDS, Math.round(n)));
}

function toIso(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

function serializeCartSnapshot({ cart, rows = [] }) {
  if (!cart) {
    return { v: 0, cart: null, rows: [] };
  }
  const version = Number(cart.version);
  if (!Number.isInteger(version) || version < 0) return null;

  return {
    v: version,
    cart: {
      id: String(cart.id),
      customer_id: cart.customer_id ? String(cart.customer_id) : null,
      status: String(cart.status || "active"),
      version,
      created_at: toIso(cart.created_at),
      updated_at: toIso(cart.updated_at),
    },
    rows: (Array.isArray(rows) ? rows : []).map((row) => ({
      id: String(row.id),
      cart_id: String(row.cart_id ?? cart.id),
      menu_item_id: String(row.menu_item_id),
      variant_id:
        row.variant_id !== null && row.variant_id !== undefined
          ? Number(row.variant_id)
          : null,
      pack_multiplier: Number(row.pack_multiplier ?? 1),
      quantity: Number(row.quantity),
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
    })),
  };
}

function parseCartSnapshot(raw) {
  if (!raw || typeof raw !== "string") return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  if (parsed.cart === null) {
    return { version: 0, cart: null, rows: [] };
  }
  const cart = parsed.cart;
  const version = Number(cart?.version);
  if (
    !cart ||
    typeof cart !== "object" ||
    typeof cart.id !== "string" ||
    !Number.isInteger(version) ||
    version < 1 ||
    !Array.isArray(parsed.rows)
  ) {
    return null;
  }
  return {
    version,
    cart: {
      ...cart,
      version,
    },
    rows: parsed.rows,
  };
}

/**
 * Hot Redis read-through / write-through cache for canonical customer cart rows.
 *
 * Design guarantees:
 *   - PostgreSQL (`carts`, `cart_items`) remains the single authoritative source of truth.
 *   - Only compact raw cart/line identifiers + quantities are cached — NEVER menu prices,
 *     availability, or offers, so hydration always reflects live catalog state.
 *   - Writes use a monotonic Lua compare-and-set so older concurrent reads/writes never
 *     clobber a newer version in Redis.
 *   - Any Redis outage or error transparently falls back to PostgreSQL.
 */
export function createCartCache({
  getClient = getRedisClient,
  isReady = isRedisReady,
  namespace = () => getCacheConfig().namespace,
  ttlSeconds = () => process.env.CACHE_TTL_CART_SECONDS ?? DEFAULT_CART_TTL_SECONDS,
} = {}) {
  const stats = {
    hits: 0,
    misses: 0,
    sets: 0,
    staleSkips: 0,
    invalidations: 0,
    errors: 0,
  };

  function resolveNamespace() {
    const raw = typeof namespace === "function" ? namespace() : namespace;
    return String(raw || "mfc").replace(/[^a-zA-Z0-9_-]/g, "") || "mfc";
  }

  function resolveTtl() {
    const raw = typeof ttlSeconds === "function" ? ttlSeconds() : ttlSeconds;
    return clampTtl(raw);
  }

  function cartKey(customerId) {
    const safeId = String(customerId || "").trim();
    return `${resolveNamespace()}:cart:${safeId}`;
  }

  async function getSnapshot(customerId) {
    if (!customerId) return null;
    const client = getClient();
    if (!client || !isReady()) return null;
    try {
      const raw = await client.get(cartKey(customerId));
      if (!raw) {
        stats.misses += 1;
        return null;
      }
      const parsed = parseCartSnapshot(raw);
      if (!parsed) {
        stats.misses += 1;
        await client.del(cartKey(customerId)).catch(() => {});
        return null;
      }
      stats.hits += 1;
      return parsed;
    } catch {
      stats.errors += 1;
      return null;
    }
  }

  async function setSnapshot(customerId, { cart, rows = [] }) {
    if (!customerId) return { cached: false };
    const client = getClient();
    if (!client || !isReady()) return { cached: false };
    const serialized = serializeCartSnapshot({ cart, rows });
    if (!serialized) return { cached: false };

    const key = cartKey(customerId);
    const payload = JSON.stringify(serialized);
    const ttl = resolveTtl();

    try {
      if (typeof client.eval === "function") {
        const result = await client.eval(SET_IF_NOT_STALE_LUA, {
          keys: [key],
          arguments: [payload, String(serialized.v), String(ttl)],
        });
        if (Number(result) === 0) {
          stats.staleSkips += 1;
          return { cached: false, skippedStale: true };
        }
      } else {
        await client.set(key, payload, { EX: ttl });
      }
      stats.sets += 1;
      return { cached: true };
    } catch {
      stats.errors += 1;
      // Fail-safe: evict potentially stale entry if write-through failed
      await client.del(key).catch(() => {});
      return { cached: false };
    }
  }

  async function invalidate(customerId) {
    if (!customerId) return false;
    const client = getClient();
    if (!client || !isReady()) return false;
    try {
      await client.del(cartKey(customerId));
      stats.invalidations += 1;
      return true;
    } catch {
      stats.errors += 1;
      return false;
    }
  }

  return {
    cartKey,
    getSnapshot,
    setSnapshot,
    invalidate,
    getStats() {
      const total = stats.hits + stats.misses;
      return {
        ttlSeconds: resolveTtl(),
        hits: stats.hits,
        misses: stats.misses,
        sets: stats.sets,
        staleSkips: stats.staleSkips,
        invalidations: stats.invalidations,
        errors: stats.errors,
        hitRatio: total > 0 ? Number((stats.hits / total).toFixed(4)) : 0,
      };
    },
  };
}

export const customerCartCache = createCartCache();
