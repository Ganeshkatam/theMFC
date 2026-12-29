import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildFilterHash,
  createCacheService,
  DOMAIN_TTL_SECONDS,
} from "../lib/cache.mjs";
import { getCacheConfig } from "../lib/redisClient.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createMockRedis({ latencyMs = 0, shouldFail = false } = {}) {
  const store = new Map();
  const ttls = new Map();
  let ready = true;
  let calls = 0;

  const maybeDelayAndFail = async () => {
    calls += 1;
    if (latencyMs > 0) await new Promise((r) => setTimeout(r, latencyMs));
    if (shouldFail) throw new Error("Simulated Redis error");
  };

  return {
    store,
    ttls,
    get calls() {
      return calls;
    },
    setReady(v) {
      ready = v;
    },
    setFail(v) {
      shouldFail = v;
    },
    client: {
      get isReady() {
        return ready;
      },
      async get(key) {
        await maybeDelayAndFail();
        return store.has(key) ? store.get(key) : null;
      },
      async set(key, value, opts = {}) {
        await maybeDelayAndFail();
        if (opts.NX && store.has(key)) return null;
        store.set(key, value);
        if (opts.EX !== undefined) ttls.set(key, opts.EX);
        return "OK";
      },
      async del(key) {
        await maybeDelayAndFail();
        store.delete(key);
        ttls.delete(key);
        return 1;
      },
    },
  };
}

function makeService(mock, extra = {}) {
  return createCacheService({
    getClient: () => mock?.client ?? null,
    isReady: () => Boolean(mock?.client?.isReady),
    getConfig: () => ({
      enabled: true,
      namespace: "mfc",
      version: "v1",
      ...(extra.config || {}),
    }),
    opTimeoutMs: extra.opTimeoutMs ?? 200,
    jitterRatio: extra.jitterRatio ?? 0,
    rand: extra.rand ?? (() => 0.5),
  });
}

test("1 & 2. Cold cache causes 1 DB read; warm cache avoids DB read", async () => {
  const mock = createMockRedis();
  const cache = makeService(mock);
  let dbReads = 0;

  const first = await cache.getOrSet("categories", "all", async () => {
    dbReads += 1;
    return [{ id: "biryani" }];
  });
  const second = await cache.getOrSet("categories", "all", async () => {
    dbReads += 1;
    return [{ id: "mutated" }];
  });

  assert.equal(dbReads, 1);
  assert.deepEqual(first, second);
  assert.equal(cache.getStats().hits, 1);
  assert.equal(cache.getStats().misses, 1);
  assert.equal(cache.getStats().hitRatio, 0.5);
});

test("3. High concurrent identical reads are deduplicated via single-flight", async () => {
  const mock = createMockRedis();
  const cache = makeService(mock);
  let dbReads = 0;

  const results = await Promise.all(
    Array.from({ length: 50 }, () =>
      cache.getOrSet(
        "store",
        "default",
        async () => {
          dbReads += 1;
          await new Promise((r) => setTimeout(r, 20));
          return { count: 212 };
        },
        { hotKey: true }
      )
    )
  );

  assert.equal(dbReads, 1);
  assert.ok(results.every((r) => r.count === 212));
  assert.equal(cache.getStats().coalescedMisses, 49);
});

test("4. Expired / deleted cache entry reloads authoritative data", async () => {
  const mock = createMockRedis();
  const cache = makeService(mock);
  let seq = 0;

  const v1 = await cache.getOrSet("homepage", "default", async () => ({ v: ++seq }));
  assert.equal(v1.v, 1);
  // Simulate Redis TTL expiration
  mock.store.delete("mfc:v1:homepage:default");
  const v2 = await cache.getOrSet("homepage", "default", async () => ({ v: ++seq }));
  assert.equal(v2.v, 2);
});

test("5. Redis timeout triggers controlled PostgreSQL fallback", async () => {
  const mock = createMockRedis({ latencyMs: 120 });
  const cache = makeService(mock, { opTimeoutMs: 25 });
  let dbReads = 0;

  const res = await cache.getOrSet("menuList", "all", async () => {
    dbReads += 1;
    return { fallback: true };
  });

  assert.equal(dbReads, 1);
  assert.deepEqual(res, { fallback: true });
  assert.ok(cache.getStats().errors >= 1);
  assert.ok(cache.getStats().fallbacks >= 1);
});

