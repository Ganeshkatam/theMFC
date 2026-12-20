import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCacheClient } from "../lib/cache.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("L1 cache-aside serves hits without re-running loader and tracks hitRatio", async () => {
  const cache = createCacheClient({ redisUrl: "", redisToken: "" });
  let loads = 0;

  const first = await cache.getOrSet("store", async () => {
    loads += 1;
    return { updatedAt: "v1", count: 212 };
  }, { ttlSeconds: 30 });

  const second = await cache.getOrSet("store", async () => {
    loads += 1;
    return { updatedAt: "v2", count: 213 };
  }, { ttlSeconds: 30 });

  assert.equal(loads, 1);
  assert.deepEqual(first, second);
  const stats = cache.getStats();
  assert.equal(stats.mode, "l1-memory");
  assert.equal(stats.l1Hits, 1);
  assert.equal(stats.dbLoads, 1);
  assert.equal(stats.hitRatio, 0.5);
});

test("single-flight stampede protection coalesces 25 concurrent misses into 1 loader call", async () => {
  const cache = createCacheClient({ redisUrl: "", redisToken: "" });
  let loads = 0;

  const results = await Promise.all(
    Array.from({ length: 25 }, () =>
      cache.getOrSet("store", async () => {
        loads += 1;
        await new Promise((r) => setTimeout(r, 25));
        return { version: loads };
      })
    )
  );

  assert.equal(loads, 1);
  assert.ok(results.every((r) => r.version === 1));
  assert.equal(cache.getStats().coalescedMisses, 24);
});

test("TTL expiration and invalidation reload authoritative data", async () => {
  let fakeNow = 1_000_000;
  const cache = createCacheClient({
    redisUrl: "",
    redisToken: "",
    now: () => fakeNow,
  });
  let seq = 0;

  const v1 = await cache.getOrSet("store", async () => ({ v: ++seq }), { ttlSeconds: 10 });
  assert.equal(v1.v, 1);

  // Before TTL expires -> cached
  fakeNow += 9_000;
  const v1Again = await cache.getOrSet("store", async () => ({ v: ++seq }), { ttlSeconds: 10 });
  assert.equal(v1Again.v, 1);

  // After TTL expires -> reloads
  fakeNow += 2_000;
  const v2 = await cache.getOrSet("store", async () => ({ v: ++seq }), { ttlSeconds: 10 });
  assert.equal(v2.v, 2);

  // Explicit invalidation -> reloads immediately before TTL
  await cache.invalidate("store");
  const v3 = await cache.getOrSet("store", async () => ({ v: ++seq }), { ttlSeconds: 60 });
  assert.equal(v3.v, 3);
  assert.equal(cache.getStats().invalidations, 1);
});

test("L1 cache enforces bounded maxL1Entries with LRU eviction", async () => {
  const cache = createCacheClient({ redisUrl: "", redisToken: "", maxL1Entries: 2 });

  await cache.getOrSet("k1", async () => "a", { ttlSeconds: 60 });
  await cache.getOrSet("k2", async () => "b", { ttlSeconds: 60 });
  // Touch k1 so k2 becomes least-recently used
  await cache.getOrSet("k1", async () => "a-new", { ttlSeconds: 60 });
  await cache.getOrSet("k3", async () => "c", { ttlSeconds: 60 });

  assert.equal(cache.getStats().l1Entries, 2);
  let k2Reloaded = false;
  await cache.getOrSet("k2", async () => {
    k2Reloaded = true;
    return "b-new";
  }, { ttlSeconds: 60 });
  assert.equal(k2Reloaded, true);
});

test("Upstash Redis L2 hits avoid loader and Redis outages fail open gracefully", async () => {
  const redisStore = new Map();
  let redisHealthy = true;

  const mockFetch = async (_url, init) => {
    if (!redisHealthy) {
      throw new Error("Simulated Redis network outage");
    }
    const [cmd, key, val] = JSON.parse(init.body);
    if (cmd === "GET") {
      return new Response(JSON.stringify({ result: redisStore.get(key) ?? null }));
    }
    if (cmd === "SET") {
      redisStore.set(key, val);
      return new Response(JSON.stringify({ result: "OK" }));
    }
    if (cmd === "DEL") {
      redisStore.delete(key);
      return new Response(JSON.stringify({ result: 1 }));
    }
    return new Response(JSON.stringify({ result: null }));
  };

  const cache = createCacheClient({
    redisUrl: "https://example.upstash.io",
    redisToken: "test-token",
    fetchImpl: mockFetch,
  });

  // Seed Redis directly to simulate warm L2 hit from another API instance
  redisStore.set("mfc:v1:store", JSON.stringify({ source: "redis-l2" }));
  let loads = 0;
  const hit = await cache.getOrSet("store", async () => {
    loads += 1;
    return { source: "postgres" };
  });
  assert.equal(hit.source, "redis-l2");
  assert.equal(loads, 0);
  assert.equal(cache.getStats().redisHits, 1);

  // Now simulate total Redis outage + invalidation -> fails open to loader
  redisHealthy = false;
  await cache.invalidate("store");
  const fallback = await cache.getOrSet("store", async () => {
    loads += 1;
    return { source: "postgres-fallback" };
  });
  assert.equal(fallback.source, "postgres-fallback");
  assert.equal(loads, 1);
  assert.ok(cache.getStats().redisErrors >= 1);
});

test("order quote and order creation endpoints bypass cache via getFreshStore()", async () => {
  const serverSource = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");
  const quoteIdx = serverSource.indexOf('pathname === "/orders/quote"');
  const orderIdx = serverSource.indexOf('req.method === "POST" && pathname === "/orders"');

  assert.ok(quoteIdx > -1 && orderIdx > -1);
  const quoteSlice = serverSource.slice(quoteIdx, quoteIdx + 500);
  const orderSlice = serverSource.slice(orderIdx, orderIdx + 2000);

  assert.ok(quoteSlice.includes("getFreshStore()"), "/orders/quote must call getFreshStore()");
  assert.ok(orderSlice.includes("getFreshStore()"), "POST /orders must call getFreshStore()");
});
