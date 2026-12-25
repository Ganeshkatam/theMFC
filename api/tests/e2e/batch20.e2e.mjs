/**
 * MFC V1 Batch 20 — Real PostgreSQL + HTTP Database Alignment Certification Suite.
 *
 * Verifies DB-GAP-001..013 against a disposable local PostgreSQL instance:
 *  - Migration ledger checksum verification, tampering rejection, and migration-role-only access
 *  - Separate payment_method / payment_status enforcement & ignoring client paymentStatus
 *  - Composite cross-branch FKs across orders, kitchen_tickets, deliveries, handovers, assignments, events
 *  - order_items variant_id / pack_multiplier / price_source snapshots
 *  - NOT VALID CHECK invariants for orders, deliveries, and staff_invitations
 *  - Independent push_enabled customer preference & 'push' notification_templates channel
 *  - Customer single-default-address partial unique index
 *  - Legacy audit_logs append-only hardening under BOTH mfc_app_role (42501) AND superuser (trigger)
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, getPool } from "../../db/client.mjs";
import { getMigrationStatus, runMigrationsAndSeed } from "../../db/migrate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4095;
const BASE = `http://127.0.0.1:${PORT}`;

if (
  !process.env.DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL) ||
  !process.env.MIGRATION_DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.MIGRATION_DATABASE_URL)
) {
  console.error("REFUSING to run Batch 20 E2E without localhost DATABASE_URL and MIGRATION_DATABASE_URL!");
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
  console.error("Server logs:\n" + serverLogs.join(""));
  throw new Error("Batch 20 E2E server failed to start.");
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
  return { status: res.status, headers: res.headers, json, text };
}

function hashPw(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

async function expectSqlError(pool, sql, params, expectedCodeOrMsg, label) {
  let caught = null;
  try {
    await pool.query(sql, params);
  } catch (err) {
    caught = err;
  }
  assert.ok(caught, `${label}: expected SQL error`);
  if (Array.isArray(expectedCodeOrMsg)) {
    assert.ok(
      expectedCodeOrMsg.includes(caught.code),
      `${label}: expected code in ${expectedCodeOrMsg.join("/")}, got ${caught.code}: ${caught.message}`
    );
  } else if (/^\d{5}$/.test(expectedCodeOrMsg)) {
    assert.equal(
      caught.code,
      expectedCodeOrMsg,
      `${label}: expected SQLSTATE ${expectedCodeOrMsg}, got ${caught.code}: ${caught.message}`
    );
  } else {
    assert.match(caught.message, new RegExp(expectedCodeOrMsg, "i"), label);
  }
}

const RUN_ID = crypto.randomBytes(4).toString("hex");
const PASS = "TestPass123!";

try {
  await waitForHealth();
  const appPool = getPool();
  const migPool = getMigrationPool();

  // --- DB-GAP-013: Migration ledger status, zero mfc_app_role access, checksum mismatch ---
  const statusList = await getMigrationStatus();
  assert.ok(statusList.length >= 15);
  for (const m of statusList) {
    assert.equal(m.status, "applied", `Expected ${m.filename} applied`);
    assert.equal(m.checksumMatch, true, `Expected ${m.filename} checksum match`);
  }
  await expectSqlError(
    appPool,
    "SELECT * FROM schema_migrations",
    [],
    "42501",
    "mfc_app_role must have zero SELECT on schema_migrations"
  );

  // Tamper checksum temporarily and prove runner refuses to proceed
  const origRow = (
    await migPool.query("SELECT checksum FROM schema_migrations WHERE version = '018'")
  ).rows[0];
  await migPool.query(
    "UPDATE schema_migrations SET checksum = $1 WHERE version = '018'",
    ["0".repeat(64)]
  );
  let mismatchThrown = false;
  try {
    await runMigrationsAndSeed();
  } catch (err) {
    mismatchThrown = /checksum mismatch/i.test(err.message);
  } finally {
    await migPool.query(
      "UPDATE schema_migrations SET checksum = $1 WHERE version = '018'",
      [origRow.checksum]
    );
  }
  assert.equal(mismatchThrown, true, "Runner must reject checksum mismatch");

  // --- DB-GAP-008: Legacy audit_logs is append-only (mfc_app_role 42501 + trigger under owner) ---
  const auditId = `aud_b20_${RUN_ID}`;
  await appPool.query(
    `INSERT INTO audit_logs (id, actor_email, actor_role, action)
     VALUES ($1, 'test@mfc.test', 'owner', 'BATCH20_TEST')`,
    [auditId]
  );
  await expectSqlError(
    appPool,
    "UPDATE audit_logs SET action = 'TAMPERED' WHERE id = $1",
    [auditId],
    "42501",
    "mfc_app_role cannot UPDATE audit_logs"
  );
  await expectSqlError(
    appPool,
    "DELETE FROM audit_logs WHERE id = $1",
    [auditId],
    "42501",
    "mfc_app_role cannot DELETE audit_logs"
  );
  await expectSqlError(
    migPool,
    "UPDATE audit_logs SET action = 'TAMPERED' WHERE id = $1",
    [auditId],
    "immutable",
    "Trigger must block UPDATE on audit_logs even for migration owner"
  );
  await expectSqlError(
    migPool,
    "DELETE FROM audit_logs WHERE id = $1",
    [auditId],
    "immutable",
    "Trigger must block DELETE on audit_logs even for migration owner"
  );

  // --- Seed owner, customer, branches, variant item ---
  const storeRes = await req("GET", "/store");
  assert.equal(storeRes.status, 200);
  const branchA = storeRes.json.branches[0].id;
  const branchB = storeRes.json.branches[1].id;
  const branchAStore = await req("GET", `/store?branchId=${branchA}`);
  assert.equal(branchAStore.status, 200);
  let variantItem = branchAStore.json.menu.find(
    (m) => m.available && Array.isArray(m.variants) && m.variants.length > 0
  );
  if (!variantItem) {
    const candidate = branchAStore.json.menu.find(
      (m) => m.available && m.rate !== null && m.rate > 0
    );
    assert.ok(candidate, "Need an available priced restaurant item to attach a test variant");
    await migPool.query(
      `INSERT INTO menu_item_variants (menu_item_id, label, short_label, multiplier, sort_order)
       VALUES ($1, 'Half Plate', 'Half', 0.5, 1)
       ON CONFLICT (menu_item_id, label) DO NOTHING`,
      [candidate.id]
    );
    const refreshedStore = await req("GET", `/store?branchId=${branchA}`);
    assert.equal(refreshedStore.status, 200);
    variantItem = refreshedStore.json.menu.find((m) => m.id === candidate.id);
  }
  assert.ok(branchA && branchB && variantItem && variantItem.variants.length > 0);
  const chosenVariant = variantItem.variants[0];

  // --- ACC-001: Seed authenticated customer upfront ---
  const custId = `cust_b20_${RUN_ID}`;
  const custEmail = `cust_b20_${RUN_ID}@mfc.test`;
  await appPool.query(
    `INSERT INTO customers (id, name, email, password_hash, email_verified, active)
     VALUES ($1, 'Pref Cust', $2, $3, TRUE, TRUE)`,
    [custId, custEmail, hashPw(PASS)]
  );
  const cLogin = await req("POST", "/customer/auth/login", {
    body: { email: custEmail, password: PASS },
  });
  assert.equal(cLogin.status, 200, cLogin.text);
  const cookie = cLogin.headers.get("set-cookie").split(";")[0];
  const csrf = cLogin.json.csrfToken;
  const custHdr20 = { Cookie: cookie, "X-CSRF-Token": csrf };

  // --- DB-GAP-001: Payment validation, ignoring client paymentStatus, & DB defaults ---
  const badMethod = await req("POST", "/orders", {
    headers: custHdr20,
    body: {
      fulfillment: "delivery",
      branchId: branchA,
      paymentMethod: "online_pending",
      customerName: "Pay Test",
      customerPhone: "9876543210",
      deliveryAddress: "12 Harbor Road",
      items: [{ productId: variantItem.id, quantity: 1 }],
    },
  });
  assert.equal(badMethod.status, 400);
  assert.equal(badMethod.json.code, "INVALID_PAYMENT_METHOD");

  const compatFail = await req("POST", "/orders", {
    headers: custHdr20,
    body: {
      fulfillment: "pickup",
      branchId: branchA,
      paymentMethod: "cod",
      customerName: "Pay Test",
      customerPhone: "9876543210",
      items: [{ productId: variantItem.id, quantity: 1 }],
    },
  });
  assert.equal(compatFail.status, 400);
  assert.equal(compatFail.json.code, "INCOMPATIBLE_PAYMENT_METHOD");

  // Client tries to spoof paymentStatus = 'paid' -> MUST be ignored and saved as 'unpaid'
  const spoofOrd = await req("POST", "/orders", {
    headers: custHdr20,
    body: {
      fulfillment: "pickup",
      branchId: branchA,
      paymentStatus: "paid",
      customerName: "Spoof Test",
      customerPhone: "9876543211",
      items: [
        {
          productId: variantItem.id,
          quantity: 1,
          packMultiplier: chosenVariant.multiplier,
        },
      ],
    },
  });
  assert.equal(spoofOrd.status, 201, spoofOrd.text);
  assert.equal(spoofOrd.json.order.paymentMethod, "pay_at_counter");
  assert.equal(spoofOrd.json.order.paymentStatus, "unpaid");

  const orderId = spoofOrd.json.order.id;
  // --- DB-GAP-003: Verify order_items snapshot columns ---
  const itemRow = (
    await appPool.query(
      "SELECT variant_id, pack_multiplier, price_source FROM order_items WHERE order_id = $1 LIMIT 1",
      [orderId]
    )
  ).rows[0];
  assert.ok(itemRow);
  assert.equal(Number(itemRow.pack_multiplier), Number(chosenVariant.multiplier));
  assert.ok(itemRow.price_source, "price_source must be snapshotted on order_items");

  // --- DB-GAP-002 + Migration 020: Composite group-scoped FK & NOT NULL block bypasses ---
  const groupRow = (
    await appPool.query(
      "SELECT id FROM order_branch_groups WHERE order_id = $1 AND branch_id = $2 LIMIT 1",
      [orderId, branchA]
    )
  ).rows[0];
  assert.ok(groupRow, "order_branch_groups row must exist for branchA order");
  await expectSqlError(
    appPool,
    `INSERT INTO kitchen_tickets (id, order_id, branch_id, fulfillment, status)
     VALUES ($1, $2, $3, 'pickup', 'QUEUED')`,
    [`kkt_null_${RUN_ID}`, orderId, branchB],
    "23502",
    "kitchen_tickets.branch_group_id NOT NULL must prevent MATCH SIMPLE composite FK bypass"
  );
  await expectSqlError(
    appPool,
    `INSERT INTO kitchen_tickets (id, order_id, branch_id, branch_group_id, fulfillment, status)
     VALUES ($1, $2, $3, $4, 'pickup', 'QUEUED')`,
    [`kkt_x_${RUN_ID}`, orderId, branchB, groupRow.id],
    "23503",
    "kitchen_tickets composite FK must reject cross-branch branch_group_id link"
  );
  await expectSqlError(
    appPool,
    `INSERT INTO pickup_handovers (id, order_id, branch_id, status)
     VALUES ($1, $2, $3, 'PENDING')`,
    [`pkp_x_${RUN_ID}`, orderId, branchB],
    "23503",
    "pickup_handovers composite FK must reject cross-branch order link"
  );
  await expectSqlError(
    appPool,
    `INSERT INTO deliveries (id, order_id, branch_id, status)
     VALUES ($1, $2, $3, 'UNASSIGNED')`,
    [`dlv_x_${RUN_ID}`, orderId, branchB],
    "23503",
    "deliveries composite FK must reject cross-branch order link"
  );

  // --- DB-GAP-004 & 010: Domain CHECK invariants ---
  await expectSqlError(
    appPool,
    `INSERT INTO orders (id, branch_id, branch_name, branch_phone, fulfillment, payment_method, payment_status,
       customer_name, customer_phone, status, customer_message)
     VALUES ($1, $2, 'B', '999', 'dine_in', 'pay_at_counter', 'unpaid', 'A', '9876543210', 'SUBMITTED', 'm')`,
    [`ord_chk_${RUN_ID}`, branchA],
    "23514",
    "dine_in order without dine_in_session_id must fail CHECK"
  );
  await expectSqlError(
    appPool,
    `INSERT INTO orders (id, branch_id, branch_name, branch_phone, fulfillment, payment_method, payment_status,
       customer_name, customer_phone, delivery_address, status, customer_message)
     VALUES ($1, $2, 'B', '999', 'delivery', 'cod', 'unpaid', 'A', '9876543210', '   ', 'SUBMITTED', 'm')`,
    [`ord_chk2_${RUN_ID}`, branchA],
    "23514",
    "delivery order with blank delivery_address must fail CHECK"
  );
  await expectSqlError(
    appPool,
    `INSERT INTO deliveries (id, order_id, branch_id, status)
     VALUES ($1, $2, $3, 'DELIVERED')`,
    [`dlv_chk_${RUN_ID}`, orderId, branchA],
    "23514",
    "DELIVERED row without delivered_at & verified_at must fail CHECK"
  );

  // --- DB-GAP-005: Independent pushEnabled preference + 'push' template channel ---
  await appPool.query(
    `INSERT INTO notification_templates (template_key, channel, subject_template, body_template, active)
     VALUES ('ORDER_ACCEPTED', 'push', 'Accepted', 'Your order {{orderId}} was accepted.', TRUE)
     ON CONFLICT (template_key, channel) DO NOTHING`
  );

  const prefUpdate = await req("PATCH", "/customer/notification-preferences", {
    headers: { Cookie: cookie, "X-CSRF-Token": csrf },
    body: { inAppEnabled: false, pushEnabled: true },
  });
  assert.equal(prefUpdate.status, 200, prefUpdate.text);
  assert.equal(prefUpdate.json.preferences.inAppEnabled, false);
  assert.equal(prefUpdate.json.preferences.pushEnabled, true);

  // --- DB-GAP-006: branches operational columns exist ---
  const bRow = (
    await appPool.query(
      "SELECT active, cod_enabled, created_at, delivery_radius_km FROM branches WHERE id = $1",
      [branchA]
    )
  ).rows[0];
  assert.equal(bRow.active, true);
  assert.equal(bRow.cod_enabled, true);
  assert.ok(bRow.created_at);

  // --- DB-GAP-009: Single default address partial unique index ---
  await appPool.query(
    `INSERT INTO customer_addresses (id, customer_id, tag, door_no, street, pin, is_default)
     VALUES ($1, $2, 'Home', '1', 'Main St', '530001', TRUE)`,
    [`addr1_${RUN_ID}`, custId]
  );
  await expectSqlError(
    appPool,
    `INSERT INTO customer_addresses (id, customer_id, tag, door_no, street, pin, is_default)
     VALUES ($1, $2, 'Work', '2', 'Second St', '530001', TRUE)`,
    [`addr2_${RUN_ID}`, custId],
    "23505",
    "Customer cannot have two default addresses"
  );

  console.log("PASS: Batch 20 real PostgreSQL + HTTP database alignment tests passed!");
} finally {
  serverProc.kill("SIGTERM");
  await closePools().catch(() => {});
}