test("6. Redis unavailable or disabled does not prevent database reads", async () => {
  const disabledCache = makeService(null, { config: { enabled: false } });
  const disabledVal = await disabledCache.getOrSet("store", "default", async () => ({ ok: true }));
  assert.deepEqual(disabledVal, { ok: true });
  assert.equal(disabledCache.getStats().mode, "disabled");

  const downCache = makeService(null);
  const downVal = await downCache.getOrSet("store", "default", async () => ({ ok: "db" }));
  assert.deepEqual(downVal, { ok: "db" });
  assert.equal(downCache.getStats().mode, "db-fallback");
});

test("7. Targeted product, branch-override, and branch invalidation keep unrelated caches warm", async () => {
  const mock = createMockRedis();
  const cache = makeService(mock);

  // Seed two products, two categories, store snapshot, homepage, and two branches
  await cache.set("productDetail", "biryani-1", { id: "biryani-1", name: "Biryani", rate: 250 });
  await cache.set("productDetail", "curry-1", { id: "curry-1", name: "Paneer Curry", rate: 220 });
  await cache.set("menuList", "all", [
    { id: "biryani-1", rate: 250 },
    { id: "curry-1", rate: 220 },
  ]);
  await cache.set("menuList", buildFilterHash({ category: "biryani" }), [{ id: "biryani-1", rate: 250 }]);
  await cache.set("menuList", buildFilterHash({ category: "curries" }), [{ id: "curry-1", rate: 220 }]);
  await cache.set("store", "default", {
    updatedAt: "2026-12-25T00:00:00.000Z",
    menu: [
      { id: "biryani-1", name: "Biryani", rate: 250, variants: [{ id: 1, label: "Half" }] },
      { id: "curry-1", name: "Paneer Curry", rate: 220 },
    ],
  });
  await cache.set("homepage", "default", { hero: true });
  await cache.set("branchDetail", "sangivalasa", { id: "sangivalasa" });
  await cache.set("businessHours", "sangivalasa", { open: 9 });
  await cache.set("branchDirectory", "all", [{ id: "sangivalasa" }]);
  await cache.set("branchOverrides", "thagarapuvalasa", { "biryani-1": 260 });
  await cache.set("branchOverrides", "sangivalasa", { "biryani-1": 255 });

  // Surgical single-product update: patch store & menuList:all, leave unrelated keys warm
  await cache.invalidateProduct("biryani-1", "biryani", {
    patchItem: { id: "biryani-1", name: "Biryani", rate: 280 },
    updatedAt: "2026-12-25T01:00:00.000Z",
  });
  assert.equal(mock.store.has("mfc:v1:productDetail:biryani-1"), false);
  assert.equal(mock.store.has(`mfc:v1:menuList:${buildFilterHash({ category: "biryani" })}`), false);
  assert.equal(mock.store.has("mfc:v1:productDetail:curry-1"), true);
  assert.equal(mock.store.has(`mfc:v1:menuList:${buildFilterHash({ category: "curries" })}`), true);
  assert.equal(mock.store.has("mfc:v1:homepage:default"), true);
  assert.equal(mock.store.has("mfc:v1:branchDetail:sangivalasa"), true);

  const patchedStore = await cache.get("store", "default");
  assert.equal(patchedStore.updatedAt, "2026-12-25T01:00:00.000Z");
  assert.equal(patchedStore.menu.find((m) => m.id === "biryani-1").rate, 280);
  assert.deepEqual(patchedStore.menu.find((m) => m.id === "biryani-1").variants, [{ id: 1, label: "Half" }]);
  assert.equal(patchedStore.menu.find((m) => m.id === "curry-1").rate, 220);

  // Branch-override update: only target branch overrides + item/category invalidated
  await cache.invalidateBranchOverride("thagarapuvalasa", "biryani-1", "biryani");
  assert.equal(mock.store.has("mfc:v1:branchOverrides:thagarapuvalasa"), false);
  assert.equal(mock.store.has("mfc:v1:branchOverrides:sangivalasa"), true);
  assert.equal(mock.store.has("mfc:v1:store:default"), true);
  assert.equal(mock.store.has("mfc:v1:branchDirectory:all"), true);
  assert.equal(mock.store.has("mfc:v1:branchDetail:sangivalasa"), true);

  // Offers & reviews targeted invalidation
  await cache.set("offers", "active", [{ id: "off_1" }]);
  await cache.set("reviews", "public", { reviews: [{ id: "rev_1" }] });
  await cache.set("storePublic", "default", { menu: [] });
  await cache.set("storeVersion", "default", { updatedAt: "2026-12-26T00:00:00.000Z" });
  await cache.invalidateOffers();
  assert.equal(mock.store.has("mfc:v1:offers:active"), false);
  assert.equal(mock.store.has("mfc:v1:storePublic:default"), false);
  assert.equal(mock.store.has("mfc:v1:storeVersion:default"), false);
  assert.equal(mock.store.has("mfc:v1:reviews:public"), true);
  await cache.invalidateReviews();
  assert.equal(mock.store.has("mfc:v1:reviews:public"), false);

  // Fallback without patchItem safely evicts shared store and menuList:all
  await cache.invalidateProduct("curry-1", "curries");
  assert.equal(mock.store.has("mfc:v1:productDetail:curry-1"), false);
  assert.equal(mock.store.has("mfc:v1:store:default"), false);
  assert.equal(mock.store.has("mfc:v1:menuList:all"), false);

  // Branch metadata change invalidates branch keys
  await cache.invalidateBranch("sangivalasa");
  assert.equal(mock.store.has("mfc:v1:branchDetail:sangivalasa"), false);
  assert.equal(mock.store.has("mfc:v1:businessHours:sangivalasa"), false);
  assert.equal(mock.store.has("mfc:v1:branchDirectory:all"), false);
});

