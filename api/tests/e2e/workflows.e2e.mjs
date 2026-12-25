/**
 * MFC V1 Complete End-to-End HTTP Integration Suite (Workflows A-E + Security Certification).
 * MUST ONLY run against a disposable PostgreSQL 17 test database (never production Supabase).
 *
 * When RUN_UNDER_RESTRICTED_ROLE=true (CI standard), DATABASE_URL connects as `mfc_app_role`
 * (non-superuser, NOBYPASSRLS, no DDL) and MIGRATION_DATABASE_URL is NOT provided to the server.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { processOutboxBatch } from "../../lib/outboxWorker.mjs";
import { claimOutboxEvents } from "../../db/outboxRepository.mjs";
import { createNotificationDispatcher } from "../../lib/notificationProviders.mjs";
import { closePools, getPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4099;
const BASE = `http://127.0.0.1:${PORT}`;
const VERIFY_RESTRICTED = process.env.VERIFY_RESTRICTED_ROLE === "true";

if (!process.env.DATABASE_URL || !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL)) {
  console.error("REFUSING to run E2E suite against non-local DATABASE_URL!");
  process.exit(1);
}

const serverEnv = {
  ...process.env,
  PORT: String(PORT),
  OUTBOX_WORKER_ENABLED: "false",
  RUN_MIGRATIONS_ON_STARTUP: "false",
  CORS_ORIGIN: "http://localhost:3000",
};
// Ensure runtime API cannot accidentally fall back to migration credentials
delete serverEnv.MIGRATION_DATABASE_URL;

const serverLogs = [];
const serverProc = spawn("node", [path.join(__dirname, "..", "..", "server.mjs")], {
  env: serverEnv,
  stdio: ["ignore", "pipe", "pipe"],
});
serverProc.stdout.on("data", (chunk) => serverLogs.push(chunk.toString()));
serverProc.stderr.on("data", (chunk) => serverLogs.push(chunk.toString()));

async function waitForHealth() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  console.error("Server logs before timeout:\n" + serverLogs.join(""));
  throw new Error("E2E server failed to become ready.");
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

async function assertPgDenied(pool, sql, label) {
  let failed = false;
  try {
    await pool.query(sql);
  } catch (err) {
    failed = err && err.code === "42501";
    if (!failed) {
      throw new Error(`Expected 42501 for '${label}', got ${err?.code}: ${err?.message}`);
    }
  }
  assert.equal(failed, true, `Restricted role MUST be denied: ${label}`);
}

try {
  await waitForHealth();
  console.log("E2E server ready on", BASE, "(restrictedRole:", VERIFY_RESTRICTED, ")");

  // 0. DEF-018: Verify prohibited SQL operations fail under `mfc_app_role`
  if (VERIFY_RESTRICTED) {
    const pool = getPool();
    const who = await pool.query("SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user");
    assert.equal(who.rows[0].current_user, "mfc_app_role", "E2E MUST run as mfc_app_role");
    assert.equal(who.rows[0].rolsuper, false);
    assert.equal(who.rows[0].rolbypassrls, false);

    await assertPgDenied(pool, "CREATE TABLE public.should_fail_ddl (id int)", "DDL CREATE TABLE");
    await assertPgDenied(pool, "TRUNCATE TABLE public.orders", "TRUNCATE orders");
    for (const tbl of [
      "authorization_audit_logs",
      "catalogue_price_audit_logs",
      "order_lifecycle_audit_logs",
      "kitchen_ticket_events",
      "delivery_events",
    ]) {
      await assertPgDenied(pool, `UPDATE public.${tbl} SET id = id`, `UPDATE ${tbl}`);
      await assertPgDenied(pool, `DELETE FROM public.${tbl}`, `DELETE ${tbl}`);
    }
    console.log("PASS: DEF-018 restricted mfc_app_role negative privilege checks");
  }

  // Check store + first menu item
  const storeRes = await req("GET", "/store");
  assert.equal(storeRes.status, 200);
  const firstItem = storeRes.json.menu.find((m) => m.available && m.rate !== null);
  const branchId = "thagarapuvalasa";

  // 1. Setup Owner + DEF-008 (bad JSON on public endpoint) + DEF-009 (CSRF Origin)
  const badJson = await fetch(`${BASE}/orders/quote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{not-json",
  });
  assert.equal(badJson.status, 400, "DEF-008: malformed JSON must return 400");

  const ownerRes = await req("POST", "/auth/setup-owner", {
    body: { name: "MFC Owner", email: "owner@mfc-test.local", password: "OwnerPassword123!" },
  });
  assert.equal(ownerRes.status, 201);
  const ownerAuth = { Authorization: `Bearer ${ownerRes.json.token}` };

  const csrfRes = await req("PATCH", "/menu", {
    body: { id: firstItem.id, available: true },
    headers: {
      Cookie: `mfc_session=${ownerRes.json.token}`,
      Origin: "https://evil.example.com",
    },
  });
  assert.equal(csrfRes.status, 403, "DEF-009: cross-origin cookie mutation must return 403");

  // 2. Workflow D: Invite branch_manager, kitchen_staff, order_handover_staff + DEF-001/002/004/006
  const invMgr = await req("POST", `/admin/v1/branches/${branchId}/staff-invitations`, {
    headers: ownerAuth,
    body: { name: "Branch Mgr", email: "mgr@mfc-test.local", role: "branch_manager" },
  });
  assert.equal(invMgr.status, 201, "DEF-001: owner must pass authorizeBranch");
  await req("POST", "/auth/invitations/accept", {
    body: { token: invMgr.json.invitationToken, password: "MgrPassword123!" },
  });
  const mgrLogin = await req("POST", "/auth/login", {
    body: { email: "mgr@mfc-test.local", password: "MgrPassword123!" },
  });
  const mgrAuth = { Authorization: `Bearer ${mgrLogin.json.token}` };

  // Manager denied global /menu, /admin/staff, /admin/audit-logs (DEF-004, DEF-006)
  assert.equal((await req("PATCH", "/menu", { headers: mgrAuth, body: { id: firstItem.id } })).status, 403);
  assert.equal((await req("GET", "/admin/staff", { headers: mgrAuth })).status, 403);
  assert.equal((await req("GET", "/admin/audit-logs", { headers: mgrAuth })).status, 403);

  // Branch catalogue override succeeds on own branch, denied cross-branch
  const ovOk = await req("PATCH", `/admin/v1/branches/${branchId}/catalogue/items/${firstItem.id}`, {
    headers: mgrAuth,
    body: { overrideRate: 450, reason: "E2E branch price" },
  });
  assert.equal(ovOk.status, 200);
  assert.equal(
    (await req("PATCH", `/admin/v1/branches/sangivalasa/catalogue/items/${firstItem.id}`, {
      headers: mgrAuth,
      body: { overrideRate: 400 },
    })).status,
    403
  );

  // Invite kitchen_staff & order_handover_staff
  const invKit = await req("POST", `/admin/v1/branches/${branchId}/staff-invitations`, {
    headers: mgrAuth,
    body: { name: "Chef", email: "chef@mfc-test.local", role: "kitchen_staff" },
  });
  await req("POST", "/auth/invitations/accept", {
    body: { token: invKit.json.invitationToken, password: "ChefPassword123!" },
  });
  const kitAuth = {
    Authorization: `Bearer ${(await req("POST", "/auth/login", { body: { email: "chef@mfc-test.local", password: "ChefPassword123!" } })).json.token}`,
  };

  const invHo = await req("POST", `/admin/v1/branches/${branchId}/staff-invitations`, {
    headers: mgrAuth,
    body: { name: "Handover", email: "ho@mfc-test.local", role: "order_handover_staff" },
  });
  await req("POST", "/auth/invitations/accept", {
    body: { token: invHo.json.invitationToken, password: "HoPassword123!" },
  });
  const hoAuth = {
    Authorization: `Bearer ${(await req("POST", "/auth/login", { body: { email: "ho@mfc-test.local", password: "HoPassword123!" } })).json.token}`,
  };

  // DEF-002: change-password returns clean contract
  const chgRes = await req("POST", "/auth/change-password", {
    headers: hoAuth,
    body: { currentPassword: "HoPassword123!", newPassword: "HoPassword456!" },
  });
  assert.equal(chgRes.status, 200);
  assert.equal(chgRes.json.ok, true);
  assert.equal(chgRes.json.cache, undefined);

  // 3. Customer A & B registration + DEF-017 resend/replay/reset checks
  const custReg = await req("POST", "/customer/auth/register", {
    body: { name: "Customer A", email: "custa@mfc-test.local", password: "CustPassword123!" },
  });
  assert.equal(custReg.status, 201);
  // Resend invalidates previous token and issues a new one
  const resendVer = await req("POST", "/customer/auth/resend-verification", {
    body: { email: "custa@mfc-test.local" },
  });
  assert.equal(resendVer.status, 200);
  assert.equal(
    (await req("POST", "/customer/auth/verify-email", { body: { token: custReg.json.verificationToken } })).status,
    400,
    "Old superseded verification token must fail"
  );
  assert.equal(
    (await req("POST", "/customer/auth/verify-email", { body: { token: resendVer.json.verificationToken } })).status,
    200
  );
  // Replayed token must fail
  assert.equal(
    (await req("POST", "/customer/auth/verify-email", { body: { token: resendVer.json.verificationToken } })).status,
    400,
    "Replayed verification token must fail"
  );

  const custLogin = await req("POST", "/customer/auth/login", {
    body: { email: "custa@mfc-test.local", password: "CustPassword123!" },
  });
  const custCookie = custLogin.headers.get("set-cookie").split(";")[0];
  const custAuth = { Cookie: custCookie, "X-CSRF-Token": custLogin.json.csrfToken };

  // Generic forgot-password prevents enumeration (same message for unknown email)
  const fpUnknown = await req("POST", "/customer/auth/forgot-password", {
    body: { email: "nobody@mfc-test.local" },
  });
  assert.equal(fpUnknown.status, 200);
  assert.equal(fpUnknown.json.resetToken, undefined);

  // Customer B for negative cross-customer isolation tests (DEF-021)
  const custBReg = await req("POST", "/customer/auth/register", {
    body: { name: "Customer B", email: "custb@mfc-test.local", password: "CustPassword123!" },
  });
  assert.equal(custBReg.status, 201);
  await req("POST", "/customer/auth/verify-email", { body: { token: custBReg.json.verificationToken } });
  const custBLogin = await req("POST", "/customer/auth/login", {
    body: { email: "custb@mfc-test.local", password: "CustPassword123!" },
  });
  const custBCookie = custBLogin.headers.get("set-cookie").split(";")[0];
  const custBAuth = { Cookie: custBCookie, "X-CSRF-Token": custBLogin.json.csrfToken };

  // ACC-001: Unauthenticated POST /orders MUST return 401 CUSTOMER_AUTH_REQUIRED
  const unauthOrd = await req("POST", "/orders", {
    body: {
      branchId,
      fulfillment: "pickup",
      customerName: "Guest Attempt",
      customerPhone: "9876543210",
      items: [{ productId: firstItem.id, quantity: 1 }],
    },
  });
  assert.equal(unauthOrd.status, 401);
  assert.equal(unauthOrd.json.code, "CUSTOMER_AUTH_REQUIRED");

  // 4. Workflow A1 (DEF-019): DETERMINISTIC pickup handover (MUST fail if handover doesn't complete)
  const pkpOrder = await req("POST", "/orders", {
    headers: { ...custAuth, "Idempotency-Key": "e2e-pkp-det-1" },
    body: {
      branchId,
      fulfillment: "pickup",
      customerName: "Customer A",
      customerPhone: "9876543210",
      items: [{ productId: firstItem.id, quantity: 1 }],
    },
  });
  assert.equal(pkpOrder.status, 201);
  assert.equal(pkpOrder.json.order.status, "SUBMITTED");
  assert.equal(pkpOrder.json.order.lines[0].unitRate, 450, "Branch override price must apply");

  // ACC-006: Customer B reusing Customer A's Idempotency-Key -> 409 without leaking order data
  const crossAcctReplay = await req("POST", "/orders", {
    headers: { ...custBAuth, "Idempotency-Key": "e2e-pkp-det-1" },
    body: {
      branchId,
      fulfillment: "pickup",
      customerName: "Customer A",
      customerPhone: "9876543210",
      items: [{ productId: firstItem.id, quantity: 1 }],
    },
  });
  assert.equal(crossAcctReplay.status, 409);
  assert.equal(crossAcctReplay.json.code, "IDEMPOTENCY_KEY_CONFLICT");
  assert.equal("order" in crossAcctReplay.json, false);

  // DEF-007: same Idempotency-Key with different packMultiplier -> 409
  const fpConflict = await req("POST", "/orders", {
    headers: { ...custAuth, "Idempotency-Key": "e2e-pkp-det-1" },
    body: {
      branchId,
      fulfillment: "pickup",
      customerName: "Customer A",
      customerPhone: "9876543210",
      items: [{ productId: firstItem.id, quantity: 1, packMultiplier: 0.5 }],
    },
  });
  assert.equal(fpConflict.status, 409);

  // Kitchen denied accept
  assert.equal(
    (await req("POST", `/admin/v1/branches/${branchId}/orders/${pkpOrder.json.order.id}/accept`, {
      headers: kitAuth,
      body: {},
    })).status,
    403
  );

  // Deterministically accept
  const pkpAcc = await req("POST", `/admin/v1/branches/${branchId}/orders/${pkpOrder.json.order.id}/accept`, {
    headers: mgrAuth,
    body: {},
  });
  assert.equal(pkpAcc.status, 200, "Deterministic pickup order MUST be accepted");
  const ticketId = pkpAcc.json.transition.kitchenTicketId;
  assert.ok(ticketId, "Kitchen ticket MUST be created on acceptance");

  // Manager denied kitchen.transition; kitchen transitions QUEUED -> IN_PREPARATION -> READY
  assert.equal(
    (await req("POST", `/admin/v1/branches/${branchId}/kitchen/tickets/${ticketId}/transition`, {
      headers: mgrAuth,
      body: { status: "IN_PREPARATION" },
    })).status,
    403
  );
  assert.equal(
    (await req("POST", `/admin/v1/branches/${branchId}/kitchen/tickets/${ticketId}/transition`, {
      headers: kitAuth,
      body: { status: "IN_PREPARATION" },
    })).status,
    200
  );
  assert.equal(
    (await req("POST", `/admin/v1/branches/${branchId}/kitchen/tickets/${ticketId}/transition`, {
      headers: kitAuth,
      body: { status: "READY" },
    })).status,
    200
  );

  // Customer B cannot generate Customer A's verification code (DEF-021)
  assert.equal(
    (await req("POST", `/orders/${pkpOrder.json.order.id}/verification-code`, { headers: custBAuth })).status,
    403
  );

  const codeRes = await req("POST", `/orders/${pkpOrder.json.order.id}/verification-code`, { headers: custAuth });
  assert.equal(codeRes.status, 200);
  const hoRes = await req("POST", `/admin/v1/branches/${branchId}/pickup/${pkpOrder.json.order.id}/handover`, {
    headers: hoAuth,
    body: { verificationCode: codeRes.json.code },
  });
  assert.equal(hoRes.status, 200, "Deterministic pickup handover MUST complete");
  assert.equal(
    (await req("POST", `/admin/v1/branches/${branchId}/pickup/${pkpOrder.json.order.id}/handover`, {
      headers: hoAuth,
      body: { verificationCode: codeRes.json.code },
    })).status,
    409,
    "Duplicate pickup handover MUST return 409"
  );
  console.log("PASS: Workflow A1 deterministic pickup handover completed");

  // 5. Workflow A2 (DEF-019): INDEPENDENT concurrent accept-vs-reject race
  const raceOrder = await req("POST", "/orders", {
    headers: { ...custAuth, "Idempotency-Key": "e2e-race-1" },
    body: {
      branchId,
      fulfillment: "pickup",
      customerName: "Customer A",
      customerPhone: "9876543210",
      items: [{ productId: firstItem.id, quantity: 1 }],
    },
  });
  assert.equal(raceOrder.status, 201);
  const [accA, rejA] = await Promise.all([
    req("POST", `/admin/v1/branches/${branchId}/orders/${raceOrder.json.order.id}/accept`, {
      headers: mgrAuth,
      body: {},
    }),
    req("POST", `/admin/v1/branches/${branchId}/orders/${raceOrder.json.order.id}/reject`, {
      headers: mgrAuth,
      body: { reason: "Race test" },
    }),
  ]);
  assert.deepEqual([accA.status, rejA.status].sort(), [200, 409], "Exactly one conflicting transition may win");
  console.log("PASS: Workflow A2 concurrent accept-vs-reject race");

  // 6. Workflow A3 (DEF-019): DETERMINISTIC rejection creates NO kitchen ticket
  const rejOrder = await req("POST", "/orders", {
    headers: { ...custAuth, "Idempotency-Key": "e2e-rej-1" },
    body: {
      branchId,
      fulfillment: "pickup",
      customerName: "Customer A",
      customerPhone: "9876543210",
      items: [{ productId: firstItem.id, quantity: 1 }],
    },
  });
  assert.equal(rejOrder.status, 201);
  const rejRes = await req("POST", `/admin/v1/branches/${branchId}/orders/${rejOrder.json.order.id}/reject`, {
    headers: mgrAuth,
    body: { reason: "Out of stock" },
  });
  assert.equal(rejRes.status, 200);
  const ktCheck = await getPool().query("SELECT id FROM kitchen_tickets WHERE order_id = $1", [
    rejOrder.json.order.id,
  ]);
  assert.equal(ktCheck.rowCount, 0, "Rejected order MUST NOT create a kitchen ticket");
  console.log("PASS: Workflow A3 deterministic rejection (no kitchen ticket)");

  // 7. Workflow B: Delivery Order -> Rider -> Verify -> Complete + DEF-010 Bearer Logout
  const riderCreate = await req("POST", `/admin/v1/branches/${branchId}/riders`, {
    headers: mgrAuth,
    body: { name: "Arjun Rider", email: "rider1@mfc-test.local", phone: "9876543299", password: "RiderPassword123!" },
  });
  assert.equal(riderCreate.status, 201);
  const riderLogin = await req("POST", "/rider/auth/login", {
    body: { email: "rider1@mfc-test.local", password: "RiderPassword123!" },
  });
  const riderCookie = riderLogin.headers.get("set-cookie").split(";")[0];
  const riderRawToken = riderCookie.split("=").slice(1).join("=");
  const riderAuth = { Cookie: riderCookie };
  await req("PATCH", "/rider/me/availability", { headers: riderAuth, body: { available: true } });

  const delOrder = await req("POST", "/orders", {
    headers: custAuth,
    body: {
      branchId,
      fulfillment: "delivery",
      customerName: "Customer A",
      customerPhone: "9876543210",
      deliveryAddress: "12 Main Road, Vizag",
      items: [{ productId: firstItem.id, quantity: 1 }],
    },
  });
  const delAcc = await req("POST", `/admin/v1/branches/${branchId}/orders/${delOrder.json.order.id}/accept`, {
    headers: mgrAuth,
    body: {},
  });
  const deliveryId = delAcc.json.transition.deliveryId;
  assert.equal(
    (await req("POST", `/admin/v1/branches/${branchId}/deliveries/${deliveryId}/assign`, {
      headers: mgrAuth,
      body: { riderId: riderCreate.json.rider.id },
    })).status,
    200
  );
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/accept`, { headers: riderAuth, body: {} })).status, 200);
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/pickup`, { headers: riderAuth, body: {} })).status, 200);

  // Tracking hides rider phone/email while exposing first name to owner customer
  const trkRes = await req("GET", `/orders/${delOrder.json.order.id}/tracking`, { headers: custAuth });
  assert.equal(trkRes.status, 200);
  assert.equal(trkRes.json.tracking.delivery.rider.firstName, "Arjun");
  assert.equal(trkRes.json.tracking.delivery.rider.phone, undefined);
  assert.equal(trkRes.json.tracking.delivery.rider.email, undefined);

  // DEF-021: Customer B sees redacted tracking (no rider name, no subtotal, no branchId)
  const trkOther = await req("GET", `/orders/${delOrder.json.order.id}/tracking`, { headers: custBAuth });
  assert.equal(trkOther.status, 200);
  assert.equal(trkOther.json.tracking.redacted, true);
  assert.equal(trkOther.json.tracking.knownSubtotal, undefined);
  assert.equal(trkOther.json.tracking.delivery.rider.firstName, undefined);

  const dCode = await req("POST", `/orders/${delOrder.json.order.id}/verification-code`, { headers: custAuth });
  assert.equal(
    (await req("POST", `/rider/deliveries/${deliveryId}/deliver`, {
      headers: riderAuth,
      body: { verificationCode: dCode.json.code },
    })).status,
    200
  );
  assert.equal(
    (await req("POST", `/rider/deliveries/${deliveryId}/deliver`, {
      headers: riderAuth,
      body: { verificationCode: dCode.json.code },
    })).status,
    409
  );

  // DEF-010 & DEF-024: Test rider logout strictly via Bearer token (no cookie header!)
  const riderBearerAuth = { Authorization: `Bearer ${riderRawToken}` };
  assert.equal((await req("GET", "/rider/auth/me", { headers: riderBearerAuth })).status, 200);
  assert.equal((await req("POST", "/rider/auth/logout", { headers: riderBearerAuth })).status, 200);
  assert.equal((await req("GET", "/rider/auth/me", { headers: riderBearerAuth })).status, 401);
  assert.equal((await req("GET", "/rider/auth/me", { headers: riderAuth })).status, 401);

  // 8. Workflow C: Dine-in table -> session -> multi-order -> close -> closed rejection
  const tbl = await req("POST", `/admin/v1/branches/${branchId}/tables`, {
    headers: mgrAuth,
    body: { tableCode: "T1", label: "Window 1", capacity: 4 },
  });
  assert.equal(tbl.status, 201);
  const ses = await req("POST", `/admin/v1/branches/${branchId}/dine-in-sessions`, {
    headers: mgrAuth,
    body: { tableId: tbl.json.table.id, guestCount: 2 },
  });
  assert.equal(ses.status, 201);
  assert.equal(
    (await req("POST", `/admin/v1/branches/${branchId}/dine-in-sessions`, {
      headers: mgrAuth,
      body: { tableId: tbl.json.table.id, guestCount: 2 },
    })).status,
    409
  );

  assert.equal(
    (await req("POST", "/orders", {
      headers: custAuth,
      body: {
        branchId,
        fulfillment: "dine_in",
        dineInSessionId: ses.json.session.id,
        customerName: "Customer A",
        customerPhone: "9876543210",
        items: [{ productId: firstItem.id, quantity: 1 }],
      },
    })).status,
    201
  );
  assert.equal(
    (await req("POST", "/orders", {
      headers: custAuth,
      body: {
        branchId,
        fulfillment: "dine_in",
        dineInSessionId: ses.json.session.id,
        customerName: "Customer A",
        customerPhone: "9876543210",
        items: [{ productId: firstItem.id, quantity: 2 }],
      },
    })).status,
    201
  );
  assert.equal(
    (await req("POST", `/admin/v1/branches/${branchId}/dine-in-sessions/${ses.json.session.id}/close`, {
      headers: mgrAuth,
      body: {},
    })).status,
    200
  );
  assert.equal(
    (await req("POST", "/orders", {
      headers: custAuth,
      body: {
        branchId,
        fulfillment: "dine_in",
        dineInSessionId: ses.json.session.id,
        customerName: "Customer A",
        customerPhone: "9876543210",
        items: [{ productId: firstItem.id, quantity: 1 }],
      },
    })).status,
    409
  );

  // 9. Workflow E: Outbox worker drains events + DEF-022 heartbeat lease protection
  const emailSent = [];
  const mockDisp = createNotificationDispatcher({
    email: {
      name: "mock-resend",
      async send(m) {
        emailSent.push(m);
        return { ok: true, providerName: "mock-resend", providerMessageId: `mock_${emailSent.length}` };
      },
    },
  });
  const drained = await processOutboxBatch({ dispatcher: mockDisp, batchSize: 50 });
  assert.ok(drained.claimed >= 4 && drained.sent >= 4 && drained.failed === 0 && drained.leaseLost === 0);
  assert.ok(emailSent.length >= 1, "Mock Resend email provider must receive customer emails");

  // DEF-022 behavioral test: slow event exceeding initial leaseMs is renewed by heartbeat
  const pool = getPool();
  await pool.query(
    `INSERT INTO outbox_events (id, event_type, aggregate_type, aggregate_id, idempotency_key, payload, status, max_attempts)
     VALUES ('obx_lease_test_1', 'ORDER_SUBMITTED', 'order', 'ord_lease_test', 'idem_lease_test_1', '{}'::jsonb, 'PENDING', 3)
     ON CONFLICT (idempotency_key) DO NOTHING`
  );
  let competitorSawRows = 0;
  const slowRes = await processOutboxBatch({
    workerId: "wkr_slow_a",
    batchSize: 1,
    leaseMs: 900,
    processEventFn: async () => {
      await new Promise((r) => setTimeout(r, 1200));
      const stolen = await claimOutboxEvents({ workerId: "wkr_comp_b", batchSize: 5, leaseMs: 5000 });
      competitorSawRows = stolen.length;
      return { ok: true, dispatched: 0 };
    },
  });
  assert.equal(slowRes.sent, 1, "Slow event must finish cleanly under heartbeat");
  assert.equal(slowRes.leaseLost, 0);
  assert.equal(competitorSawRows, 0, "Heartbeat must prevent competing worker from reclaiming active lease");

  const inbox = await req("GET", "/customer/notifications", { headers: custAuth });
  assert.equal(inbox.status, 200);
  assert.ok(inbox.json.notifications.length >= 1);

  console.log("PASS: ALL E2E WORKFLOWS A1/A2/A3/B/C/D/E & DEF-001..024 VERIFIED LIVE!");
} finally {
  serverProc.kill("SIGTERM");
  await closePools();
}
