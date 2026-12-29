/**
 * MFC V1 — Food Gallery Live PostgreSQL E2E Verification.
 *
 * Verifies against a real disposable local PostgreSQL instance under restricted `mfc_app_role`:
 *  1. Fresh gallery starts empty (`GET /gallery` returns `[]`).
 *  2. Non-owner / unauthenticated calls to `/admin/gallery*` fail closed (`401` / `403`).
 *  3. Owner can create, list, update metadata, toggle inactive (hidden from public),
 *     reorder atomically, and safely delete gallery image references.
 *  4. Arbitrary external URLs and path traversal fail with `400 INVALID_GALLERY_IMAGE`.
 *  5. Public `GET /gallery` never exposes inactive records, `createdBy`, or `storageObjectPath`.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4105;
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = "http://localhost:3000";
const SUPA_BASE = "https://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/public/gallery";
const WRONG_BUCKET_BASE = "https://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/public/menu-images";

if (
  !process.env.DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL) ||
  !process.env.MIGRATION_DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.MIGRATION_DATABASE_URL)
) {
  console.error("REFUSING to run gallery E2E without localhost DATABASE_URL and MIGRATION_DATABASE_URL!");
  process.exit(1);
}

const serverEnv = {
  ...process.env,
  PORT: String(PORT),
  OUTBOX_WORKER_ENABLED: "false",
  RUN_MIGRATIONS_ON_STARTUP: "false",
  CORS_ORIGIN: ORIGIN,
};
delete serverEnv.MIGRATION_DATABASE_URL;

const serverLogs = [];
const serverProc = spawn("node", [path.join(__dirname, "..", "..", "server.mjs")], {
  env: serverEnv,
  stdio: ["ignore", "pipe", "pipe"],
});
serverProc.stdout.on("data", (c) => serverLogs.push(c.toString()));
serverProc.stderr.on("data", (c) => serverLogs.push(c.toString()));

async function waitForHealth() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  console.error(serverLogs.join(""));
  throw new Error("gallery E2E server failed to start.");
}

function hashPw(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

async function req(method, urlPath, { body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text };
}

const RUN_ID = crypto.randomBytes(4).toString("hex");
const PASS = "GalleryPass123!";

async function main() {
  const migPool = getMigrationPool();
  await waitForHealth();

  const ownerId = `usr_gal_own_${RUN_ID}`;
  const staffId = `usr_gal_stf_${RUN_ID}`;
  const ownerEmail = `gal-owner-${RUN_ID}@mfc.test`;
  const staffEmail = `gal-staff-${RUN_ID}@mfc.test`;

  try {
    await migPool.query(
      `INSERT INTO public.users (id, email, name, role, password_hash, active)
       VALUES ($1, $2, 'Gallery Owner', 'owner', $3, TRUE),
              ($4, $5, 'Gallery Staff', 'manager', $3, TRUE)`,
      [ownerId, ownerEmail, hashPw(PASS), staffId, staffEmail]
    );
    await migPool.query(`DELETE FROM public.gallery_images`);

    // 1. Fresh empty gallery
    const empty = await req("GET", "/gallery");
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.json.images, []);

    // 2. Unauthenticated rejected
    const unauth = await req("GET", "/admin/gallery");
    assert.equal(unauth.status, 401);

    // Login owner & non-owner staff
    const ownerLogin = await req("POST", "/auth/login", {
      body: { email: ownerEmail, password: PASS },
      headers: { Origin: ORIGIN },
    });
    assert.equal(ownerLogin.status, 200, ownerLogin.text);
    const ownerHeaders = {
      Authorization: `Bearer ${ownerLogin.json.token}`,
      Origin: ORIGIN,
    };

    const staffLogin = await req("POST", "/auth/login", {
      body: { email: staffEmail, password: PASS },
      headers: { Origin: ORIGIN },
    });
    assert.equal(staffLogin.status, 200, staffLogin.text);
    const staffHeaders = {
      Authorization: `Bearer ${staffLogin.json.token}`,
      Origin: ORIGIN,
    };

    // Non-owner blocked with 403
    assert.equal((await req("GET", "/admin/gallery", { headers: staffHeaders })).status, 403);
    assert.equal(
      (
        await req("POST", "/admin/gallery", {
          headers: staffHeaders,
          body: { imageUrl: `${SUPA_BASE}/x.webp`, altText: "Blocked attempt" },
        })
      ).status,
      403
    );

    // 3. Invalid URLs and wrong bucket rejected
    const bad = await req("POST", "/admin/gallery", {
      headers: ownerHeaders,
      body: { imageUrl: "https://random-stock.example.com/food.jpg", altText: "External stock" },
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.code, "INVALID_GALLERY_IMAGE");

    const wrongBucket = await req("POST", "/admin/gallery", {
      headers: ownerHeaders,
      body: { imageUrl: `${WRONG_BUCKET_BASE}/wrong-bucket-${RUN_ID}.webp`, altText: "Wrong bucket" },
    });
    assert.equal(wrongBucket.status, 400, wrongBucket.text);
    assert.equal(wrongBucket.json.code, "INVALID_GALLERY_IMAGE");

    const traversal = await req("POST", "/admin/gallery", {
      headers: ownerHeaders,
      body: { imageUrl: `${SUPA_BASE}/../menu-images/traversal-${RUN_ID}.webp`, altText: "Traversal" },
    });
    assert.equal(traversal.status, 400, traversal.text);
    assert.equal(traversal.json.code, "INVALID_GALLERY_IMAGE");

    // 4. Owner creates 2 active + 1 inactive photo
    const c1 = await req("POST", "/admin/gallery", {
      headers: ownerHeaders,
      body: {
        imageUrl: `${SUPA_BASE}/e2e-one-${RUN_ID}.webp`,
        altText: "MFC dining hall wide view",
        caption: "Main dining room",
        categoryGroup: "dining",
        sortOrder: 0,
        isActive: true,
      },
    });
    assert.equal(c1.status, 201, c1.text);
    const c2 = await req("POST", "/admin/gallery", {
      headers: ownerHeaders,
      body: {
        imageUrl: `${SUPA_BASE}/e2e-two-${RUN_ID}.webp`,
        altText: "MFC chicken dum biryani pot",
        categoryGroup: "food",
        sortOrder: 1,
        isActive: true,
      },
    });
    assert.equal(c2.status, 201, c2.text);
    const c3 = await req("POST", "/admin/gallery", {
      headers: ownerHeaders,
      body: {
        imageUrl: `${SUPA_BASE}/e2e-three-${RUN_ID}.webp`,
        altText: "Hidden draft photo",
        categoryGroup: "kitchen",
        sortOrder: 2,
        isActive: false,
      },
    });
    assert.equal(c3.status, 201, c3.text);

    // 5. Public GET returns only active ordered photos, no internal fields
    const pub1 = await req("GET", "/gallery");
    assert.equal(pub1.status, 200);
    assert.deepEqual(
      pub1.json.images.map((i) => i.id),
      [c1.json.image.id, c2.json.image.id]
    );
    assert.equal(pub1.json.images[0].storageObjectPath, undefined);
    assert.equal(pub1.json.images[0].createdBy, undefined);

    // 6. Reorder atomically
    const reorder = await req("POST", "/admin/gallery/reorder", {
      headers: ownerHeaders,
      body: { orderedIds: [c2.json.image.id, c1.json.image.id, c3.json.image.id] },
    });
    assert.equal(reorder.status, 200, reorder.text);
    const pub2 = await req("GET", "/gallery");
    assert.deepEqual(
      pub2.json.images.map((i) => i.id),
      [c2.json.image.id, c1.json.image.id]
    );

    // 7. PATCH metadata & hide c2
    const patched = await req("PATCH", `/admin/gallery/${c2.json.image.id}`, {
      headers: ownerHeaders,
      body: { isActive: false, caption: "Updated caption" },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.json.image.isActive, false);
    assert.equal(patched.json.image.caption, "Updated caption");

    const pub3 = await req("GET", "/gallery");
    assert.deepEqual(
      pub3.json.images.map((i) => i.id),
      [c1.json.image.id]
    );

    // 8. DELETE removes cleanly
    const del = await req("DELETE", `/admin/gallery/${c1.json.image.id}`, {
      headers: ownerHeaders,
    });
    assert.equal(del.status, 200);
    assert.equal(del.json.ok, true);

    const pub4 = await req("GET", "/gallery");
    assert.deepEqual(pub4.json.images, []);

    console.log("PASS: gallery.e2e.mjs (8/8 checks passed)");
  } finally {
    await migPool.query(`DELETE FROM public.gallery_images`).catch(() => {});
    await migPool.query(`DELETE FROM public.users WHERE id = ANY($1::text[])`, [[ownerId, staffId]]).catch(() => {});
    serverProc.kill("SIGTERM");
    await closePools();
  }
}

main().catch((err) => {
  console.error(err);
  serverProc.kill("SIGTERM");
  process.exit(1);
});