test("7b. Store version tracking includes branch override tables and admin mutations avoid full reloads", async () => {
  const repoSource = await fs.readFile(path.join(__dirname, "..", "db", "repository.mjs"), "utf-8");
  const serverSource = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");
  const catalogView = await fs.readFile(
    path.join(__dirname, "..", "..", "admin", "src", "components", "views", "CatalogView.tsx"),
    "utf-8"
  );
  const branchPricing = await fs.readFile(
    path.join(__dirname, "..", "..", "admin", "src", "app", "branch-pricing", "page.tsx"),
    "utf-8"
  );

  assert.ok(repoSource.includes("branch_menu_item_overrides"));
  assert.ok(repoSource.includes("branch_variant_overrides"));
  assert.ok(repoSource.includes("getStoreVersionInfo"));
  assert.ok(serverSource.includes('pathname === "/menu/items"'));
  assert.ok(serverSource.includes("getStoreVersionInfo({ since })"));

  const saveEditSlice = catalogView.slice(
    catalogView.indexOf("const saveEdit ="),
    catalogView.indexOf("const addNewItem =")
  );
  const addNewSlice = catalogView.slice(
    catalogView.indexOf("const addNewItem ="),
    catalogView.indexOf("const scopeCounts =")
  );
  const saveOverrideSlice = branchPricing.slice(
    branchPricing.indexOf("const saveOverride ="),
    branchPricing.indexOf("const categories =")
  );

  assert.ok(!saveEditSlice.includes("loadMenu()"), "saveEdit must not reload full catalogue");
  assert.ok(!addNewSlice.includes("loadMenu()"), "addNewItem must not reload full catalogue");
  assert.ok(!saveOverrideSlice.includes("loadCatalogue()"), "saveOverride must not reload full branch catalogue");
});

test("8. Failed mutation does not trigger invalidation in repository", async () => {
  const repoSource = await fs.readFile(
    path.join(__dirname, "..", "db", "repository.mjs"),
    "utf-8"
  );
  // Ensure invalidateProduct/invalidateBranch/invalidateHomepage only run AFTER query succeeds
  const updateIdx = repoSource.indexOf("export async function updateMenuItem");
  const nextFnIdx = repoSource.indexOf("export async function createMenuItem", updateIdx);
  const updateSlice = repoSource.slice(updateIdx, nextFnIdx);
  assert.ok(updateSlice.indexOf("RETURNING *") < updateSlice.indexOf("invalidateProduct"));
});

test("9. Invalidation failure is tracked, queued, and recovered on reconnect", async () => {
  const mock = createMockRedis();
  const cache = makeService(mock);

  await cache.set("store", "default", { stale: true });
  mock.setFail(true);

  const ok = await cache.del("store", "default");
  assert.equal(ok, false);
  assert.equal(cache.getStats().invalidationFailures, 1);
  assert.equal(cache.getStats().pendingInvalidations, 1);

  // Recover Redis and drain retry queue
  mock.setFail(false);
  await cache.drainFailedInvalidations();
  assert.equal(cache.getStats().pendingInvalidations, 0);
  assert.equal(mock.store.has("mfc:v1:store:default"), false);
});

test("10 & 11. Different branches, filters, and pagination produce distinct keys", () => {
  const h1 = buildFilterHash({ branch: "thagarapuvalasa", category: "biryani", page: 1 });
  const h2 = buildFilterHash({ branch: "sangivalasa", category: "biryani", page: 1 });
  const h3 = buildFilterHash({ branch: "thagarapuvalasa", category: "biryani", page: 2 });
  const h1Reordered = buildFilterHash({ page: 1, category: "biryani", branch: "thagarapuvalasa" });

  assert.notEqual(h1, h2);
  assert.notEqual(h1, h3);
  assert.notEqual(h2, h3);
  assert.equal(h1, h1Reordered);
});

