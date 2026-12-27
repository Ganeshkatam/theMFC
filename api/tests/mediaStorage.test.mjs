import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalizeMediaUrlForStorage,
  deleteSupabaseStorageObjectIfUnreferenced,
  extractSupabaseMediaObject,
  extractSupabaseMenuObjectPath,
  isValidMediaBucket,
  isValidMediaObjectPath,
  parseMediaProxyTarget,
  resolveExplicitSupabaseOrigin,
  resolveMediaBucket,
  resolvePublicApiOrigin,
  rewriteMediaUrlForClient,
  rewriteMediaUrlsDeep,
  streamBoundedMediaResponse,
} from "../lib/mediaStorage.mjs";

const ORIGIN = "https://example.supabase.co";
const SAMPLE_URL = `${ORIGIN}/storage/v1/object/public/menu/biryani-abc123.webp`;
const BRANCH_URL = `${ORIGIN}/storage/v1/object/public/branches/thagarapuvalasa-123.webp`;

test("resolveMediaBucket maps purposes to clean bucket names without -images suffix", () => {
  assert.equal(resolveMediaBucket(undefined), "menu");
  assert.equal(resolveMediaBucket("menu"), "menu");
  assert.equal(resolveMediaBucket("category"), "categories");
  assert.equal(resolveMediaBucket("categories"), "categories");
  assert.equal(resolveMediaBucket("gallery"), "gallery");
  assert.equal(resolveMediaBucket("branch"), "branches");
  assert.equal(resolveMediaBucket("branches"), "branches");
  assert.equal(resolveMediaBucket("unknown"), null);
});

test("extractSupabaseMediaObject accepts purpose-based buckets only", () => {
  assert.deepEqual(extractSupabaseMediaObject(BRANCH_URL, { supabaseOrigin: ORIGIN }), {
    bucket: "branches",
    objectPath: "thagarapuvalasa-123.webp",
  });
  assert.deepEqual(
    extractSupabaseMediaObject(`${ORIGIN}/storage/v1/object/public/categories/biryani-1.webp`, {
      supabaseOrigin: ORIGIN,
    }),
    { bucket: "categories", objectPath: "biryani-1.webp" }
  );
  assert.deepEqual(
    extractSupabaseMediaObject(`${ORIGIN}/storage/v1/object/public/gallery/hall-1.webp`, {
      supabaseOrigin: ORIGIN,
    }),
    { bucket: "gallery", objectPath: "hall-1.webp" }
  );
  assert.equal(
    extractSupabaseMediaObject(`${ORIGIN}/storage/v1/object/public/menu-images/a.webp`, {
      supabaseOrigin: ORIGIN,
    }),
    null
  );
  assert.equal(
    extractSupabaseMediaObject(`${ORIGIN}/storage/v1/object/public/other/a.webp`, {
      supabaseOrigin: ORIGIN,
    }),
    null
  );
});

test("extractSupabaseMenuObjectPath accepts valid bucket URLs only", () => {
  assert.equal(
    extractSupabaseMenuObjectPath(SAMPLE_URL, { supabaseOrigin: ORIGIN }),
    "biryani-abc123.webp"
  );
  assert.equal(
    extractSupabaseMenuObjectPath("/images/biryani.webp", { supabaseOrigin: ORIGIN }),
    null
  );
  assert.equal(
    extractSupabaseMenuObjectPath("https://other.example.com/storage/v1/object/public/menu-images/a.webp", { supabaseOrigin: ORIGIN }),
    null
  );
  assert.equal(
    extractSupabaseMenuObjectPath(`${SAMPLE_URL}?v=1`, { supabaseOrigin: ORIGIN }),
    null
  );
  assert.equal(
    extractSupabaseMenuObjectPath(`${ORIGIN}/storage/v1/object/public/menu-images/sub/a.webp`, { supabaseOrigin: ORIGIN }),
    null
  );
  assert.equal(
    extractSupabaseMenuObjectPath(`${ORIGIN}/storage/v1/object/public/menu-images/../a.webp`, { supabaseOrigin: ORIGIN }),
    null
  );
  assert.equal(
    extractSupabaseMenuObjectPath(`${ORIGIN}/storage/v1/object/public/menu-images/doc.pdf`, { supabaseOrigin: ORIGIN }),
    null
  );
  assert.equal(
    extractSupabaseMenuObjectPath(`http://example.supabase.co/storage/v1/object/public/menu-images/a.webp`, { supabaseOrigin: ORIGIN }),
    null
  );
});

