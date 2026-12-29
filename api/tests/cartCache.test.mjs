import assert from "node:assert/strict";
import test from "node:test";
import { createCartCache } from "../lib/cartCache.mjs";
import { getCustomerCart } from "../db/cartRepository.mjs";

function createFakeRedis() {
  const store = new Map();
  const ttls = new Map();
  let evalCalls = 0;

  return {
    store,
    ttls,
    getEvalCalls: () => evalCalls,
    async get(key) {
      return store.get(key) ?? null;
    },
    async set(key, value, opts) {
      store.set(key, value);
      if (opts?.EX) ttls.set(key, opts.EX);
      return "OK";
    },
    async del(key) {
      const removed = store.delete(key) ? 1 : 0;
      ttls.delete(key);
      return removed;
    },
    async eval(_script, { keys, arguments: args }) {
      evalCalls += 1;
      const [key] = keys;
      const [payload, incomingVerStr, ttlStr] = args;
      const incomingVer = Number(incomingVerStr) || 0;
      const currentRaw = store.get(key);
      if (currentRaw) {
        const parsed = JSON.parse(currentRaw);
        const storedVer = Number(parsed?.v) || 0;
        if (incomingVer < storedVer) {
          return 0;
        }
      }
      store.set(key, payload);
      ttls.set(key, Number(ttlStr));
      return 1;
    },
  };
}

test("cartCache caches snapshots, enforces monotonic versions, and caches empty sentinels", async () => {
  const fake = createFakeRedis();
  const cache = createCartCache({
    getClient: () => fake,
    isReady: () => true,
    namespace: "mfc-test",
    ttlSeconds: 600,
  });

  // Initial miss
  assert.equal(await cache.getSnapshot("cust_1"), null);

  // Store empty sentinel (version 0)
  const emptySet = await cache.setSnapshot("cust_1", { cart: null, rows: [] });
  assert.equal(emptySet.cached, true);
  assert.equal(fake.ttls.get("mfc-test:cart:cust_1"), 600);
  assert.deepEqual(await cache.getSnapshot("cust_1"), { version: 0, cart: null, rows: [] });

  // Upgrade empty sentinel -> v4
  const v4 = await cache.setSnapshot("cust_1", {
    cart: {
      id: "crt_1",
      customer_id: "cust_1",
      status: "active",
      version: 4,
      created_at: new Date("2026-12-29T10:00:00.000Z"),
      updated_at: new Date("2026-12-29T10:05:00.000Z"),
    },
    rows: [
      {
        id: "cri_1",
        cart_id: "crt_1",
        menu_item_id: "biryani-1",
        variant_id: null,
        pack_multiplier: 1,
        quantity: 2,
        created_at: new Date("2026-12-29T10:00:00.000Z"),
        updated_at: new Date("2026-12-29T10:05:00.000Z"),
      },
    ],
  });
  assert.equal(v4.cached, true);

  // Stale writer attempting v3 MUST be rejected
  const staleV3 = await cache.setSnapshot("cust_1", {
    cart: { id: "crt_1", customer_id: "cust_1", status: "active", version: 3 },
    rows: [],
  });
  assert.deepEqual(staleV3, { cached: false, skippedStale: true });

  // Stale empty sentinel MUST also be rejected
  const staleEmpty = await cache.setSnapshot("cust_1", { cart: null, rows: [] });
  assert.deepEqual(staleEmpty, { cached: false, skippedStale: true });

  // Cached value stays at v4 with its row intact
  const hit = await cache.getSnapshot("cust_1");
  assert.equal(hit.version, 4);
  assert.equal(hit.rows.length, 1);
  assert.equal(hit.rows[0].quantity, 2);

  // Corrupt JSON in Redis self-evicts and returns null for DB fallback
  fake.store.set("mfc-test:cart:cust_1", "{not-json");
  assert.equal(await cache.getSnapshot("cust_1"), null);
  assert.equal(fake.store.has("mfc-test:cart:cust_1"), false);

  const stats = cache.getStats();
  assert.equal(stats.sets, 2);
  assert.equal(stats.staleSkips, 2);
  assert.equal(fake.getEvalCalls(), 4);
});

test("cartCache gracefully falls back and evicts on Redis errors", async () => {
  const deleted = [];
  const broken = {
    async get() {
      throw new Error("ECONNRESET");
    },
    async eval() {
      throw new Error("READONLY");
    },
    async del(key) {
      deleted.push(key);
      return 1;
    },
  };
  const cache = createCartCache({
    getClient: () => broken,
    isReady: () => true,
    namespace: "mfc-err",
  });

  assert.equal(await cache.getSnapshot("cust_9"), null);
  const res = await cache.setSnapshot("cust_9", {
    cart: { id: "crt_9", version: 2, status: "active" },
    rows: [],
  });
  assert.equal(res.cached, false);
  assert.deepEqual(deleted, ["mfc-err:cart:cust_9"]);
  assert.equal(cache.getStats().errors, 2);
});

test("getCustomerCart serves Redis hit with zero DB queries and hydrates live menu pricing", async () => {
  const fake = createFakeRedis();
  const cache = createCartCache({
    getClient: () => fake,
    isReady: () => true,
    namespace: "mfc-repo",
  });

  let dbQueries = 0;
  const fakePool = {
    async query(sql) {
      dbQueries += 1;
      if (sql.includes("FROM carts")) {
        return {
          rows: [
            {
              id: "crt_42",
              customer_id: "cust_42",
              status: "active",
              version: 3,
              created_at: "2026-12-29T10:00:00.000Z",
              updated_at: "2026-12-29T10:00:00.000Z",
            },
          ],
        };
      }
      return {
        rows: [
          {
            id: "cri_42",
            cart_id: "crt_42",
            menu_item_id: "biryani-1",
            variant_id: null,
            pack_multiplier: 1,
            quantity: 2,
            created_at: "2026-12-29T10:00:00.000Z",
            updated_at: "2026-12-29T10:00:00.000Z",
          },
        ],
      };
    },
  };

  const menuV1 = new Map([
    [
      "biryani-1",
      {
        id: "biryani-1",
        name: "Dum Biryani",
        category: "biryani",
        floor: "first",
        dietary: "non-veg",
        rate: 250,
        unit: "per plate",
        available: true,
        imageUrl: "/images/categories/biryani.webp",
      },
    ],
  ]);

  // First call: Redis miss -> reads PostgreSQL (2 queries) -> populates Redis
  const first = await getCustomerCart({
    customerId: "cust_42",
    unifiedMenuById: menuV1,
    cartCache: cache,
    poolOverride: fakePool,
  });
  assert.equal(dbQueries, 2);
  assert.equal(first.version, 3);
  assert.equal(first.knownSubtotal, 500);

  // Second call with updated menu price: Redis hit -> 0 DB queries, live price 280!
  const menuV2 = new Map([
    ["biryani-1", { ...menuV1.get("biryani-1"), rate: 280 }],
  ]);
  const second = await getCustomerCart({
    customerId: "cust_42",
    unifiedMenuById: menuV2,
    cartCache: cache,
    poolOverride: fakePool,
  });
  assert.equal(dbQueries, 2, "Warm Redis hit must not query PostgreSQL");
  assert.equal(second.version, 3);
  assert.equal(second.knownSubtotal, 560, "Hydration must always reflect live menu price");
});