test("12, 13 & 14. Checkout bypasses cache and protected endpoints stay private", async () => {
  const serverSource = await fs.readFile(
    path.join(__dirname, "..", "server.mjs"),
    "utf-8"
  );
  const quoteIdx = serverSource.indexOf('pathname === "/orders/quote"');
  const orderIdx = serverSource.indexOf('req.method === "POST" && pathname === "/orders"');
  assert.ok(serverSource.slice(quoteIdx, quoteIdx + 500).includes("getFreshStore()"));
  assert.ok(serverSource.slice(orderIdx, orderIdx + 3500).includes("getFreshStore()"));
  assert.ok(serverSource.includes("no-store, no-cache, must-revalidate, private"));
  assert.ok(!serverSource.includes("FLUSHDB"));
  // Public routes use full-fledged Redis cache domains
  for (const domain of ['"storePublic"', '"menuList"', '"offers"', '"reviews"', '"branchDirectory"', '"gallery"', '"storeVersion"']) {
    assert.ok(serverSource.includes(domain), `Expected publicCache domain ${domain} in server.mjs`);
  }
  assert.ok(serverSource.includes("invalidateOffers()"));
  assert.ok(serverSource.includes("invalidateReviews()"));
  assert.ok(serverSource.includes("loadBranchOverridesCached"));
});

test("15. Shutdown hook closes Redis and server cleanly", async () => {
  const serverSource = await fs.readFile(
    path.join(__dirname, "..", "server.mjs"),
    "utf-8"
  );
  assert.ok(serverSource.includes("SIGTERM"));
  assert.ok(serverSource.includes("closeRedis()"));
});

test("Boundary values: TTL clamping, empty results, null values, invalid keys, malformed JSON, large payload", async () => {
  const mock = createMockRedis();
  const cache = makeService(mock);

  // TTL clamped to [5, 86400]
  await cache.set("categories", "min", "x", 0);
  await cache.set("categories", "max", "y", 999_999);
  assert.equal(mock.ttls.get("mfc:v1:categories:min"), 5);
  assert.equal(mock.ttls.get("mfc:v1:categories:max"), 86_400);

  // Empty array & null cached cleanly
  const emptyVal = await cache.getOrSet("menuList", "empty", async () => []);
  assert.deepEqual(emptyVal, []);
  const nullVal = await cache.getOrSet("productDetail", "missing", async () => null);
  assert.equal(nullVal, null);

  // Large catalogue payload (500 items)
  const big = Array.from({ length: 500 }, (_, i) => ({
    id: `item-${i}`,
    name: `Dish ${i}`,
    rate: 100 + i,
  }));
  await cache.set("menuList", "big", big, DOMAIN_TTL_SECONDS.menuList);
  const bigHit = await cache.get("menuList", "big");
  assert.equal(bigHit.length, 500);

  // Malformed JSON treated as miss + error counted
  mock.store.set("mfc:v1:menuList:corrupt", "{bad json");
  const corruptRead = await cache.get("menuList", "corrupt");
  assert.equal(corruptRead, undefined);
  assert.ok(cache.getStats().errors >= 1);

  // Invalid cache key segment rejected
  assert.throws(() => cache.buildKey("menuList", "bad\nkey"));
  assert.throws(() => cache.buildKey("", "ok"));

  // Config parser supports TLS rediss:// and CACHE_ENABLED=false
  const cfg = getCacheConfig({
    REDIS_URL: "rediss://default:secret@example.upstash.io:6379",
    CACHE_ENABLED: "false",
    CACHE_NAMESPACE: "mfc",
    CACHE_VERSION: "v2",
  });
  assert.equal(cfg.isTls, true);
  assert.equal(cfg.enabled, false);
  assert.equal(cfg.version, "v2");

  // Auto-configuration: enables when REDIS_URL is set, disables when missing, rotates version on deploy commit
  const autoWithRedis = getCacheConfig({
    REDIS_URL: "rediss://default:secret@example.upstash.io:6379",
    CACHE_ENABLED: "auto",
    CACHE_VERSION: "auto",
    RENDER_GIT_COMMIT: "923d959abcdef1234",
  });
  assert.equal(autoWithRedis.enabled, true);
  assert.equal(autoWithRedis.configured, true);
  assert.equal(autoWithRedis.version, "v-923d959a");

  const autoNoRedis = getCacheConfig({
    CACHE_ENABLED: "auto",
    CACHE_VERSION: "auto",
  });
  assert.equal(autoNoRedis.enabled, false);
  assert.equal(autoNoRedis.configured, false);
  assert.equal(autoNoRedis.version, "v1");
});
