/**
 * MFC V1 Batch 22 — Cross-App End-to-End Workflow Integration Suite.
 *
 * Runs the real HTTP API server under restricted `mfc_app_role` (no MIGRATION_DATABASE_URL
 * in server env) against a disposable localhost PostgreSQL instance and verifies all 8
 * operational workflows end-to-end:
 *   1. Branch operations (active, codEnabled, deliveryRadiusKm, branch price override)
 *      -> Customer storefront/catalogue/quote/checkout
 *   2. Customer ordering -> canonical payment_method/payment_status persistence (spoof ignored)
 *   3. Order acceptance & rejection (rejectionReason persisted & surfaced)
 *   4. Kitchen KDS (ticket creation, item snapshots, dine-in tableCode/tableLabel, READY)
 *   5. Pickup handover (pickup-queue payment fields, verification code, completion, replay)
 *   6. Delivery -> Rider -> Delivered (assignment, rider isolation, payment display, history)
 *   7. Dine-in QR lookup -> table session -> checkout -> kitchen -> close blocks new orders
 *   8. Outbox -> Notifications (independent emailEnabled, inAppEnabled, pushEnabled)
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, getPool } from "../../db/client.mjs";
import { dispatchCustomerPushForEvent, processOutboxBatch } from "../../lib/outboxWorker.mjs";
import { createNotificationDispatcher } from "../../lib/notificationProviders.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4096;
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = "http://localhost:3000";

if (
  !process.env.DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL) ||
  !process.env.MIGRATION_DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.MIGRATION_DATABASE_URL)
) {
  console.error("REFUSING to run Batch 22 E2E without localhost DATABASE_URL and MIGRATION_DATABASE_URL!");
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
  console.error("Server logs:\n" + serverLogs.join(""));
  throw new Error("Batch 22 E2E server failed to start.");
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
const PASS = "Batch22Pass123!";
const BRANCH = "thagarapuvalasa";

try {
  await waitForHealth();
  const migPool = getMigrationPool();
  const appPool = getPool();

  // Read seeded branch coordinates & one available product with known rate
  const branchRow = (
    await migPool.query(
      "SELECT id, latitude, longitude, pin FROM branches WHERE id = $1 LIMIT 1",
      [BRANCH]
    )
  ).rows[0];
  assert.ok(branchRow, "Seeded branch must exist");
  const bLat = Number(branchRow.latitude ?? 17.9265);
  const bLng = Number(branchRow.longitude ?? 83.4275);
  const origBranchState = (
    await migPool.query(
      "SELECT active, cod_enabled, delivery_radius_km, latitude, longitude FROM branches WHERE id = $1",
      [BRANCH]
    )
  ).rows[0];

  // Ensure branch has coords for geo/COD testing
  if (origBranchState.latitude == null || origBranchState.longitude == null) {
    await migPool.query(
      "UPDATE branches SET latitude = $2, longitude = $3 WHERE id = $1",
      [BRANCH, bLat, bLng]
    );
  }

  const productRow = (
    await migPool.query(
      "SELECT id, name, rate FROM menu_items WHERE available = TRUE AND rate IS NOT NULL ORDER BY id ASC LIMIT 1"
    )
  ).rows[0];
  assert.ok(productRow, "At least one priced available menu item is required");
  const overrideRate = Number(productRow.rate) + 55;

  // Ensure global fulfillmentRules allow delivery/COD testing
  const settingsRow = (
    await migPool.query("SELECT data FROM brand_settings WHERE id = 'default'")
  ).rows[0];
  const origSettings = settingsRow?.data ?? {};
  const nextSettings = {
    ...origSettings,
    fulfillmentRules: {
      ...(origSettings.fulfillmentRules || {}),
      maxDeliveryRadiusKm: 10,
      maxPickupRadiusKm: 25,
      maxCodRadiusKm: 5,
    },
  };
  await migPool.query("UPDATE brand_settings SET data = $1::jsonb WHERE id = 'default'", [
    JSON.stringify(nextSettings),
  ]);

  // Seed owner, kitchen_staff, order_handover_staff, customer
  const ownerId = `usr_b22_own_${RUN_ID}`;
  const ownerEmail = `b22_owner_${RUN_ID}@mfc.test`;
  const kitchenId = `usr_b22_kit_${RUN_ID}`;
  const kitchenEmail = `b22_kitchen_${RUN_ID}@mfc.test`;
  const handoverId = `usr_b22_hnd_${RUN_ID}`;
  const handoverEmail = `b22_handover_${RUN_ID}@mfc.test`;
  const pwHash = hashPw(PASS);

  await migPool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
     VALUES ($1,'B22 Owner',$2,$4,'owner',NULL,TRUE),
            ($3,'B22 Kitchen',$5,$4,'manager',$6,TRUE),
            ($7,'B22 Handover',$8,$4,'manager',$6,TRUE)`,
    [ownerId, ownerEmail, kitchenId, pwHash, kitchenEmail, BRANCH, handoverId, handoverEmail]
  );
  await migPool.query(
    `INSERT INTO staff_branch_memberships (id, user_id, branch_id, role, status)
     VALUES ($1,$2,$5,'kitchen_staff','active'),
            ($3,$4,$5,'order_handover_staff','active')`,
    [`mem_b22k_${RUN_ID}`, kitchenId, `mem_b22h_${RUN_ID}`, handoverId, BRANCH]
  );

  // Login staff
  const ownerLogin = await req("POST", "/auth/login", { body: { email: ownerEmail, password: PASS } });
  assert.equal(ownerLogin.status, 200);
  const ownerHdr = { Authorization: `Bearer ${ownerLogin.json.token}` };

  const kitchenLogin = await req("POST", "/auth/login", { body: { email: kitchenEmail, password: PASS } });
  assert.equal(kitchenLogin.status, 200);
  const kitchenHdr = { Authorization: `Bearer ${kitchenLogin.json.token}` };

  const handoverLogin = await req("POST", "/auth/login", { body: { email: handoverEmail, password: PASS } });
  assert.equal(handoverLogin.status, 200);
  const handoverHdr = { Authorization: `Bearer ${handoverLogin.json.token}` };

  // Register, verify email, & login customer
  const custEmail = `b22_cust_${RUN_ID}@mfc.test`;
  const regRes = await req("POST", "/customer/auth/register", {
    headers: { Origin: ORIGIN },
    body: { name: "Batch22 Customer", email: custEmail, phone: "9876543210", password: PASS },
  });
  assert.equal(regRes.status, 201, `register failed: ${regRes.text}`);
  const custId = regRes.json.customer.id;
  if (regRes.json.verificationToken) {
    const vRes = await req("POST", "/customer/auth/verify-email", {
      headers: { Origin: ORIGIN },
      body: { token: regRes.json.verificationToken },
    });
    assert.equal(vRes.status, 200, `verify-email failed: ${vRes.text}`);
  } else {
    await migPool.query("UPDATE customers SET email_verified = TRUE WHERE id = $1", [custId]);
  }
  const cLogin = await req("POST", "/customer/auth/login", {
    headers: { Origin: ORIGIN },
    body: { email: custEmail, password: PASS },
  });
  assert.equal(cLogin.status, 200, `customer login failed: ${cLogin.text}`);
  const custCookie = cookiePair(cLogin);
  const custCsrf = cLogin.json.csrfToken;
  const custHdr = { Cookie: custCookie, "X-CSRF-Token": custCsrf, Origin: ORIGIN };

  // Register a dummy push token for customer so push dispatch exercises real DB lookup
  const dummyPushToken = `fcm_b22_token_${RUN_ID}_0123456789abcdef`;
  const pushRegRes = await req("POST", "/customer/me/push-token", {
    headers: custHdr,
    body: { token: dummyPushToken, platform: "web" },
  });
  assert.ok([200, 201].includes(pushRegRes.status), `push token reg failed: ${pushRegRes.status} ${pushRegRes.text}`);

  try {
    // =========================================================================
    // WORKFLOW 1: Branch operations -> Customer catalogue & checkout enforcement
    // =========================================================================
    // 1a. Disable COD on branch -> checkout with COD rejected with 409
    const disableCodRes = await req("PATCH", "/branches", {
      headers: ownerHdr,
      body: { id: BRANCH, codEnabled: false },
    });
    assert.equal(disableCodRes.status, 200, disableCodRes.text);
    assert.equal(disableCodRes.json.branch.codEnabled, false);

    const storeCheck1 = await req("GET", `/store?branchId=${BRANCH}`);
    assert.equal(storeCheck1.status, 200);
    const branchFromStore = storeCheck1.json.branches.find((b) => b.id === BRANCH);
    assert.equal(branchFromStore.codEnabled, false);

    const codBlocked = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "delivery",
        paymentMethod: "cod",
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        deliveryAddress: "123 Near MFC Street, Visakhapatnam",
        location: { lat: bLat + 0.002, lng: bLng + 0.002, source: "geolocation" },
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(codBlocked.status, 409, `COD disabled must reject order: ${codBlocked.text}`);
    assert.match(codBlocked.json.error, /disabled/i);

    // 1b. Re-enable COD, tighten branch deliveryRadiusKm to 1 km -> 2 km delivery rejected
    const tightRadiusRes = await req("PATCH", "/branches", {
      headers: ownerHdr,
      body: { id: BRANCH, codEnabled: true, deliveryRadiusKm: 1 },
    });
    assert.equal(tightRadiusRes.status, 200);
    assert.equal(tightRadiusRes.json.branch.deliveryRadiusKm, 1);

    const radiusBlocked = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "delivery",
        paymentMethod: "cod",
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        deliveryAddress: "456 Far Street, Visakhapatnam",
        location: { lat: bLat + 0.02, lng: bLng, source: "geolocation" }, // ~2.2 km away
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(radiusBlocked.status, 409, `Branch radius must reject distant COD: ${radiusBlocked.text}`);
    assert.match(radiusBlocked.json.error, /1 km/);

    // 1c. Deactivate branch -> quote & order rejected with BRANCH_INACTIVE
    const deactRes = await req("PATCH", "/branches", {
      headers: ownerHdr,
      body: { id: BRANCH, active: false },
    });
    assert.equal(deactRes.status, 200);
    assert.equal(deactRes.json.branch.active, false);

    const inactiveQuote = await req("POST", "/orders/quote", {
      body: {
        branchId: BRANCH,
        fulfillment: "pickup",
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(inactiveQuote.status, 409);
    assert.equal(inactiveQuote.json.code, "BRANCH_INACTIVE");

    const inactiveOrder = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "pickup",
        paymentMethod: "pay_at_counter",
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(inactiveOrder.status, 409);
    assert.equal(inactiveOrder.json.code, "BRANCH_INACTIVE");

    // Restore branch operational flags
    await req("PATCH", "/branches", {
      headers: ownerHdr,
      body: { id: BRANCH, active: true, codEnabled: true, deliveryRadiusKm: null },
    });

    // 1d. Branch price override reflects in storefront menu & quote
    const ovrRes = await req("PATCH", `/admin/v1/branches/${BRANCH}/catalogue/items/${productRow.id}`, {
      headers: ownerHdr,
      body: { overrideRate, available: true, reason: "Batch22 override check" },
    });
    assert.equal(ovrRes.status, 200, ovrRes.text);

    const menuRes = await req("GET", `/menu?branchId=${BRANCH}`);
    assert.equal(menuRes.status, 200);
    const branchedItem = menuRes.json.items.find((m) => m.id === productRow.id);
    assert.equal(branchedItem.rate, overrideRate);

    // =========================================================================
    // WORKFLOW 2 & 3: Customer ordering + Payment validation + Admin reject/accept
    // =========================================================================
    const badPay1 = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "pickup",
        paymentMethod: "online_pending",
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(badPay1.status, 400);
    assert.equal(badPay1.json.code, "INVALID_PAYMENT_METHOD");

    const badPay2 = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "pickup",
        paymentMethod: "cod",
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(badPay2.status, 400);
    assert.equal(badPay2.json.code, "INCOMPATIBLE_PAYMENT_METHOD");

    // Pickup order with spoofed paymentStatus: "paid" (must be persisted as "unpaid")
    const pickupOrderRes = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "pickup",
        paymentMethod: "pay_at_counter",
        paymentStatus: "paid",
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        items: [{ productId: productRow.id, quantity: 2 }],
      },
    });
    assert.equal(pickupOrderRes.status, 201, pickupOrderRes.text);
    const pickupOrderId = pickupOrderRes.json.order.id;
    assert.equal(pickupOrderRes.json.order.paymentMethod, "pay_at_counter");
    assert.equal(pickupOrderRes.json.order.paymentStatus, "unpaid");
    assert.equal(pickupOrderRes.json.order.knownSubtotal, overrideRate * 2);

    // Reject a separate order and confirm rejectionReason surfaces on customer & admin reads
    const rejOrderRes = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "pickup",
        paymentMethod: "pay_at_counter",
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(rejOrderRes.status, 201);
    const rejOrderId = rejOrderRes.json.order.id;
    const rejectRes = await req("PATCH", `/admin/orders/${rejOrderId}/status`, {
      headers: ownerHdr,
      body: { status: "REJECTED", expectedStatus: "SUBMITTED", reason: "Item out of stock" },
    });
    assert.equal(rejectRes.status, 200, rejectRes.text);
    assert.equal(rejectRes.json.order.status, "REJECTED");
    assert.equal(rejectRes.json.order.rejectionReason, "Item out of stock");

    const custRejRead = await req("GET", `/orders/${rejOrderId}`, { headers: { Cookie: custCookie } });
    assert.equal(custRejRead.status, 200);
    assert.equal(custRejRead.json.order.rejectionReason, "Item out of stock");

    // Accept pickup order
    const accPickupRes = await req("PATCH", `/admin/orders/${pickupOrderId}/status`, {
      headers: ownerHdr,
      body: { status: "ACCEPTED", expectedStatus: "SUBMITTED" },
    });
    assert.equal(accPickupRes.status, 200, accPickupRes.text);

    // =========================================================================
    // WORKFLOW 7 & 4: Dine-in QR -> Session -> Checkout -> Kitchen table context -> Ready
    // =========================================================================
    const tblCode = `B22-${RUN_ID.slice(0, 4).toUpperCase()}`;
    const tblRes = await req("POST", `/admin/v1/branches/${BRANCH}/tables`, {
      headers: ownerHdr,
      body: { tableCode: tblCode, label: "Batch22 Window", capacity: 4 },
    });
    assert.equal(tblRes.status, 201, tblRes.text);
    const tableId = tblRes.json.table.id;

    const openSesRes = await req("POST", `/admin/v1/branches/${BRANCH}/dine-in-sessions`, {
      headers: ownerHdr,
      body: { tableId, guestCount: 2 },
    });
    assert.equal(openSesRes.status, 201, openSesRes.text);
    const sessionId = openSesRes.json.session.id;

    const qrLookup = await req("GET", `/branches/${BRANCH}/tables/${tblCode}/session`);
    assert.equal(qrLookup.status, 200, qrLookup.text);
    assert.equal(qrLookup.json.activeSession.id, sessionId);
    assert.equal("customerId" in qrLookup.json.activeSession, false);

    const dineOrderRes = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "dine_in",
        tableId,
        dineInSessionId: sessionId,
        paymentMethod: "pay_at_counter",
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(dineOrderRes.status, 201, dineOrderRes.text);
    const dineOrderId = dineOrderRes.json.order.id;
    assert.equal(dineOrderRes.json.order.paymentMethod, "pay_at_counter");
    assert.equal(dineOrderRes.json.order.paymentStatus, "unpaid");

    const accDineRes = await req("PATCH", `/admin/orders/${dineOrderId}/status`, {
      headers: ownerHdr,
      body: { status: "ACCEPTED", expectedStatus: "SUBMITTED" },
    });
    assert.equal(accDineRes.status, 200);

    // Kitchen KDS lists both tickets; dine-in ticket MUST carry tableCode & tableLabel
    const kTicketsRes = await req("GET", `/admin/v1/branches/${BRANCH}/kitchen/tickets`, {
      headers: kitchenHdr,
    });
    assert.equal(kTicketsRes.status, 200, kTicketsRes.text);
    const dineTicket = kTicketsRes.json.tickets.find((t) => t.orderId === dineOrderId);
    const pickupTicket = kTicketsRes.json.tickets.find((t) => t.orderId === pickupOrderId);
    assert.ok(dineTicket, "Dine-in kitchen ticket must exist");
    assert.equal(dineTicket.fulfillment, "dine_in");
    assert.equal(dineTicket.tableCode, tblCode);
    assert.equal(dineTicket.tableLabel, "Batch22 Window");
    assert.equal(dineTicket.items.length, 1);
    assert.ok(pickupTicket, "Pickup kitchen ticket must exist");

    // Advance pickup ticket QUEUED -> IN_PREPARATION -> READY
    for (const [from, to] of [["QUEUED", "IN_PREPARATION"], ["IN_PREPARATION", "READY"]]) {
      const tr = await req("POST", `/admin/v1/branches/${BRANCH}/kitchen/tickets/${pickupTicket.id}/transition`, {
        headers: kitchenHdr,
        body: { status: to, expectedStatus: from },
      });
      assert.equal(tr.status, 200, tr.text);
      assert.equal(tr.json.ticket.status, to);
    }

    // Close dine-in session -> subsequent order against closed session MUST fail
    const closeSesRes = await req("POST", `/admin/v1/branches/${BRANCH}/dine-in-sessions/${sessionId}/close`, {
      headers: ownerHdr,
      body: {},
    });
    assert.equal(closeSesRes.status, 200, closeSesRes.text);

    const closedOrder = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "dine_in",
        tableId,
        dineInSessionId: sessionId,
        paymentMethod: "pay_at_counter",
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(closedOrder.status, 409, `Closed session must reject order: ${closedOrder.text}`);

    // =========================================================================
    // WORKFLOW 5: Pickup Ready Queue (payment fields) -> Code Handover -> Replay Blocked
    // =========================================================================
    const pqRes = await req("GET", `/admin/v1/branches/${BRANCH}/pickup-queue`, {
      headers: handoverHdr,
    });
    assert.equal(pqRes.status, 200, pqRes.text);
    const pqEntry = pqRes.json.queue.find((q) => q.orderId === pickupOrderId);
    assert.ok(pqEntry, "Ready pickup order must appear in pickup queue");
    assert.equal(pqEntry.paymentMethod, "pay_at_counter");
    assert.equal(pqEntry.paymentStatus, "unpaid");
    assert.equal(pqEntry.knownSubtotal, overrideRate * 2);

    // Batch 22B: Counter cash collection authorization, audit trail, immutability, & duplicate protection
    const kitchenPayDeny = await req(
      "POST",
      `/admin/v1/branches/${BRANCH}/orders/${pickupOrderId}/payment/collect`,
      { headers: kitchenHdr, body: { amountInr: overrideRate * 2 } }
    );
    assert.equal(kitchenPayDeny.status, 403, "kitchen_staff must NOT collect payments");

    // Underpayment & overpayment MUST be rejected without mutating payment_status
    const underPay = await req(
      "POST",
      `/admin/v1/branches/${BRANCH}/orders/${pickupOrderId}/payment/collect`,
      { headers: handoverHdr, body: { amountInr: overrideRate * 2 - 1 } }
    );
    assert.equal(underPay.status, 400);
    assert.equal(underPay.json.code, "UNDERPAYMENT_NOT_ALLOWED");

    const overPay = await req(
      "POST",
      `/admin/v1/branches/${BRANCH}/orders/${pickupOrderId}/payment/collect`,
      { headers: handoverHdr, body: { amountInr: overrideRate * 2 + 1 } }
    );
    assert.equal(overPay.status, 400);
    assert.equal(overPay.json.code, "OVERPAYMENT_NOT_ALLOWED");

    // Unlisted-rate / null-subtotal order MUST be rejected even if client passes knownSubtotal
    await migPool.query("UPDATE orders SET has_unlisted_rates = TRUE WHERE id = $1", [pickupOrderId]);
    const unlistedDeny = await req(
      "POST",
      `/admin/v1/branches/${BRANCH}/orders/${pickupOrderId}/payment/collect`,
      { headers: handoverHdr, body: { amountInr: overrideRate * 2 } }
    );
    assert.equal(unlistedDeny.status, 409);
    assert.equal(unlistedDeny.json.code, "UNRESOLVED_ORDER_PRICING");
    await migPool.query("UPDATE orders SET has_unlisted_rates = FALSE WHERE id = $1", [pickupOrderId]);

    // Zero-total order MUST be rejected
    const zeroOrderId = `MFCZERO_${RUN_ID}`;
    await migPool.query(
      `INSERT INTO orders (id, branch_id, branch_name, branch_phone, fulfillment, payment_method, payment_status,
                           customer_name, customer_phone, known_subtotal, has_unlisted_rates, status, customer_message)
       VALUES ($1,$2,'MFC','9999999999','pickup','pay_at_counter','unpaid','Zero','9876543210',0,FALSE,'ACCEPTED','Accepted')`,
      [zeroOrderId, BRANCH]
    );
    const zeroDeny = await req(
      "POST",
      `/admin/v1/branches/${BRANCH}/orders/${zeroOrderId}/payment/collect`,
      { headers: handoverHdr, body: {} }
    );
    assert.equal(zeroDeny.status, 409);
    assert.equal(zeroDeny.json.code, "INVALID_PAYABLE_TOTAL");

    // Omit amountInr so server derives authoritative total itself
    const payPickupOk = await req(
      "POST",
      `/admin/v1/branches/${BRANCH}/orders/${pickupOrderId}/payment/collect`,
      { headers: handoverHdr, body: { note: "Cash received at counter" } }
    );
    assert.equal(payPickupOk.status, 200, payPickupOk.text);
    assert.equal(payPickupOk.json.paymentStatus, "paid");
    assert.equal(payPickupOk.json.amountInr, overrideRate * 2);
    assert.ok(payPickupOk.json.paidAt);

    // Duplicate collection rejected
    const payPickupDup = await req(
      "POST",
      `/admin/v1/branches/${BRANCH}/orders/${pickupOrderId}/payment/collect`,
      { headers: ownerHdr, body: { amountInr: overrideRate * 2 } }
    );
    assert.equal(payPickupDup.status, 409);
    assert.equal(payPickupDup.json.code, "PAYMENT_ALREADY_COLLECTED");

    // payment_events audit entry recorded & immutable even under owner role
    const pevRes = await req(
      "GET",
      `/admin/v1/branches/${BRANCH}/orders/${pickupOrderId}/payment-events`,
      { headers: ownerHdr }
    );
    assert.equal(pevRes.status, 200);
    assert.equal(pevRes.json.events.length, 1);
    assert.equal(pevRes.json.events[0].actorType, "staff");
    assert.equal(pevRes.json.events[0].toStatus, "paid");

    let mutBlocked = false;
    try {
      await migPool.query("UPDATE payment_events SET amount_inr = 0 WHERE id = $1", [
        pevRes.json.events[0].id,
      ]);
    } catch (e) {
      mutBlocked = /immutable/i.test(e.message);
    }
    assert.equal(mutBlocked, true, "payment_events must be immutable via trigger");

    const pCodeRes = await req("POST", `/orders/${pickupOrderId}/verification-code`, {
      headers: custHdr,
    });
    assert.equal(pCodeRes.status, 200, pCodeRes.text);
    const pCode = pCodeRes.json.code;

    const hndRes = await req("POST", `/admin/v1/branches/${BRANCH}/pickup/${pickupOrderId}/handover`, {
      headers: handoverHdr,
      body: { verificationCode: pCode },
    });
    assert.equal(hndRes.status, 200, hndRes.text);

    const hndReplay = await req("POST", `/admin/v1/branches/${BRANCH}/pickup/${pickupOrderId}/handover`, {
      headers: handoverHdr,
      body: { verificationCode: pCode },
    });
    assert.equal(hndReplay.status, 409, "Replayed pickup handover must be rejected");

    // =========================================================================
    // WORKFLOW 6: Delivery -> Rider Assignment & Isolation -> Delivered + Payment Display
    // =========================================================================
    const delOrderRes = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH,
        fulfillment: "delivery",
        paymentMethod: "cod",
        paymentStatus: "paid", // spoofed — must stay unpaid
        customerName: "Batch22 Customer",
        customerPhone: "9876543210",
        deliveryAddress: "789 Verified Delivery Ln, Visakhapatnam",
        location: { lat: bLat + 0.002, lng: bLng + 0.002, source: "geolocation" },
        items: [{ productId: productRow.id, quantity: 1 }],
      },
    });
    assert.equal(delOrderRes.status, 201, delOrderRes.text);
    const delOrderId = delOrderRes.json.order.id;
    assert.equal(delOrderRes.json.order.paymentMethod, "cod");
    assert.equal(delOrderRes.json.order.paymentStatus, "unpaid");

    await req("PATCH", `/admin/orders/${delOrderId}/status`, {
      headers: ownerHdr,
      body: { status: "ACCEPTED", expectedStatus: "SUBMITTED" },
    });

    const riderARes = await req("POST", `/admin/v1/branches/${BRANCH}/riders`, {
      headers: ownerHdr,
      body: { name: "Rider A", email: `b22_ra_${RUN_ID}@mfc.test`, phone: "9000011111", password: PASS },
    });
    assert.equal(riderARes.status, 201, riderARes.text);
    const riderAId = riderARes.json.rider.id;

    const riderBRes = await req("POST", `/admin/v1/branches/${BRANCH}/riders`, {
      headers: ownerHdr,
      body: { name: "Rider B", email: `b22_rb_${RUN_ID}@mfc.test`, phone: "9000022222", password: PASS },
    });
    assert.equal(riderBRes.status, 201, riderBRes.text);

    const raLogin = await req("POST", "/rider/auth/login", {
      body: { email: `b22_ra_${RUN_ID}@mfc.test`, password: PASS },
    });
    assert.equal(raLogin.status, 200);
    const raHdr = { Authorization: `Bearer ${raLogin.json.token}` };
    await req("PATCH", "/rider/me/availability", { headers: raHdr, body: { available: true } });

    const rbLogin = await req("POST", "/rider/auth/login", {
      body: { email: `b22_rb_${RUN_ID}@mfc.test`, password: PASS },
    });
    assert.equal(rbLogin.status, 200);
    const rbHdr = { Authorization: `Bearer ${rbLogin.json.token}` };

    const admDlvRes = await req("GET", `/admin/v1/branches/${BRANCH}/deliveries`, { headers: ownerHdr });
    assert.equal(admDlvRes.status, 200);
    const admDlv = admDlvRes.json.deliveries.find((d) => d.orderId === delOrderId);
    assert.ok(admDlv);
    assert.equal(admDlv.paymentMethod, "cod");
    assert.equal(admDlv.paymentStatus, "unpaid");

    const assignRes = await req("POST", `/admin/v1/branches/${BRANCH}/deliveries/${admDlv.id}/assign`, {
      headers: ownerHdr,
      body: { riderId: riderAId },
    });
    assert.equal(assignRes.status, 200, assignRes.text);

    // Cross-rider isolation
    const rbList = await req("GET", "/rider/deliveries", { headers: rbHdr });
    assert.equal(rbList.status, 200);
    assert.equal(rbList.json.deliveries.some((d) => d.id === admDlv.id), false);
    const rbAct = await req("POST", `/rider/deliveries/${admDlv.id}/accept`, {
      headers: rbHdr,
      body: { expectedStatus: "ASSIGNED" },
    });
    assert.ok([403, 404].includes(rbAct.status), `Rider B must be denied: ${rbAct.status}`);

    // Rider A sees canonical payment fields and completes lifecycle
    const raList1 = await req("GET", "/rider/deliveries", { headers: raHdr });
    const raDlv = raList1.json.deliveries.find((d) => d.id === admDlv.id);
    assert.ok(raDlv);
    assert.equal(raDlv.paymentMethod, "cod");
    assert.equal(raDlv.paymentStatus, "unpaid");
    assert.equal(raDlv.knownSubtotal, overrideRate);

    assert.equal((await req("POST", `/rider/deliveries/${admDlv.id}/accept`, {
      headers: raHdr,
      body: { expectedStatus: "ASSIGNED" },
    })).status, 200);

    // Batch 22B: COD collection blocked before pickup, blocked for staff & other riders
    const staffCodDeny = await req(
      "POST",
      `/admin/v1/branches/${BRANCH}/orders/${delOrderId}/payment/collect`,
      { headers: ownerHdr, body: { amountInr: overrideRate } }
    );
    assert.equal(staffCodDeny.status, 403);
    assert.equal(staffCodDeny.json.code, "PAYMENT_METHOD_ROLE_MISMATCH");

    const prePickupCodDeny = await req("POST", `/rider/deliveries/${admDlv.id}/payment/collect`, {
      headers: raHdr,
      body: { amountInr: overrideRate },
    });
    assert.equal(prePickupCodDeny.status, 409);
    assert.equal(prePickupCodDeny.json.code, "DELIVERY_NOT_READY_FOR_COLLECTION");

    const rbCodDeny = await req("POST", `/rider/deliveries/${admDlv.id}/payment/collect`, {
      headers: rbHdr,
      body: { amountInr: overrideRate },
    });
    assert.equal(rbCodDeny.status, 403);

    assert.equal((await req("POST", `/rider/deliveries/${admDlv.id}/pickup`, {
      headers: raHdr,
      body: { expectedStatus: "ACCEPTED" },
    })).status, 200);

    // Concurrent double COD collection: exactly one 200 and one 409
    const [cod1, cod2] = await Promise.all([
      req("POST", `/rider/deliveries/${admDlv.id}/payment/collect`, {
        headers: raHdr,
        body: { amountInr: overrideRate, note: "Doorstep cash" },
      }),
      req("POST", `/rider/deliveries/${admDlv.id}/payment/collect`, {
        headers: raHdr,
        body: { amountInr: overrideRate, note: "Duplicate attempt" },
      }),
    ]);
    const codStatuses = [cod1.status, cod2.status].sort();
    assert.deepEqual(codStatuses, [200, 409], `Expected [200, 409], got ${JSON.stringify(codStatuses)}`);

    const dCodeRes = await req("POST", `/orders/${delOrderId}/verification-code`, { headers: custHdr });
    assert.equal(dCodeRes.status, 200);
    const dCode = dCodeRes.json.code;

    assert.equal((await req("POST", `/rider/deliveries/${admDlv.id}/deliver`, {
      headers: raHdr,
      body: { expectedStatus: "PICKED_UP", verificationCode: dCode },
    })).status, 200);

    // Delivered order stays visible in history with verified flag & paid status
    const raList2 = await req("GET", "/rider/deliveries", { headers: raHdr });
    const delivered = raList2.json.deliveries.find((d) => d.id === admDlv.id);
    assert.ok(delivered);
    assert.equal(delivered.status, "DELIVERED");
    assert.equal(delivered.isVerified, true);
    assert.equal(delivered.paymentMethod, "cod");
    assert.equal(delivered.paymentStatus, "paid");
    assert.equal(delivered.paymentCollectedAmountInr, overrideRate);
    assert.ok(delivered.paidAt);

    // Customer tracking shows paidAt/paid status without leaking collector email/id
    const custPaidView = await req("GET", `/orders/${delOrderId}`, { headers: { Cookie: custCookie } });
    assert.equal(custPaidView.status, 200);
    assert.equal(custPaidView.json.order.paymentStatus, "paid");
    assert.ok(custPaidView.json.order.paidAt);
    assert.equal("paymentCollectedByEmail" in custPaidView.json.order, false);
    assert.equal("paymentCollectedById" in custPaidView.json.order, false);

    // =========================================================================
    // WORKFLOW 8: Outbox -> Independent email / inApp / push preferences
    // =========================================================================
    const sentPush = [];
    const sentEmail = [];
    const mockDispatcher = createNotificationDispatcher({
      email: {
        name: "mock-email",
        supportsAbort: true,
        async send(p) {
          sentEmail.push(p);
          return { ok: true, providerMessageId: `em_${sentEmail.length}` };
        },
      },
    });
    const mockFcm = {
      name: "mock-fcm",
      supportsAbort: true,
      async send(p) {
        sentPush.push(p);
        return { ok: true, providerMessageId: `ps_${sentPush.length}` };
      },
    };

    // Clear existing pending outbox events so batch only processes our controlled events
    await migPool.query("DELETE FROM outbox_events WHERE customer_id = $1", [custId]);

    // Case A: inAppEnabled = FALSE, pushEnabled = TRUE -> push MUST still be attempted, in_app MUST NOT!
    const prefA = await req("PATCH", "/customer/notification-preferences", {
      headers: custHdr,
      body: { emailEnabled: true, inAppEnabled: false, pushEnabled: true },
    });
    assert.equal(prefA.status, 200);
    assert.equal(prefA.json.preferences.inAppEnabled, false);
    assert.equal(prefA.json.preferences.pushEnabled, true);

    const obxA = `obx_b22_a_${RUN_ID}`;
    await appPool.query(
      `INSERT INTO outbox_events (id, event_type, aggregate_type, aggregate_id, branch_id, customer_id, idempotency_key, payload, status, max_attempts)
       VALUES ($1,'ORDER_ACCEPTED','order',$2,$3,$4,$5,$6::jsonb,'PENDING',3)`,
      [
        obxA,
        pickupOrderId,
        BRANCH,
        custId,
        `b22_a_${RUN_ID}`,
        JSON.stringify({ orderId: pickupOrderId, branchName: "MFC" }),
      ]
    );
    for (let i = 0; i < 10; i++) {
      await processOutboxBatch({ workerId: `w_b22_a_${RUN_ID}`, dispatcher: mockDispatcher, batchSize: 50 });
      const st = (await appPool.query("SELECT status FROM outbox_events WHERE id = $1", [obxA])).rows[0]?.status;
      if (st === "SENT") break;
    }
    const pushCountA = (
      await appPool.query(
        "SELECT COUNT(*)::int AS c FROM notification_deliveries WHERE outbox_event_id = $1 AND channel = 'push'",
        [obxA]
      )
    ).rows[0].c;
    const inAppCountA = (
      await appPool.query(
        "SELECT COUNT(*)::int AS c FROM notification_deliveries WHERE outbox_event_id = $1 AND channel = 'in_app'",
        [obxA]
      )
    ).rows[0].c;
    assert.equal(pushCountA, 1, "Push delivery attempt MUST be recorded when pushEnabled=true even if inAppEnabled=false");
    assert.equal(inAppCountA, 0, "In-app delivery must NOT be created when inAppEnabled=false");

    // Also prove mock FCM provider receives the push send with a fresh event ID
    const pushResA = await dispatchCustomerPushForEvent(
      {
        id: `obx_b22_direct_a_${RUN_ID}`,
        eventType: "ORDER_ACCEPTED",
        aggregateType: "order",
        aggregateId: pickupOrderId,
        branchId: BRANCH,
        customerId: custId,
        payload: { orderId: pickupOrderId, branchName: "MFC" },
      },
      {
        fcmProvider: mockFcm,
        wasKeySentFn: async () => false,
        recordAttemptFn: async () => {},
      }
    );
    assert.equal(pushResA.sent, 1);
    assert.equal(sentPush.length, 1, "Mock FCM send MUST fire when pushEnabled=true && inAppEnabled=false");

    // Case B: inAppEnabled = TRUE, pushEnabled = FALSE -> push MUST NOT fire, in-app MUST!
    const prefB = await req("PATCH", "/customer/notification-preferences", {
      headers: custHdr,
      body: { emailEnabled: false, inAppEnabled: true, pushEnabled: false },
    });
    assert.equal(prefB.status, 200);
    assert.equal(prefB.json.preferences.inAppEnabled, true);
    assert.equal(prefB.json.preferences.pushEnabled, false);

    const obxB = `obx_b22_b_${RUN_ID}`;
    await appPool.query(
      `INSERT INTO outbox_events (id, event_type, aggregate_type, aggregate_id, branch_id, customer_id, idempotency_key, payload, status, max_attempts)
       VALUES ($1,'ORDER_ACCEPTED','order',$2,$3,$4,$5,$6::jsonb,'PENDING',3)`,
      [
        obxB,
        delOrderId,
        BRANCH,
        custId,
        `b22_b_${RUN_ID}`,
        JSON.stringify({ orderId: delOrderId, branchName: "MFC" }),
      ]
    );
    for (let i = 0; i < 10; i++) {
      await processOutboxBatch({ workerId: `w_b22_b_${RUN_ID}`, dispatcher: mockDispatcher, batchSize: 50 });
      const st = (await appPool.query("SELECT status FROM outbox_events WHERE id = $1", [obxB])).rows[0]?.status;
      if (st === "SENT") break;
    }
    const pushCountB = (
      await appPool.query(
        "SELECT COUNT(*)::int AS c FROM notification_deliveries WHERE outbox_event_id = $1 AND channel = 'push'",
        [obxB]
      )
    ).rows[0].c;
    const inAppCountB = (
      await appPool.query(
        "SELECT COUNT(*)::int AS c FROM notification_deliveries WHERE outbox_event_id = $1 AND channel = 'in_app'",
        [obxB]
      )
    ).rows[0].c;
    assert.equal(pushCountB, 0, "Push delivery MUST NOT be created when pushEnabled=false even if inAppEnabled=true");
    assert.equal(inAppCountB, 1, "In-app delivery MUST be created when inAppEnabled=true");

    const pushResB = await dispatchCustomerPushForEvent(
      {
        id: `obx_b22_direct_b_${RUN_ID}`,
        eventType: "ORDER_ACCEPTED",
        aggregateType: "order",
        aggregateId: delOrderId,
        branchId: BRANCH,
        customerId: custId,
        payload: { orderId: delOrderId, branchName: "MFC" },
      },
      {
        fcmProvider: mockFcm,
        wasKeySentFn: async () => false,
        recordAttemptFn: async () => {},
      }
    );
    assert.equal(pushResB.sent, 0);
    assert.equal(sentPush.length, 1, "Mock FCM send MUST NOT fire when pushEnabled=false");

    console.log("PASS: Batch 22 real PostgreSQL + HTTP cross-app workflows (1-8) passed!");
  } finally {
    // Restore modified branch & settings & override cleanly
    await migPool.query(
      "UPDATE branches SET active = $2, cod_enabled = $3, delivery_radius_km = $4, latitude = $5, longitude = $6 WHERE id = $1",
      [
        BRANCH,
        origBranchState.active,
        origBranchState.cod_enabled,
        origBranchState.delivery_radius_km,
        origBranchState.latitude,
        origBranchState.longitude,
      ]
    );
    await migPool.query("UPDATE brand_settings SET data = $1::jsonb WHERE id = 'default'", [
      JSON.stringify(origSettings),
    ]);
    await migPool.query(
      "DELETE FROM branch_menu_item_overrides WHERE branch_id = $1 AND menu_item_id = $2",
      [BRANCH, productRow.id]
    );
  }
} finally {
  serverProc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 300));
  await closePools();
}
