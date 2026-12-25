import assert from "node:assert/strict";
import test from "node:test";
import {
  isSecureOriginOrLocal,
  pruneExpiredEntries,
  resolveWebCacheTtlConfig,
  WEB_CACHE_TTL_BOUNDS,
} from "../src/lib/cacheConfig.ts";

test("resolveWebCacheTtlConfig returns documented defaults when env is empty", () => {
  const cfg = resolveWebCacheTtlConfig({});
  assert.equal(cfg.storeVersionPollMs, WEB_CACHE_TTL_BOUNDS.storeVersionPollMs.fallback);
  assert.equal(cfg.storeVersionStaleMs, WEB_CACHE_TTL_BOUNDS.storeVersionStaleMs.fallback);
  assert.equal(cfg.deploymentVersionPollMs, WEB_CACHE_TTL_BOUNDS.deploymentVersionPollMs.fallback);
  assert.equal(cfg.deploymentCheckThrottleMs, WEB_CACHE_TTL_BOUNDS.deploymentCheckThrottleMs.fallback);
  assert.equal(cfg.queryStaleMs, WEB_CACHE_TTL_BOUNDS.queryStaleMs.fallback);
  assert.equal(cfg.queryGcMs, WEB_CACHE_TTL_BOUNDS.queryGcMs.fallback);
  assert.equal(cfg.cataloguePatchTtlMs, WEB_CACHE_TTL_BOUNDS.cataloguePatchTtlMs.fallback);
  assert.equal(cfg.chunkReloadCooldownMs, WEB_CACHE_TTL_BOUNDS.chunkReloadCooldownMs.fallback);
  assert.equal(cfg.apiRequestTimeoutMs, WEB_CACHE_TTL_BOUNDS.apiRequestTimeoutMs.fallback);
});

test("resolveWebCacheTtlConfig clamps out-of-range values and keeps stale <= poll and gc >= stale", () => {
  const cfg = resolveWebCacheTtlConfig({
    NEXT_PUBLIC_STORE_VERSION_POLL_MS: "1000", // clamped up to 10_000
    NEXT_PUBLIC_STORE_VERSION_STALE_MS: "999999", // clamped to 120_000, then capped to poll (10_000)
    NEXT_PUBLIC_QUERY_STALE_TTL_MS: "300000",
    NEXT_PUBLIC_QUERY_GC_TTL_MS: "60000", // raised to >= queryStaleMs (300_000)
    NEXT_PUBLIC_VERSION_POLL_MS: "not-a-number", // fallback
    NEXT_PUBLIC_API_TIMEOUT_MS: "999999", // clamped down to 15_000
  });
  assert.equal(cfg.storeVersionPollMs, 10_000);
  assert.equal(cfg.storeVersionStaleMs, 10_000);
  assert.equal(cfg.queryStaleMs, 300_000);
  assert.equal(cfg.queryGcMs, 300_000);
  assert.equal(cfg.deploymentVersionPollMs, WEB_CACHE_TTL_BOUNDS.deploymentVersionPollMs.fallback);
  assert.equal(cfg.apiRequestTimeoutMs, 15_000);
});

test("isSecureOriginOrLocal allows HTTPS and loopback HTTP, rejects plaintext external HTTP", () => {
  assert.equal(isSecureOriginOrLocal("https://api.mfc.grkone.in"), true);
  assert.equal(isSecureOriginOrLocal("http://localhost:4000"), true);
  assert.equal(isSecureOriginOrLocal("http://127.0.0.1:4000"), true);
  assert.equal(isSecureOriginOrLocal("http://api.mfc.grkone.in"), false);
  assert.equal(isSecureOriginOrLocal("ftp://api.mfc.grkone.in"), false);
  assert.equal(isSecureOriginOrLocal("not a url"), false);
});

test("pruneExpiredEntries drops expired items and preserves exact reference when nothing expired", () => {
  const fresh = {
    a: { value: { id: "a" }, expiresAt: 2_000 },
    b: { value: { id: "b" }, expiresAt: 3_000 },
  };
  assert.equal(pruneExpiredEntries(fresh, 1_500), fresh);

  const pruned = pruneExpiredEntries(fresh, 2_500);
  assert.deepEqual(Object.keys(pruned), ["b"]);
  assert.equal(pruned.b.value.id, "b");
});
