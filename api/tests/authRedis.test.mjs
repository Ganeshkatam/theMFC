import assert from "node:assert/strict";
import test from "node:test";
import { createAuthSessionCache } from "../lib/authSessionCache.mjs";
import { createRateLimiter } from "../lib/rateLimit.mjs";

function createFakeRedis() {
  const store = new Map();
  const sets = new Map();
  const ttls = new Map();
  let evalCalls = 0;

  return {
    store,
    sets,
    ttls,
    getEvalCalls: () => evalCalls,
    isReady: true,
    async get(key) {
      return store.get(key) ?? null;
    },
    async set(key, value, opts) {
      store.set(key, value);
      if (opts?.EX) ttls.set(key, opts.EX);
      return "OK";
    },
    async del(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      let removed = 0;
      for (const k of list) {
        if (store.delete(k)) removed += 1;
        if (sets.delete(k)) removed += 1;
        ttls.delete(k);
      }
      return removed;
    },
    async sAdd(key, member) {
      if (!sets.has(key)) sets.set(key, new Set());
      sets.get(key).add(member);
      return 1;
    },
    async sMembers(key) {
      return [...(sets.get(key) || [])];
    },
    async expire(key, sec) {
      ttls.set(key, sec);
      return 1;
    },
    async eval(_script, { keys, arguments: args }) {
      evalCalls += 1;
      const k = keys[0];
      const windowMs = Number(args[0]);
      const current = (Number(store.get(k)) || 0) + 1;
      store.set(k, String(current));
      if (current === 1 || !ttls.has(k) || ttls.get(k) < 0) {
        ttls.set(k, windowMs);
      }
      return [current, ttls.get(k)];
    },
  };
}

test("authSessionCache caches, hits, respects expiry cap, and invalidates all owner sessions without KEYS", async () => {
  const fake = createFakeRedis();
  let nowMs = 1_700_000_000_000;
  const cache = createAuthSessionCache({
    getClient: () => fake,
    isReady: () => true,
    namespace: "mfc-test",
    ttlSeconds: 60,
    now: () => nowMs,
  });

  const soonExpiry = new Date(nowMs + 25_000).toISOString();
  const laterExpiry = new Date(nowMs + 300_000).toISOString();

  // Miss before write
  assert.equal(await cache.getCustomerSession("tok_h1"), null);

  // Store two sessions for same customer
  await cache.setCustomerSession("tok_h1", "cust_1", { sessionId: "s1", customer: { id: "cust_1" } }, soonExpiry);
  await cache.setCustomerSession("tok_h2", "cust_1", { sessionId: "s2", customer: { id: "cust_1" } }, laterExpiry);

  // TTL is capped to remaining session expiry (25s <= 60s)
  assert.equal(fake.ttls.get("mfc-test:auth:cs:tok_h1"), 25);
  assert.equal(fake.ttls.get("mfc-test:auth:cs:tok_h2"), 60);

  // Hit returns cached session
  const hit1 = await cache.getCustomerSession("tok_h1");
  assert.equal(hit1.sessionId, "s1");

  // Expired session is evicted even if Redis TTL hadn't fired yet
  nowMs += 30_000;
  assert.equal(await cache.getCustomerSession("tok_h1"), null);
  assert.equal(fake.store.has("mfc-test:auth:cs:tok_h1"), false);

  // invalidateAllCustomerSessions wipes remaining session AND index set in one call
  await cache.invalidateAllCustomerSessions("cust_1");
  assert.equal(fake.store.has("mfc-test:auth:cs:tok_h2"), false);
  assert.equal(fake.sets.has("mfc-test:auth:cs-idx:cust_1"), false);

  // Staff & rider domains stay isolated
  await cache.setStaffSession("st_1", "u_1", { id: "u_1", role: "owner" }, laterExpiry);
  await cache.setRiderSession("rd_1", "r_1", { sessionId: "rs1", rider: { id: "r_1" } }, laterExpiry);
  await cache.invalidateStaffSession("st_1");
  assert.equal(await cache.getStaffSession("st_1"), null);
  assert.equal((await cache.getRiderSession("rd_1")).sessionId, "rs1");

  const stats = cache.getStats();
  assert.ok(stats.hits >= 2);
  assert.ok(stats.misses >= 2);
  assert.ok(stats.invalidations >= 2);
});