test("deleteSupabaseStorageObjectIfUnreferenced deletes only when unreferenced", async () => {
  let deletedUrl = null;
  let deletedAuth = null;

  const poolZeroRefs = {
    async query() {
      return { rows: [{ ref_count: 0 }] };
    },
  };
  const fetchOk = async (url, init) => {
    deletedUrl = url;
    deletedAuth = init.headers.Authorization;
    return { ok: true, status: 200 };
  };

  const res = await deleteSupabaseStorageObjectIfUnreferenced({
    pool: poolZeroRefs,
    imageUrl: SAMPLE_URL,
    serviceKey: "svc-key",
    supabaseOrigin: ORIGIN,
    fetchImpl: fetchOk,
  });

  assert.equal(res.deleted, true);
  assert.equal(res.bucket, "menu");
  assert.equal(res.objectPath, "biryani-abc123.webp");
  assert.equal(deletedUrl, `${ORIGIN}/storage/v1/object/menu/biryani-abc123.webp`);
  assert.equal(deletedAuth, "Bearer svc-key");

  const branchRes = await deleteSupabaseStorageObjectIfUnreferenced({
    pool: poolZeroRefs,
    imageUrl: BRANCH_URL,
    serviceKey: "svc-key",
    supabaseOrigin: ORIGIN,
    fetchImpl: fetchOk,
  });
  assert.equal(branchRes.deleted, true);
  assert.equal(branchRes.bucket, "branches");
  assert.equal(deletedUrl, `${ORIGIN}/storage/v1/object/branches/thagarapuvalasa-123.webp`);
});

test("deleteSupabaseStorageObjectIfUnreferenced keeps shared objects", async () => {
  let fetchCalled = false;
  const poolReferenced = {
    async query() {
      return { rows: [{ ref_count: 2 }] };
    },
  };

  const res = await deleteSupabaseStorageObjectIfUnreferenced({
    pool: poolReferenced,
    imageUrl: SAMPLE_URL,
    serviceKey: "svc-key",
    supabaseOrigin: ORIGIN,
    fetchImpl: async () => {
      fetchCalled = true;
      return { ok: true, status: 200 };
    },
  });

  assert.equal(res.deleted, false);
  assert.equal(res.reason, "still-referenced");
  assert.equal(res.referenceCount, 2);
  assert.equal(fetchCalled, false);
});

test("deleteSupabaseStorageObjectIfUnreferenced treats 404 as already removed and skips static paths", async () => {
  const staticRes = await deleteSupabaseStorageObjectIfUnreferenced({
    pool: { async query() { return { rows: [{ ref_count: 0 }] }; } },
    imageUrl: "/images/hero.webp",
    serviceKey: "svc-key",
    supabaseOrigin: ORIGIN,
    fetchImpl: async () => {
      throw new Error("should not call fetch");
    },
  });
  assert.equal(staticRes.deleted, false);
  assert.equal(staticRes.reason, "not-managed-object");

  const goneRes = await deleteSupabaseStorageObjectIfUnreferenced({
    pool: { async query() { return { rows: [{ ref_count: 0 }] }; } },
    imageUrl: SAMPLE_URL,
    serviceKey: "svc-key",
    supabaseOrigin: ORIGIN,
    fetchImpl: async () => ({ ok: false, status: 404 }),
  });
  assert.equal(goneRes.deleted, true);
  assert.equal(goneRes.alreadyGone, true);
});

