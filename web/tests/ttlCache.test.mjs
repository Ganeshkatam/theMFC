import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  clearTtlCachePrefix,
  getTtlCacheEntry,
  isCacheEntryFresh,
  loadWithTtlCache,
  removeTtlCacheEntry,
  resetTtlMemoryCacheForTests,
  setTtlCacheEntry,
} from "../src/lib/ttlCache.ts";
import { resolveWebCacheTtlConfig, WEB_CACHE_TTL_BOUNDS } from "../src/lib/cacheConfig.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");

test("loadWithTtlCache serves fresh cache without calling fetcher, reloads only when expired", async () => {
  resetTtlMemoryCacheForTests();
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    return { count: calls };
  };

  // Initial miss fetches once
  const first = await loadWithTtlCache({
    key: "test:gallery",
    ttlMs: 10_000,
    nowMs: 1_000,
    fetcher,
  });
  assert.equal(first.fromCache, false);
  assert.deepEqual(first.value, { count: 1 });
  assert.equal(first.expiresAt, 11_000);
  assert.equal(calls, 1);

  // Within TTL: zero refetch
  const second = await loadWithTtlCache({
    key: "test:gallery",
    ttlMs: 10_000,
    nowMs: 5_000,
    fetcher,
  });
  assert.equal(second.fromCache, true);
  assert.deepEqual(second.value, { count: 1 });
  assert.equal(calls, 1);

  // At/after expiry: reloads once and updates expiry
  const third = await loadWithTtlCache({
    key: "test:gallery",
    ttlMs: 10_000,
    nowMs: 11_000,
    fetcher,
  });
  assert.equal(third.fromCache, false);
  assert.deepEqual(third.value, { count: 2 });
  assert.equal(third.expiresAt, 21_000);
  assert.equal(calls, 2);
});

test("loadWithTtlCache force=true bypasses fresh cache for explicit user refresh", async () => {
  resetTtlMemoryCacheForTests();
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    return `v${calls}`;
  };

  await loadWithTtlCache({ key: "test:reviews", ttlMs: 60_000, nowMs: 1_000, fetcher });
  const forced = await loadWithTtlCache({
    key: "test:reviews",
    ttlMs: 60_000,
    nowMs: 2_000,
    force: true,
    fetcher,
  });
  assert.equal(forced.fromCache, false);
  assert.equal(forced.value, "v2");
  assert.equal(calls, 2);
});

test("loadWithTtlCache deduplicates concurrent in-flight requests and does not cache failures", async () => {
  resetTtlMemoryCacheForTests();
  let calls = 0;
  const [a, b] = await Promise.all([
    loadWithTtlCache({
      key: "test:dedupe",
      ttlMs: 60_000,
      nowMs: 1_000,
      fetcher: async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return "shared";
      },
    }),
    loadWithTtlCache({
      key: "test:dedupe",
      ttlMs: 60_000,
      nowMs: 1_000,
      fetcher: async () => {
        calls += 1;
        return "other";
      },
    }),
  ]);
  assert.equal(calls, 1);
  assert.equal(a.value, "shared");
  assert.equal(b.value, "shared");

  await assert.rejects(() =>
    loadWithTtlCache({
      key: "test:fail",
      ttlMs: 60_000,
      nowMs: 1_000,
      fetcher: async () => {
        throw new Error("boom");
      },
    })
  );
  assert.equal(getTtlCacheEntry("test:fail", 1_500), null);
});

test("removeTtlCacheEntry, clearTtlCachePrefix, and isCacheEntryFresh work safely", () => {
  resetTtlMemoryCacheForTests();
  setTtlCacheEntry("notifications:u1", [{ id: "1" }], 10_000, 1_000);
  setTtlCacheEntry("notifications:u2", [{ id: "2" }], 10_000, 1_000);
  setTtlCacheEntry("gallery:5", [{ id: "g1" }], 10_000, 1_000);

  assert.equal(isCacheEntryFresh({ expiresAt: 2_000 }, 1_000), true);
  assert.equal(isCacheEntryFresh({ expiresAt: 1_000 }, 1_000), false);
  assert.equal(isCacheEntryFresh(null, 1_000), false);

  clearTtlCachePrefix("notifications:");
  assert.equal(getTtlCacheEntry("notifications:u1", 2_000), null);
  assert.equal(getTtlCacheEntry("notifications:u2", 2_000), null);
  assert.ok(getTtlCacheEntry("gallery:5", 2_000));

  removeTtlCacheEntry("gallery:5");
  assert.equal(getTtlCacheEntry("gallery:5", 2_000), null);
});

test("resolveWebCacheTtlConfig exposes bounded tiered TTLs", () => {
  const cfg = resolveWebCacheTtlConfig({});
  assert.equal(cfg.staticMetaTtlMs, WEB_CACHE_TTL_BOUNDS.staticMetaTtlMs.fallback);
  assert.equal(cfg.galleryTtlMs, WEB_CACHE_TTL_BOUNDS.galleryTtlMs.fallback);
  assert.equal(cfg.reviewsTtlMs, WEB_CACHE_TTL_BOUNDS.reviewsTtlMs.fallback);
  assert.equal(cfg.megaMenuTtlMs, WEB_CACHE_TTL_BOUNDS.megaMenuTtlMs.fallback);
  assert.equal(cfg.notificationsTtlMs, WEB_CACHE_TTL_BOUNDS.notificationsTtlMs.fallback);
  assert.equal(cfg.offersTtlMs, WEB_CACHE_TTL_BOUNDS.offersTtlMs.fallback);
});

test("customer web removes continuous background polling loops and serializes zero eager mega-menu items", async () => {
  const [poller, notifier, bell, layout, home, queryClient] = await Promise.all([
    fs.readFile(path.join(WEB_ROOT, "src/components/StoreSyncPoller.tsx"), "utf-8"),
    fs.readFile(path.join(WEB_ROOT, "src/components/DeploymentNotifier.tsx"), "utf-8"),
    fs.readFile(path.join(WEB_ROOT, "src/components/HeaderNotifications.tsx"), "utf-8"),
    fs.readFile(path.join(WEB_ROOT, "src/app/layout.tsx"), "utf-8"),
    fs.readFile(path.join(WEB_ROOT, "src/app/page.tsx"), "utf-8"),
    fs.readFile(path.join(WEB_ROOT, "src/lib/query/client.ts"), "utf-8"),
  ]);

  assert.doesNotMatch(poller, /refetchInterval:/);
  assert.doesNotMatch(notifier, /setInterval\(/);
  assert.doesNotMatch(bell, /setInterval\(/);
  assert.match(queryClient, /refetchOnReconnect:\s*false/);
  assert.match(layout, /menuItems=\{\[\]\}/);
  assert.match(home, /<FoodGallerySection deferred \/>/);
  assert.match(home, /<CustomerReviewsSection deferred \/>/);
});