test("authSessionCache falls back gracefully when Redis throws", async () => {
  const broken = {
    async get() { throw new Error("ECONNRESET"); },
    async set() { throw new Error("ECONNRESET"); },
    async del() { throw new Error("ECONNRESET"); },
    async sMembers() { throw new Error("ECONNRESET"); },
  };
  const cache = createAuthSessionCache({ getClient: () => broken, isReady: () => true });
  assert.equal(await cache.getCustomerSession("tok_x"), null);
  await cache.setCustomerSession("tok_x", "c_1", { ok: true }, new Date(Date.now() + 60_000).toISOString());
  await cache.invalidateAllCustomerSessions("c_1");
  assert.equal(cache.getStats().errors, 3);
});

test("rateLimit uses single-RTT atomic Lua script and hashes raw IP keys in Redis", async () => {
  const fake = createFakeRedis();
  const limiter = createRateLimiter({
    windowMs: 60_000,
    maxAttempts: 3,
    namespace: "mfc:rl:test",
    getClient: () => fake,
    isReady: () => true,
  });

  const r1 = await limiter.consume("203.0.113.42");
  const r2 = await limiter.consume("203.0.113.42");
  const r3 = await limiter.consume("203.0.113.42");
  const r4 = await limiter.consume("203.0.113.42");

  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, true);
  assert.equal(r4.allowed, false);
  assert.equal(r4.retryAfterSec, 60);
  assert.equal(fake.getEvalCalls(), 4, "Each consume must run in a single Lua EVAL round-trip");

  const storedKeys = [...fake.store.keys()];
  assert.equal(storedKeys.length, 1);
  assert.ok(!storedKeys[0].includes("203.0.113.42"), "Raw IP must never be stored in Redis key");

  await limiter.reset("203.0.113.42");
  assert.equal(fake.store.size, 0);
});

test("rateLimit local fallback fails closed at capacity without evicting active lockouts", async () => {
  let currentTime = 1_000_000;
  const limiter = createRateLimiter({
    windowMs: 60_000,
    maxAttempts: 2,
    maxLocalBuckets: 3,
    namespace: "mfc:rl:cap",
    getClient: () => null,
    isReady: () => false,
    now: () => currentTime,
  });

  // Lock out ip-a (2 allowed, 3rd blocked)
  assert.equal((await limiter.consume("ip-a")).allowed, true);
  assert.equal((await limiter.consume("ip-a")).allowed, true);
  assert.equal((await limiter.consume("ip-a")).allowed, false);

  // Fill remaining 2 active buckets
  assert.equal((await limiter.consume("ip-b")).allowed, true);
  assert.equal((await limiter.consume("ip-c")).allowed, true);

  // Capacity saturated: new identity fails closed without evicting ip-a
  const satRes = await limiter.consume("ip-new");
  assert.equal(satRes.allowed, false);
  assert.equal(satRes.saturated, true);
  assert.equal(satRes.backend, "memory");
  assert.ok(satRes.retryAfterSec >= 1 && satRes.retryAfterSec <= 60);

  // Active lockout for ip-a MUST still be enforced
  const aAgain = await limiter.consume("ip-a");
  assert.equal(aAgain.allowed, false);
  assert.equal(aAgain.saturated, undefined);

  // Once window expires, expired entries are pruned and new identities succeed
  currentTime += 60_001;
  const afterExpiry = await limiter.consume("ip-new");
  assert.equal(afterExpiry.allowed, true);
  assert.equal(afterExpiry.backend, "memory");
});