test("media proxy helpers rewrite Supabase URLs cleanly and canonicalize back for storage", () => {
  const apiOrigin = "https://api.mfc.grkone.in";
  assert.equal(isValidMediaBucket("menu"), true);
  assert.equal(isValidMediaBucket("branches"), true);
  assert.equal(isValidMediaBucket("menu-images"), false);
  assert.equal(isValidMediaObjectPath("biryani-abc123.webp"), true);
  assert.equal(isValidMediaObjectPath("../secret.webp"), false);
  assert.equal(isValidMediaObjectPath("sub/a.webp"), false);
  assert.equal(isValidMediaObjectPath("doc.pdf"), false);

  const rewritten = rewriteMediaUrlForClient(SAMPLE_URL, {
    apiOrigin,
    supabaseOrigin: ORIGIN,
  });
  assert.equal(rewritten, `${apiOrigin}/media/menu/biryani-abc123.webp`);

  const rewrittenVersioned = rewriteMediaUrlForClient(`${BRANCH_URL}?v=2`, {
    apiOrigin,
    supabaseOrigin: ORIGIN,
  });
  assert.equal(rewrittenVersioned, `${apiOrigin}/media/branches/thagarapuvalasa-123.webp?v=2`);

  // Non-v query strings are not rewritten blindly
  assert.equal(
    rewriteMediaUrlForClient(`${SAMPLE_URL}?token=secret`, {
      apiOrigin,
      supabaseOrigin: ORIGIN,
    }),
    `${SAMPLE_URL}?token=secret`
  );

  // Local /images/ stays untouched
  assert.equal(
    rewriteMediaUrlForClient("/images/categories/biryani.webp", {
      apiOrigin,
      supabaseOrigin: ORIGIN,
    }),
    "/images/categories/biryani.webp"
  );

  // Deep payload rewrite masks every nested Supabase storage URL
  const payload = {
    branches: [{ id: "sangivalasa", imageUrl: `${BRANCH_URL}?v=2` }],
    menu: [{ id: "m1", imageUrl: SAMPLE_URL, name: "Biryani" }],
    unchanged: "/images/hero.webp",
  };
  const deep = rewriteMediaUrlsDeep(payload, { apiOrigin, supabaseOrigin: ORIGIN });
  assert.equal(deep.branches[0].imageUrl, `${apiOrigin}/media/branches/thagarapuvalasa-123.webp?v=2`);
  assert.equal(deep.menu[0].imageUrl, `${apiOrigin}/media/menu/biryani-abc123.webp`);
  assert.equal(deep.unchanged, "/images/hero.webp");

  // Proxy target parsing accepts API origin or relative /media/ only
  assert.deepEqual(
    parseMediaProxyTarget(`${apiOrigin}/media/branches/thagarapuvalasa-123.webp?v=2`, { apiOrigin }),
    { bucket: "branches", objectPath: "thagarapuvalasa-123.webp", versionQuery: "?v=2" }
  );
  assert.deepEqual(
    parseMediaProxyTarget("/media/gallery/hall-1.webp", { apiOrigin }),
    { bucket: "gallery", objectPath: "hall-1.webp", versionQuery: "" }
  );
  assert.equal(
    parseMediaProxyTarget("https://evil.example.com/media/menu/a.webp", { apiOrigin }),
    null
  );
  assert.equal(
    parseMediaProxyTarget("/media/gallery/a.webp?token=1", { apiOrigin }),
    null
  );

  // Canonicalization converts proxy URLs back to internal Supabase URLs
  assert.equal(
    canonicalizeMediaUrlForStorage(`${apiOrigin}/media/menu/biryani-abc123.webp`, {
      apiOrigin,
      supabaseOrigin: ORIGIN,
    }),
    SAMPLE_URL
  );
  assert.equal(
    canonicalizeMediaUrlForStorage("/media/branches/thagarapuvalasa-123.webp?v=2", {
      apiOrigin,
      supabaseOrigin: ORIGIN,
    }),
    `${BRANCH_URL}?v=2`
  );

  // Host header resolution respects x-forwarded-host and ignores unsafe hosts
  assert.equal(
    resolvePublicApiOrigin({
      headers: { "x-forwarded-host": "api.mfc.grkone.in", "x-forwarded-proto": "https" },
    }),
    "https://api.mfc.grkone.in"
  );
  assert.equal(
    resolvePublicApiOrigin({
      headers: { host: "localhost:4000" },
    }),
    "http://localhost:4000"
  );
  assert.equal(
    resolvePublicApiOrigin({
      headers: { host: "bad host/evil" },
    }),
    "https://api.mfc.grkone.in"
  );
});

test("resolveExplicitSupabaseOrigin requires an explicit HTTPS SUPABASE_URL", () => {
  assert.equal(resolveExplicitSupabaseOrigin(""), null);
  assert.equal(resolveExplicitSupabaseOrigin("   "), null);
  assert.equal(resolveExplicitSupabaseOrigin("http://example.supabase.co"), null);
  assert.equal(resolveExplicitSupabaseOrigin("not-a-url"), null);
  assert.equal(
    resolveExplicitSupabaseOrigin("https://project.supabase.co/storage/v1/"),
    "https://project.supabase.co"
  );
});

