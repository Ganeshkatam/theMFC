/**
 * MFC V1 — Route-level Offer Deletion & Atomic Audit E2E Suite.
 *
 * Verifies against a real disposable local PostgreSQL database under restricted `mfc_app_role`:
 *  1. Unauthenticated DELETE /admin/offers/:id returns 401.
 *  2. Non-owner staff DELETE /admin/offers/:id returns 403 and leaves the offer intact.
 *  3. Owner DELETE /admin/offers/:id for an unknown offer returns 404 OFFER_NOT_FOUND.
 *  4. Owner DELETE /admin/offers/:id for an offer with redemption history returns 409
 *     OFFER_HAS_REDEMPTIONS and leaves both offer and audit_logs untouched.
 *  5. Owner DELETE /admin/offers/:id for an unredeemed offer returns 200, removes the offer,
 *     writes the OFFER_DELETED audit_logs row atomically, and updates GET /offers/active.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, getPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4102;
const BASE = `http://127.0.0.1:${PORT}`;
const RUN_TAG = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

if (
  !process.env.DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL) ||
  !process.env.MIGRATION_DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.MIGRATION_DATABASE_URL)
) {
  console.error("REFUSING to run offers E2E without localhost DATABASE_URL and MIGRATION_DATABASE_URL!");
  process.exit(1);
}

const serverEnv = {
  ...process.env,
  PORT: String(PORT),
  OUTBOX_WORKER_ENABLED: "false",
  RUN_MIGRATIONS_ON_STARTUP: "false",
  CORS_ORIGIN: "http://localhost:3000",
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
  throw new Error("offers E2E server failed to start.");
}

async function req(method, urlPath, { body, headers = {}, ip = "10.70.1.10" } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      "X-Forwarded-For": ip,
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, headers: res.headers, json, text };
}

try {
  await waitForHealth();
  const pool = getPool();
  const migPool = getMigrationPool();

  // Bootstrap or log in as owner
  let ownerEmail = "owner@mfc-test.local";
  let ownerToken = "";
  const setupRes = await req("POST", "/auth/setup-owner", {
    ip: "10.70.0.1",
    body: { name: "MFC Owner", email: ownerEmail, password: "OwnerPassword123!" },
  });
  if (setupRes.status === 201) {
    ownerToken = setupRes.json.token;
  } else {
    const ownerRow = await pool.query("SELECT email FROM users WHERE role = 'owner' LIMIT 1");
    ownerEmail = ownerRow.rows[0].email;
    const loginRes = await req("POST", "/auth/login", {
      ip: "10.70.0.2",
      body: { email: ownerEmail, password: "OwnerPassword123!" },
    });
    assert.equal(loginRes.status, 200, `Owner login failed: ${loginRes.text}`);
    ownerToken = loginRes.json.token;
  }
  const ownerAuth = { Authorization: `Bearer ${ownerToken}` };

  // Create branch_manager non-owner account for 403 assertion
  const bmEmail = `offer-bm-${RUN_TAG}@mfc-test.local`;
  const invRes = await req("POST", "/admin/v1/branches/thagarapuvalasa/staff-invitations", {
    headers: ownerAuth,
    body: { name: "Offer BM", email: bmEmail, role: "branch_manager" },
  });
  assert.equal(invRes.status, 201, `Staff invite failed: ${invRes.text}`);
  assert.equal(
    (
      await req("POST", "/auth/invitations/accept", {
        ip: "10.70.0.3",
        body: { token: invRes.json.invitationToken, password: "BmPassword123!" },
      })
    ).status,
    200
  );
  const bmLogin = await req("POST", "/auth/login", {
    ip: "10.70.0.4",
    body: { email: bmEmail, password: "BmPassword123!" },
  });
  assert.equal(bmLogin.status, 200);
  const bmAuth = { Authorization: `Bearer ${bmLogin.json.token}` };

  // Create an unredeemed active offer
  const createRes = await req("POST", "/admin/offers", {
    headers: ownerAuth,
    body: {
      title: `Delete Test ${RUN_TAG}`,
      discountType: "fixed_amount",
      discountValue: 50,
      scope: "cart",
      minOrderInr: 200,
      status: "active",
      startsAt: new Date(Date.now() - 60_000).toISOString(),
      endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
  });
  assert.equal(createRes.status, 201, `Create offer failed: ${createRes.text}`);
  const offerId = createRes.json.offer.id;

  // 1. Unauthenticated -> 401
  const unauthRes = await req("DELETE", `/admin/offers/${offerId}`);
  assert.equal(unauthRes.status, 401);

  // 2. Non-owner -> 403 and offer still present
  const forbiddenRes = await req("DELETE", `/admin/offers/${offerId}`, { headers: bmAuth });
  assert.equal(forbiddenRes.status, 403);
  const stillThere = await pool.query("SELECT id FROM offers WHERE id = $1", [offerId]);
  assert.equal(stillThere.rows.length, 1);

  // 3. Unknown offer -> 404 OFFER_NOT_FOUND
  const missingRes = await req("DELETE", `/admin/offers/ofr_missing_${RUN_TAG}`, { headers: ownerAuth });
  assert.equal(missingRes.status, 404);
  assert.equal(missingRes.json.code, "OFFER_NOT_FOUND");

  // 4. Offer with redemption history -> 409 OFFER_HAS_REDEMPTIONS, no audit row
  const redeemedCreate = await req("POST", "/admin/offers", {
    headers: ownerAuth,
    body: {
      title: `Redeemed Test ${RUN_TAG}`,
      discountType: "fixed_amount",
      discountValue: 40,
      scope: "cart",
      minOrderInr: 100,
      status: "active",
      startsAt: new Date(Date.now() - 60_000).toISOString(),
      endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
  });
  assert.equal(redeemedCreate.status, 201);
  const redeemedOfferId = redeemedCreate.json.offer.id;

  // Seed a minimal order + redemption row using migration pool (disposable CI DB)
  const testOrderId = `ord_offer_del_${RUN_TAG}`;
  await migPool.query(
    `INSERT INTO orders (
       id, branch_id, branch_name, branch_phone, fulfillment, status,
       customer_name, customer_phone, known_subtotal, discount_amount_inr, customer_message
     ) VALUES (
       $1, 'thagarapuvalasa', 'Thagarapuvalasa', '9876543210', 'pickup', 'SUBMITTED',
       'Offer Test Guest', '9876543210', 250, 40, 'Test order for offer delete guard'
     )`,
    [testOrderId]
  );
  await migPool.query(
    `INSERT INTO offer_redemptions (
       id, offer_id, order_id, discount_amount_inr, order_subtotal_inr, status
     ) VALUES ($1, $2, $3, 40, 250, 'applied')`,
    [`red_${RUN_TAG}`, redeemedOfferId, testOrderId]
  );

  const conflictRes = await req("DELETE", `/admin/offers/${redeemedOfferId}`, { headers: ownerAuth });
  assert.equal(conflictRes.status, 409, `Expected 409, got ${conflictRes.status}: ${conflictRes.text}`);
  assert.equal(conflictRes.json.code, "OFFER_HAS_REDEMPTIONS");
  const conflictAudit = await pool.query(
    "SELECT id FROM audit_logs WHERE action = 'OFFER_DELETED' AND target_id = $1",
    [redeemedOfferId]
  );
  assert.equal(conflictAudit.rows.length, 0);

  // 5. Unredeemed offer -> 200, deleted, atomic OFFER_DELETED audit row, absent from /offers
  const activeBefore = await req("GET", "/offers");
  assert.equal(activeBefore.status, 200);
  assert.ok(activeBefore.json.offers.some((o) => o.id === offerId));

  const delRes = await req("DELETE", `/admin/offers/${offerId}`, { headers: ownerAuth });
  assert.equal(delRes.status, 200, `Delete offer failed: ${delRes.text}`);
  assert.equal(delRes.json.deleted, true);
  assert.equal(delRes.json.id, offerId);

  const afterRow = await pool.query("SELECT id FROM offers WHERE id = $1", [offerId]);
  assert.equal(afterRow.rows.length, 0);

  const delAudit = await pool.query(
    "SELECT actor_email, actor_role, action, target_id, details FROM audit_logs WHERE action = 'OFFER_DELETED' AND target_id = $1",
    [offerId]
  );
  assert.equal(delAudit.rows.length, 1, "OFFER_DELETED audit row must be written atomically");
  assert.equal(delAudit.rows[0].actor_role, "owner");
  assert.equal(delAudit.rows[0].details, `Delete Test ${RUN_TAG}`);

  const activeAfter = await req("GET", "/offers");
  assert.equal(activeAfter.status, 200);
  assert.ok(!activeAfter.json.offers.some((o) => o.id === offerId), "Deleted offer must disappear from /offers");

  console.log("PASS: ALL OFFER DELETE HTTP & ATOMIC AUDIT E2E TESTS PASSED!");
} finally {
  serverProc.kill("SIGTERM");
  await closePools();
}
