import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteSupabaseStorageObjectIfUnreferenced,
  extractSupabaseMenuObjectPath,
} from "../lib/mediaStorage.mjs";

const ORIGIN = "https://example.supabase.co";
const SAMPLE_URL = `${ORIGIN}/storage/v1/object/public/menu-images/biryani-abc123.webp`;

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
  assert.equal(res.objectPath, "biryani-abc123.webp");
  assert.equal(deletedUrl, `${ORIGIN}/storage/v1/object/menu-images/biryani-abc123.webp`);
  assert.equal(deletedAuth, "Bearer svc-key");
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