test("streamBoundedMediaResponse enforces size limits, aborts, backpressure, and idle timeouts", async () => {
  const { EventEmitter } = await import("node:events");
  function createMockRes({ backpressureOnce = false } = {}) {
    const res = new EventEmitter();
    res.headersSent = false;
    res.destroyed = false;
    res.writableEnded = false;
    res.statusCode = null;
    res.headers = null;
    res.chunks = [];
    res.destroyError = null;
    res.writeHead = (code, headers) => {
      res.statusCode = code;
      res.headers = headers;
      res.headersSent = true;
    };
    let paused = false;
    res.write = (chunk) => {
      res.chunks.push(Buffer.from(chunk));
      if (backpressureOnce && !paused) {
        paused = true;
        setImmediate(() => res.emit("drain"));
        return false;
      }
      return true;
    };
    res.end = () => {
      res.writableEnded = true;
      res.emit("finish");
      res.emit("close");
    };
    res.destroy = (err) => {
      res.destroyError = err ?? null;
      res.destroyed = true;
      res.emit("close");
    };
    return res;
  }

  // 1. Streams valid multi-chunk body with backpressure handling
  const okBody = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array([1, 2, 3]));
      controller.enqueue(new Uint8Array([4, 5]));
      controller.close();
    },
  });
  const okRes = createMockRes({ backpressureOnce: true });
  const okOut = await streamBoundedMediaResponse({
    upstreamBody: okBody,
    res: okRes,
    headers: { "Content-Type": "image/webp" },
    maxBytes: 10,
    idleTimeoutMs: 500,
  });
  assert.equal(okOut.ok, true);
  assert.equal(okOut.bytesRead, 5);
  assert.equal(okRes.statusCode, 200);
  assert.deepEqual([...Buffer.concat(okRes.chunks)], [1, 2, 3, 4, 5]);
  assert.equal(okRes.writableEnded, true);

  // 2. Rejects oversized first chunk before sending headers (allows clean 413)
  let firstAborted = false;
  let firstCancelled = false;
  const bigFirstBody = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(12));
    },
    cancel() {
      firstCancelled = true;
    },
  });
  const bigFirstRes = createMockRes();
  const bigFirstOut = await streamBoundedMediaResponse({
    upstreamBody: bigFirstBody,
    res: bigFirstRes,
    maxBytes: 10,
    idleTimeoutMs: 500,
    onAbort: () => {
      firstAborted = true;
    },
  });
  assert.equal(bigFirstOut.ok, false);
  assert.equal(bigFirstOut.reason, "limit-exceeded");
  assert.equal(bigFirstRes.headersSent, false);
  assert.equal(firstAborted, true);
  assert.equal(firstCancelled, true);

  // 3. Destroys response and cancels upstream when cumulative chunked body exceeds limit
  let midAborted = false;
  const bigMidBody = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(6));
      controller.enqueue(new Uint8Array(6));
      controller.close();
    },
  });
  const bigMidRes = createMockRes();
  const bigMidOut = await streamBoundedMediaResponse({
    upstreamBody: bigMidBody,
    res: bigMidRes,
    maxBytes: 10,
    idleTimeoutMs: 500,
    onAbort: () => {
      midAborted = true;
    },
  });
  assert.equal(bigMidOut.ok, false);
  assert.equal(bigMidOut.reason, "limit-exceeded");
  assert.equal(bigMidRes.destroyed, true);
  assert.equal(midAborted, true);

  // 4. Cancels upstream and reports timeout when body stalls mid-stream
  let timeoutAborted = false;
  const stalledBody = new ReadableStream({
    start() {
      // Never enqueues or closes
    },
  });
  const stalledRes = createMockRes();
  const stalledOut = await streamBoundedMediaResponse({
    upstreamBody: stalledBody,
    res: stalledRes,
    maxBytes: 10,
    idleTimeoutMs: 40,
    onAbort: () => {
      timeoutAborted = true;
    },
  });
  assert.equal(stalledOut.ok, false);
  assert.equal(stalledOut.reason, "timeout");
  assert.equal(timeoutAborted, true);

  // 5. Cancels upstream immediately when client closes before reading completes
  let closeAborted = false;
  let closeCancelled = false;
  const openBody = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(3));
    },
    cancel() {
      closeCancelled = true;
    },
  });
  const closedRes = createMockRes();
  closedRes.destroyed = true;
  const closedOut = await streamBoundedMediaResponse({
    upstreamBody: openBody,
    res: closedRes,
    maxBytes: 10,
    idleTimeoutMs: 500,
    onAbort: () => {
      closeAborted = true;
    },
  });
  assert.equal(closedOut.ok, false);
  assert.equal(closedOut.reason, "client-closed");
  assert.equal(closeAborted, true);
  assert.equal(closeCancelled, true);
});
