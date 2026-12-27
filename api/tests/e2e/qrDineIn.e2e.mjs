/**
 * MFC V1 Phase 2 — QR Dine-In + Server Cart Live PostgreSQL E2E Suite.
 *
 * Tests against a real disposable local PostgreSQL instance under restricted `mfc_app_role`:
 *  1. Valid active V1 branch + active table + OPEN session resolves cleanly.
 *  2. Excluded branch (`pydibhimavaram`) table lookup returns 409 BRANCH_EXCLUDED_V1.
 *  3. Cross-branch table lookup (Branch A table queried via Branch B) returns 404 TABLE_NOT_FOUND.
 *  4. Inactive table & closed session cannot accept dine-in orders.
 *  5. Complete QR dine-in journey with authenticated PostgreSQL cart:
 *     add item to server cart -> validate QR table/session -> POST /orders (dine_in + useServerCart)
 *     -> verify persisted order row links table & session -> verify server cart cleared.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, getPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4100;
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = "http://localhost:3000";

if (
  !process.env.DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL) ||
  !process.env.MIGRATION_DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.MIGRATION_DATABASE_URL)
) {
  console.error("REFUSING to run qrDineIn E2E without localhost DATABASE_URL and MIGRATION_DATABASE_URL!");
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
  throw new Error("qrDineIn E2E server failed to start.");
}

async function req(method, urlPath, { body, headers = {}, ip = "10.50.1.10" } = {}) {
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

function cookiePair(res) {
  const raw = res.headers.getSetCookie?.() || [];
  return raw.map((c) => c.split(";")[0]).join("; ");
}

function hashPw(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

const RUN_ID = crypto.randomBytes(4).toString("hex");
const PASS = "QrPass123!";
const BRANCH_A = "thagarapuvalasa";
const BRANCH_B = "sangivalasa";
const EXCLUDED = "pydibhimavaram";

const migPool = getMigrationPool();
const appPool = getPool();

try {
  await waitForHealth();

  // Seed owner account
  const ownerEmail = `qr-owner-${RUN_ID}@example.test`;
  await migPool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
     VALUES ($1, 'QR Owner', $2, $3, 'owner', NULL, TRUE)`,
    [`usr_qr_own_${RUN_ID}`, ownerEmail, hashPw(PASS)]
  );
  const oLogin = await req("POST", "/auth/login", {
    body: { email: ownerEmail, password: PASS },
    ip: "10.50.1.11",
  });
  assert.equal(oLogin.status, 200, oLogin.text);
  const ownerHdr = { Cookie: cookiePair(oLogin), Origin: ORIGIN };

  // Create active table on Branch A, inactive table on Branch A, and table on excluded branch
  const tblActiveCode = `QA${RUN_ID.slice(0, 4).toUpperCase()}`;
  const tblInactiveCode = `QI${RUN_ID.slice(0, 4).toUpperCase()}`;
  const tblClosedCode = `QC${RUN_ID.slice(0, 4).toUpperCase()}`;
  const tblExcludedCode = `QX${RUN_ID.slice(0, 4).toUpperCase()}`;

  const tActive = await req("POST", `/admin/v1/branches/${BRANCH_A}/tables`, {
    body: { tableCode: tblActiveCode, label: "QR Active", capacity: 4, active: true, available: true },
    headers: ownerHdr,
  });
  assert.equal(tActive.status, 201, tActive.text);

  const tInactive = await req("POST", `/admin/v1/branches/${BRANCH_A}/tables`, {
    body: { tableCode: tblInactiveCode, label: "QR Inactive", capacity: 4, active: false, available: false },
    headers: ownerHdr,
  });
  assert.equal(tInactive.status, 201, tInactive.text);

  const tClosed = await req("POST", `/admin/v1/branches/${BRANCH_A}/tables`, {
    body: { tableCode: tblClosedCode, label: "QR Closed", capacity: 4, active: true, available: true },
    headers: ownerHdr,
  });
  assert.equal(tClosed.status, 201, tClosed.text);

  // Ensure legacy inactive excluded branch fixture exists so we verify runtime rejection
  await migPool.query(
    `INSERT INTO branches (
       id, slug, name, short_name, badge, address, pin,
       primary_phone, whatsapp_phone, secondary_phones,
       hours_summary, hours_detail, is_hours_verified,
       open_hour, open_minute, close_hour, close_minute,
       floors, ratings_summary, google_maps_query, active
     )
     VALUES (
       $1, $1, 'MFC Pydibhimavaram (Legacy Test)', 'Pydibhimavaram', 'Excluded',
       'Legacy Test Address', '532409', '9000000000', '9000000000', '[]'::jsonb,
       'Closed', 'Excluded from V1', FALSE, 9, 0, 21, 0,
       '[]'::jsonb, 'Test', 'Pydibhimavaram', FALSE
     )
     ON CONFLICT (id) DO NOTHING`,
    [EXCLUDED]
  );

  // Seed excluded branch table directly so we verify runtime rejection
  await migPool.query(
    `INSERT INTO dining_tables (id, branch_id, table_code, label, capacity, active, available)
     VALUES ($1, $2, $3, 'Excluded Table', 4, TRUE, TRUE)`,
    [`tbl_ex_${RUN_ID}`, EXCLUDED, tblExcludedCode]
  );

  // Open a session on the active table only
  const sessRes = await req("POST", `/admin/v1/branches/${BRANCH_A}/dine-in-sessions`, {
    body: { tableId: tActive.json.table.id, guestCount: 2 },
    headers: ownerHdr,
  });
  assert.equal(sessRes.status, 201, sessRes.text);
  const openSessionId = sessRes.json.session.id;

  // 1. Valid QR table resolves OPEN session
  const okLookup = await req("GET", `/branches/${BRANCH_A}/tables/${tblActiveCode}/session`);
  assert.equal(okLookup.status, 200, okLookup.text);
  assert.equal(okLookup.json.branchId, BRANCH_A);
  assert.equal(okLookup.json.tableId, tActive.json.table.id);
  assert.equal(okLookup.json.activeSession?.id, openSessionId);
  assert.equal(okLookup.json.activeSession?.status, "OPEN");
  console.log("  [PASS] 1. Valid V1 branch/table/OPEN session resolved");

  // 2. Excluded branch rejected with 409 BRANCH_EXCLUDED_V1
  const exLookup = await req("GET", `/branches/${EXCLUDED}/tables/${tblExcludedCode}/session`);
  assert.equal(exLookup.status, 409, exLookup.text);
  assert.equal(exLookup.json?.code, "BRANCH_EXCLUDED_V1");
  console.log("  [PASS] 2. Excluded branch table rejected (409 BRANCH_EXCLUDED_V1)");

  // 3. Cross-branch lookup rejected with 404 TABLE_NOT_FOUND
  const crossLookup = await req("GET", `/branches/${BRANCH_B}/tables/${tblActiveCode}/session`);
  assert.equal(crossLookup.status, 404, crossLookup.text);
  assert.equal(crossLookup.json?.code, "TABLE_NOT_FOUND");
  console.log("  [PASS] 3. Cross-branch table lookup rejected (404 TABLE_NOT_FOUND)");

  // 4. Register, verify & sign in customer
  const custEmail = `qr-cust-${RUN_ID}@example.test`;
  const reg = await req("POST", "/customer/auth/register", {
    body: { name: "QR Guest", email: custEmail, phone: "9876543210", password: PASS },
    headers: { Origin: ORIGIN },
    ip: "10.50.1.12",
  });
  assert.equal(reg.status, 201, reg.text);
  const custId = reg.json?.customer?.id || reg.json?.id;
  await migPool.query("UPDATE customers SET email_verified = TRUE WHERE id = $1", [custId]);
  const cLogin = await req("POST", "/customer/auth/login", {
    body: { email: custEmail, password: PASS },
    headers: { Origin: ORIGIN },
    ip: "10.50.1.12",
  });
  assert.equal(cLogin.status, 200, cLogin.text);
  const custHdr = {
    Cookie: cookiePair(cLogin),
    Origin: ORIGIN,
    "X-CSRF-Token": cLogin.json.csrfToken,
  };

  // Pick a priced available restaurant item
  const item = (
    await migPool.query(
      `SELECT id, rate FROM menu_items
       WHERE available = TRUE AND rate IS NOT NULL
         AND category_id IN ('biryani', 'curries', 'starters', 'kababs', 'fried-rice')
       ORDER BY id ASC LIMIT 1`
    )
  ).rows[0];

  // Add item to PostgreSQL cart
  const cartAdd = await req("POST", "/customer/cart/items", {
    body: { productId: item.id, quantity: 2, expectedVersion: 0 },
    headers: custHdr,
  });
  assert.equal(cartAdd.status, 200, cartAdd.text);

  // 4a. Inactive table order rejected
  const inactiveOrder = await req("POST", "/orders", {
    body: {
      branchId: BRANCH_A,
      fulfillment: "dine_in",
      paymentMethod: "pay_at_counter",
      dineInTableId: tInactive.json.table.id,
      dineInSessionId: openSessionId,
      customerName: "QR Guest",
      customerPhone: "9876543210",
      items: [{ productId: item.id, quantity: 2 }],
    },
    headers: { ...custHdr, "Idempotency-Key": `qr-inact-${RUN_ID}` },
  });
  assert.ok(inactiveOrder.status >= 400 && inactiveOrder.status < 500, `Expected 4xx for inactive table, got ${inactiveOrder.status}`);

  // 4b. Closed/no-session table order rejected
  const closedOrder = await req("POST", "/orders", {
    body: {
      branchId: BRANCH_A,
      fulfillment: "dine_in",
      paymentMethod: "pay_at_counter",
      dineInTableId: tClosed.json.table.id,
      customerName: "QR Guest",
      customerPhone: "9876543210",
      items: [{ productId: item.id, quantity: 2 }],
    },
    headers: { ...custHdr, "Idempotency-Key": `qr-closed-${RUN_ID}` },
  });
  assert.ok(closedOrder.status >= 400 && closedOrder.status < 500, `Expected 4xx for closed session, got ${closedOrder.status}`);
  console.log("  [PASS] 4. Inactive table and no-session dine-in orders rejected");

  // 5. Complete valid QR dine-in order using PostgreSQL cart -> clears cart
  const okOrder = await req("POST", "/orders", {
    body: {
      branchId: BRANCH_A,
      fulfillment: "dine_in",
      paymentMethod: "pay_at_counter",
      dineInTableId: tActive.json.table.id,
      dineInSessionId: openSessionId,
      useServerCart: true,
      customerName: "QR Guest",
      customerPhone: "9876543210",
      items: [{ productId: item.id, quantity: 2 }],
    },
    headers: { ...custHdr, "Idempotency-Key": `qr-ok-${RUN_ID}` },
  });
  assert.equal(okOrder.status, 201, okOrder.text);
  const orderRow = (
    await appPool.query(
      `SELECT o.branch_id, o.fulfillment, o.dine_in_session_id, o.payment_method, s.table_id
       FROM orders o
       JOIN dine_in_sessions s ON s.id = o.dine_in_session_id AND s.branch_id = o.branch_id
       WHERE o.id = $1`,
      [okOrder.json.order.id]
    )
  ).rows[0];
  assert.equal(orderRow.branch_id, BRANCH_A);
  assert.equal(orderRow.fulfillment, "dine_in");
  assert.equal(orderRow.table_id, tActive.json.table.id);
  assert.equal(orderRow.dine_in_session_id, openSessionId);
  assert.equal(orderRow.payment_method, "pay_at_counter");

  const cartAfter = await req("GET", "/customer/cart", { headers: custHdr });
  assert.equal(cartAfter.status, 200);
  assert.equal(cartAfter.json.cart.totalQuantity, 0);
  console.log("  [PASS] 5. Valid QR dine-in order persisted with table/session & cleared PostgreSQL cart");
  console.log("\nALL PHASE 2 QR DINE-IN E2E TESTS PASSED.");
} finally {
  serverProc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 300));
  await closePools();
}
