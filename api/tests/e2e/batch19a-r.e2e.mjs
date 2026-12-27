/**
 * MFC V1 Batch 19A-R — Real PostgreSQL + HTTP Behavioral Integration Tests.
 *
 * Tests R001, R002, and R003 against a disposable local PostgreSQL instance
 * (refuses non-localhost DATABASE_URL so production can never be touched).
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getPool } from "../../db/client.mjs";
import { listRiderDeliveries } from "../../db/pickupDeliveryRepository.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4097;
const BASE = `http://127.0.0.1:${PORT}`;

if (!process.env.DATABASE_URL || !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL)) {
  console.error("REFUSING to run Batch 19A-R E2E suite against non-local DATABASE_URL!");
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
  throw new Error("Batch 19A-R E2E server did not become ready.");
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

const RUN_ID = crypto.randomBytes(4).toString("hex");
const PASS = "TestPass123!";

try {
  await waitForHealth();
  const pool = getPool();

  // Seed isolated branches-backed users, riders, menu item check
  const storeRes = await req("GET", "/store");
  assert.equal(storeRes.status, 200);
  const branchA = storeRes.json.branches[0].id;
  const branchB = storeRes.json.branches[1].id;
  const menuItem = storeRes.json.menu.find((m) => m.available);
  assert.ok(branchA && branchB && branchA !== branchB && menuItem);

  const ownerEmail = `owner_19ar_${RUN_ID}@mfc.test`;
  const ownerId = `usr_own_${RUN_ID}`;
  await pool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
     VALUES ($1, 'Owner Test', $2, $3, 'owner', NULL, TRUE)`,
    [ownerId, ownerEmail, hashPw(PASS)]
  );

  const ownerLogin = await req("POST", "/auth/login", {
    body: { email: ownerEmail, password: PASS },
  });
  assert.equal(ownerLogin.status, 200);
  const ownerAuth = { Authorization: `Bearer ${ownerLogin.json.token}` };

  // Helper to create table & open session
  const makeTable = async (branchId, code, { active = true, available = true } = {}) => {
    const res = await req("POST", `/admin/v1/branches/${branchId}/tables`, {
      headers: ownerAuth,
      body: { tableCode: code, label: `Table ${code}`, capacity: 4, active, available },
    });
    assert.equal(res.status, 201, `Create table failed: ${res.text}`);
    return res.json.table;
  };
  const openSession = async (branchId, tableId) => {
    const res = await req("POST", `/admin/v1/branches/${branchId}/dine-in-sessions`, {
      headers: ownerAuth,
      body: { tableId, guestCount: 2 },
    });
    assert.equal(res.status, 201, `Open session failed: ${res.text}`);
    return res.json.session;
  };

  // --- R003: PostgreSQL composite FK blocks cross-branch table/session link ---
  const tA1 = await makeTable(branchA, `A1_${RUN_ID}`);
  const tA2 = await makeTable(branchA, `A2_${RUN_ID}`);
  const tB1 = await makeTable(branchB, `B1_${RUN_ID}`);

  let fkRejected = false;
  try {
    await pool.query(
      `INSERT INTO dine_in_sessions (id, branch_id, table_id, status, guest_count)
       VALUES ($1, $2, $3, 'OPEN', 2)`,
      [`dis_bad_${RUN_ID}`, branchB, tA1.id]
    );
  } catch (err) {
    fkRejected = err?.code === "23503";
  }
  assert.equal(fkRejected, true, "R003: DB composite FK must reject cross-branch table/session");

  // --- R003: PostgreSQL unique partial index enforces ONE OPEN session per table ---
  const sA1 = await openSession(branchA, tA1.id);
  let dupSessionRejected = false;
  try {
    await pool.query(
      `INSERT INTO dine_in_sessions (id, branch_id, table_id, status, guest_count)
       VALUES ($1, $2, $3, 'OPEN', 2)`,
      [`dis_dup_${RUN_ID}`, branchA, tA1.id]
    );
  } catch (err) {
    dupSessionRejected = err?.code === "23505";
  }
  assert.equal(dupSessionRejected, true, "R003: DB must reject second OPEN session on same table");

  // --- R003: Public table lookup minimizes metadata (no guestCount, openedAt, capacity, notes, openedBy) ---
  const lookupRes = await req("GET", `/branches/${branchA}/tables/${tA1.tableCode}/session`);
  assert.equal(lookupRes.status, 200);
  assert.equal(lookupRes.json.activeSession.id, sA1.id);
  assert.equal(lookupRes.json.activeSession.status, "OPEN");
  assert.equal("guestCount" in lookupRes.json.activeSession, false);
  assert.equal("openedAt" in lookupRes.json.activeSession, false);
  assert.equal("capacity" in lookupRes.json, false);
  assert.equal("notes" in lookupRes.json, false);
  assert.equal("openedBy" in lookupRes.json, false);
  assert.equal("customerId" in lookupRes.json, false);

  // --- R001: Active + available table with OPEN session succeeds (quote + order) ---
  // ACC-001: Seed authenticated customer; unauthenticated POST /orders MUST return 401 CUSTOMER_AUTH_REQUIRED
  const custEmail = `cust_19ar_${RUN_ID}@mfc.test`;
  await pool.query(
    `INSERT INTO customers (id, name, email, password_hash, email_verified, active)
     VALUES ($1, 'Customer 19AR', $2, $3, TRUE, TRUE)`,
    [`cust_19ar_${RUN_ID}`, custEmail, hashPw(PASS)]
  );
  const cLogin = await req("POST", "/customer/auth/login", {
    body: { email: custEmail, password: PASS },
  });
  assert.equal(cLogin.status, 200, cLogin.text);
  const custAuth = {
    Cookie: cLogin.headers.get("set-cookie").split(";")[0],
    "X-CSRF-Token": cLogin.json.csrfToken,
  };

  const orderBody = (branchId, tableId, dineInSessionId) => ({
    fulfillment: "dine_in",
    branchId,
    tableId,
    dineInSessionId,
    customerName: "DineIn Customer",
    customerPhone: "9876543210",
    items: [{ productId: menuItem.id, quantity: 1 }],
  });

  // Unauthenticated dine-in order submission MUST be rejected (QR alone never bypasses auth)
  const unauthOrder = await req("POST", "/orders", { body: orderBody(branchA, tA1.id, sA1.id) });
  assert.equal(unauthOrder.status, 401);
  assert.equal(unauthOrder.json.code, "CUSTOMER_AUTH_REQUIRED");

  const okQuote = await req("POST", "/orders/quote", {
    body: {
      fulfillment: "dine_in",
      branchId: branchA,
      tableId: tA1.id,
      dineInSessionId: sA1.id,
      items: [{ productId: menuItem.id, quantity: 1 }],
    },
  });
  assert.equal(okQuote.status, 200, `Quote failed: ${okQuote.text}`);
  assert.equal(okQuote.json.fulfillment, "dine_in");

  const okOrder = await req("POST", "/orders", { headers: custAuth, body: orderBody(branchA, tA1.id, sA1.id) });
  assert.equal(okOrder.status, 201, `Valid dine-in order failed: ${okOrder.text}`);
  assert.equal(okOrder.json.order.dineInSessionId, sA1.id);

  // --- R001: Session associated with another table is rejected (409 TABLE_SESSION_MISMATCH) ---
  const wrongTableOrder = await req("POST", "/orders", { headers: custAuth, body: orderBody(branchA, tA2.id, sA1.id) });
  assert.equal(wrongTableOrder.status, 409);
  assert.equal(wrongTableOrder.json.code, "TABLE_SESSION_MISMATCH");

  // --- R001: Session from another branch is rejected (403 SESSION_BRANCH_MISMATCH) ---
  const wrongBranchOrder = await req("POST", "/orders", { headers: custAuth, body: orderBody(branchB, tA1.id, sA1.id) });
  assert.equal(wrongBranchOrder.status, 403);
  assert.equal(wrongBranchOrder.json.code, "SESSION_BRANCH_MISMATCH");

  // --- R001: Taking a table unavailable or inactive while a session is OPEN is rejected (409 TABLE_SESSION_OPEN) ---
  const blockedUnavail = await req("PATCH", `/admin/v1/branches/${branchA}/tables/${tA1.id}`, {
    headers: ownerAuth,
    body: { available: false },
  });
  assert.equal(blockedUnavail.status, 409, `Expected 409 TABLE_SESSION_OPEN, got ${blockedUnavail.status}: ${blockedUnavail.text}`);
  assert.equal(blockedUnavail.json.code, "TABLE_SESSION_OPEN");

  const blockedInactive = await req("PATCH", `/admin/v1/branches/${branchA}/tables/${tA1.id}`, {
    headers: ownerAuth,
    body: { active: false, available: true },
  });
  assert.equal(blockedInactive.status, 409, `Expected 409 TABLE_SESSION_OPEN, got ${blockedInactive.status}: ${blockedInactive.text}`);
  assert.equal(blockedInactive.json.code, "TABLE_SESSION_OPEN");

  // Confirm rejected table mutations left the table usable for the open session
  const stillOpenQuote = await req("POST", "/orders/quote", {
    body: {
      fulfillment: "dine_in",
      branchId: branchA,
      tableId: tA1.id,
      dineInSessionId: sA1.id,
      items: [{ productId: menuItem.id, quantity: 1 }],
    },
  });
  assert.equal(stillOpenQuote.status, 200, `Quote on open session should remain 200: ${stillOpenQuote.text}`);

  // Close the session cleanly, then confirm closed-session orders are rejected (409 SESSION_CLOSED)
  const closeRes = await req("POST", `/admin/v1/branches/${branchA}/dine-in-sessions/${sA1.id}/close`, {
    headers: ownerAuth,
    body: {},
  });
  assert.equal(closeRes.status, 200, `Closing session failed: ${closeRes.text}`);
  const closedOrder = await req("POST", "/orders", { headers: custAuth, body: orderBody(branchA, tA1.id, sA1.id) });
  assert.equal(closedOrder.status, 409);
  assert.equal(closedOrder.json.code, "SESSION_CLOSED");

  // --- R001: Once session is closed, unavailable table rejects quote, order, and new session (409 TABLE_UNAVAILABLE) ---
  const markUnavail = await req("PATCH", `/admin/v1/branches/${branchA}/tables/${tA1.id}`, {
    headers: ownerAuth,
    body: { available: false },
  });
  assert.equal(markUnavail.status, 200, `Marking idle table unavailable failed: ${markUnavail.text}`);
  const unavailQuote = await req("POST", "/orders/quote", {
    body: {
      fulfillment: "dine_in",
      branchId: branchA,
      tableId: tA1.id,
      dineInSessionId: sA1.id,
      items: [{ productId: menuItem.id, quantity: 1 }],
    },
  });
  assert.equal(unavailQuote.status, 409);
  assert.equal(unavailQuote.json.code, "TABLE_UNAVAILABLE");
  const unavailOrder = await req("POST", "/orders", { headers: custAuth, body: orderBody(branchA, tA1.id, sA1.id) });
  assert.equal(unavailOrder.status, 409);
  assert.equal(unavailOrder.json.code, "TABLE_UNAVAILABLE");
  const unavailSession = await req("POST", `/admin/v1/branches/${branchA}/dine-in-sessions`, {
    headers: ownerAuth,
    body: { tableId: tA1.id, guestCount: 2 },
  });
  assert.equal(unavailSession.status, 409);
  assert.equal(unavailSession.json.code, "TABLE_UNAVAILABLE");

  // --- R001: Inactive idle table rejects orders (409 TABLE_INACTIVE) ---
  const markInactive = await req("PATCH", `/admin/v1/branches/${branchA}/tables/${tA1.id}`, {
    headers: ownerAuth,
    body: { active: false, available: true },
  });
  assert.equal(markInactive.status, 200, `Marking idle table inactive failed: ${markInactive.text}`);
  const inactiveOrder = await req("POST", "/orders", { headers: custAuth, body: orderBody(branchA, tA1.id, sA1.id) });
  assert.equal(inactiveOrder.status, 409);
  assert.equal(inactiveOrder.json.code, "TABLE_INACTIVE");

  // Restore table state
  const restoreTable = await req("PATCH", `/admin/v1/branches/${branchA}/tables/${tA1.id}`, {
    headers: ownerAuth,
    body: { active: true, available: true },
  });
  assert.equal(restoreTable.status, 200, `Restoring table failed: ${restoreTable.text}`);

  // --- R001: Concurrent table disable / session close vs dine-in order creation ---
  const tRace = await makeTable(branchA, `RC_${RUN_ID}`);
  const sRace = await openSession(branchA, tRace.id);
  const [raceOrder, raceClose] = await Promise.all([
    req("POST", "/orders", { headers: custAuth, body: orderBody(branchA, tRace.id, sRace.id) }),
    req("POST", `/admin/v1/branches/${branchA}/dine-in-sessions/${sRace.id}/close`, {
      headers: ownerAuth,
      body: {},
    }),
  ]);
  assert.equal(raceClose.status, 200);
  // Order must either succeed cleanly before close (201) OR be rejected cleanly after close (409 SESSION_CLOSED)
  assert.ok(
    raceOrder.status === 201 || (raceOrder.status === 409 && raceOrder.json.code === "SESSION_CLOSED"),
    `Unexpected concurrent order result: ${raceOrder.status} ${raceOrder.text}`
  );

  // --- R002: Rider deliveries single-snapshot consistency, uniqueness, and cross-rider isolation ---
  const rider1Res = await req("POST", `/admin/v1/branches/${branchA}/riders`, {
    headers: ownerAuth,
    body: {
      name: "Rider One",
      email: `r1_${RUN_ID}@mfc.test`,
      phone: `98${String(Math.floor(10000000 + Math.random() * 89999999))}`,
      password: PASS,
    },
  });
  assert.equal(rider1Res.status, 201, rider1Res.text);
  const rider2Res = await req("POST", `/admin/v1/branches/${branchA}/riders`, {
    headers: ownerAuth,
    body: {
      name: "Rider Two",
      email: `r2_${RUN_ID}@mfc.test`,
      phone: `97${String(Math.floor(10000000 + Math.random() * 89999999))}`,
      password: PASS,
    },
  });
  assert.equal(rider2Res.status, 201, rider2Res.text);
  const r1 = rider1Res.json.rider;
  const r2 = rider2Res.json.rider;

  const r1Login = await req("POST", "/rider/auth/login", {
    body: { email: r1.email, password: PASS },
  });
  const r2Login = await req("POST", "/rider/auth/login", {
    body: { email: r2.email, password: PASS },
  });
  const r1Auth = { Authorization: `Bearer ${r1Login.json.token}` };
  const r2Auth = { Authorization: `Bearer ${r2Login.json.token}` };

  await req("PATCH", "/rider/me/availability", { headers: r1Auth, body: { available: true } });
  await req("PATCH", "/rider/me/availability", { headers: r2Auth, body: { available: true } });

  // Place & accept 2 delivery orders assigned to Rider 1
  const createAcceptedDelivery = async (label) => {
    const oRes = await req("POST", "/orders", {
      headers: custAuth,
      body: {
        fulfillment: "delivery",
        branchId: branchA,
        customerName: `Cust ${label}`,
        customerPhone: "9876543211",
        deliveryAddress: `12 Main Street, ${label}`,
        items: [{ productId: menuItem.id, quantity: 2 }],
      },
    });
    assert.equal(oRes.status, 201, oRes.text);
    const orderToken = oRes.json.accessToken;
    const accRes = await req("POST", `/admin/v1/branches/${branchA}/orders/${oRes.json.order.id}/accept`, {
      headers: ownerAuth,
      body: { expectedStatus: "SUBMITTED" },
    });
    assert.equal(accRes.status, 200, accRes.text);
    return { order: oRes.json.order, orderToken, deliveryId: accRes.json.transition.deliveryId };
  };

  const d1 = await createAcceptedDelivery("ActiveOne");
  const d2 = await createAcceptedDelivery("ToDeliver");

  // Assign both to Rider 1
  for (const d of [d1, d2]) {
    const aRes = await req("POST", `/admin/v1/branches/${branchA}/deliveries/${d.deliveryId}/assign`, {
      headers: ownerAuth,
      body: { riderId: r1.id },
    });
    assert.equal(aRes.status, 200, aRes.text);
  }

  // Advance d2 to PICKED_UP and issue customer verification code
  assert.equal(
    (await req("POST", `/rider/deliveries/${d2.deliveryId}/accept`, {
      headers: r1Auth,
      body: { expectedStatus: "ASSIGNED" },
    })).status,
    200
  );
  assert.equal(
    (await req("POST", `/rider/deliveries/${d2.deliveryId}/pickup`, {
      headers: r1Auth,
      body: { expectedStatus: "ACCEPTED" },
    })).status,
    200
  );
  const codeRes = await req("POST", `/orders/${d2.order.id}/verification-code`, {
    headers: { "X-Order-Token": d2.orderToken },
  });
  assert.equal(codeRes.status, 200, codeRes.text);

  // Concurrent reads while d2 transitions PICKED_UP -> DELIVERED
  const deliverPromise = req("POST", `/rider/deliveries/${d2.deliveryId}/deliver`, {
    headers: r1Auth,
    body: { expectedStatus: "PICKED_UP", verificationCode: codeRes.json.code },
  });
  const readPromises = Array.from({ length: 10 }, () =>
    req("GET", "/rider/deliveries", { headers: r1Auth })
  );
  const [deliverRes, ...readResults] = await Promise.all([deliverPromise, ...readPromises]);
  assert.equal(deliverRes.status, 200, deliverRes.text);

  for (const rr of readResults) {
    assert.equal(rr.status, 200);
    const ids = rr.json.deliveries.map((d) => d.id);
    assert.equal(new Set(ids).size, ids.length, "R002: Duplicate delivery ID detected during concurrent read!");
    assert.equal(ids.includes(d2.deliveryId), true, "R002: Transitioning delivery must never vanish mid-read!");
    assert.equal(ids.includes(d1.deliveryId), true);
    for (const d of rr.json.deliveries) {
      assert.equal("verification_code_hash" in d, false);
      assert.equal("verificationCodeHash" in d, false);
      assert.equal("access_token_hash" in d, false);
      assert.equal("accessTokenHash" in d, false);
      assert.ok(Array.isArray(d.lines) && d.lines.length === 1);
    }
  }

  // After DELIVERED: d2 is in Rider 1's list as DELIVERED with deliveredAt, customer details & lines
  const finalR1 = await req("GET", "/rider/deliveries", { headers: r1Auth });
  assert.equal(finalR1.status, 200);
  const deliveredRow = finalR1.json.deliveries.find((d) => d.id === d2.deliveryId);
  assert.ok(deliveredRow);
  assert.equal(deliveredRow.status, "DELIVERED");
  assert.ok(deliveredRow.deliveredAt);
  assert.equal(deliveredRow.customerName, "Cust ToDeliver");
  assert.equal(deliveredRow.deliveryAddress, "12 Main Street, ToDeliver");

  // includeHistory=false excludes DELIVERED rows
  const activeOnlyR1 = await req("GET", "/rider/deliveries?includeHistory=false", { headers: r1Auth });
  assert.equal(activeOnlyR1.status, 200);
  assert.equal(activeOnlyR1.json.deliveries.some((d) => d.id === d2.deliveryId), false);
  assert.equal(activeOnlyR1.json.deliveries.some((d) => d.id === d1.deliveryId), true);

  // Cross-rider isolation: Rider 2 sees NONE of Rider 1's deliveries and cannot act on them
  const r2List = await req("GET", "/rider/deliveries", { headers: r2Auth });
  assert.equal(r2List.status, 200);
  assert.equal(r2List.json.deliveries.length, 0, "R002: Cross-rider list must be empty");

  const r2Act = await req("POST", `/rider/deliveries/${d1.deliveryId}/accept`, {
    headers: r2Auth,
    body: { expectedStatus: "ASSIGNED" },
  });
  assert.equal(r2Act.status, 403);
  assert.equal(r2Act.json.code, "CROSS_RIDER_ACCESS_DENIED");

  // Direct repository call check for bounded historyLimit
  const directBounded = await listRiderDeliveries(r1.id, { includeHistory: true, historyLimit: 1 });
  const deliveredDirect = directBounded.filter((d) => d.status === "DELIVERED");
  assert.equal(deliveredDirect.length, 1);

  console.log("PASS: Batch 19A-R real PostgreSQL + HTTP integration tests passed!");
} finally {
  serverProc.kill("SIGTERM");
  await closePools().catch(() => {});
}
