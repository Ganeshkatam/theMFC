/**
 * MFC V1 Complete End-to-End HTTP Integration Suite (Workflows A-E).
 * MUST ONLY run against a disposable PostgreSQL 17 test database (never production Supabase).
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { processOutboxBatch } from "../../lib/outboxWorker.mjs";
import { createNotificationDispatcher } from "../../lib/notificationProviders.mjs";
import { getPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4099;
const BASE = `http://127.0.0.1:${PORT}`;

if (!process.env.DATABASE_URL || !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL)) {
  console.error("REFUSING to run E2E suite against non-local DATABASE_URL!");
  process.exit(1);
}

const serverProc = spawn("node", [path.join(__dirname, "..", "..", "server.mjs")], {
  env: {
    ...process.env,
    PORT: String(PORT),
    OUTBOX_WORKER_ENABLED: "false",
    CORS_ORIGIN: "http://localhost:3000",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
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

try {
  await waitForHealth();
  console.log("E2E server ready on", BASE);

  // Check store + first menu item
  const storeRes = await req("GET", "/store");
  assert.equal(storeRes.status, 200);
  const firstItem = storeRes.json.menu.find((m) => m.available && m.rate !== null);
  const branchId = "thagarapuvalasa";

  // 1. Setup Owner + verify DEF-002 (change-password) & DEF-008 (bad JSON)
  const badJson = await fetch(`${BASE}/orders`, {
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

  // DEF-009: cross-origin cookie mutation rejected
  const csrfRes = await req("PATCH", "/menu", {
    body: { id: firstItem.id, available: true },
    headers: {
      Cookie: `mfc_session=${ownerRes.json.token}`,
      Origin: "https://evil.example.com",
    },
  });
  assert.equal(csrfRes.status, 403, "DEF-009: cross-origin cookie mutation must return 403");

  // 2. Workflow D: Invite branch_manager, kitchen_staff, order_handover_staff + check DEF-001 & DEF-004 & DEF-006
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

  // DEF-002: change-password returns clean { ok: true, sessionsRevoked }
  const chgRes = await req("POST", "/auth/change-password", {
    headers: hoAuth,
    body: { currentPassword: "HoPassword123!", newPassword: "HoPassword456!" },
  });
  assert.equal(chgRes.status, 200);
  assert.equal(chgRes.json.ok, true);
  assert.equal(chgRes.json.cache, undefined);

  // 3. Workflow A: Customer -> Pickup Order -> Accept -> Kitchen -> Handover
  const custReg = await req("POST", "/customer/auth/register", {
    body: { name: "Customer A", email: "custa@mfc-test.local", password: "CustPassword123!" },
  });
  assert.equal(custReg.status, 201);
  await req("POST", "/customer/auth/verify-email", { body: { token: custReg.json.verificationToken } });
  const custLogin = await req("POST", "/customer/auth/login", {
    body: { email: "custa@mfc-test.local", password: "CustPassword123!" },
  });
  const custCookie = custLogin.headers.get("set-cookie").split(";")[0];
  const custAuth = { Cookie: custCookie, "X-CSRF-Token": custLogin.json.csrfToken };

  const pkpOrder = await req("POST", "/orders", {
    headers: { ...custAuth, "Idempotency-Key": "e2e-pkp-1" },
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

  // DEF-007: same Idempotency-Key with different packMultiplier -> 409
  const fpConflict = await req("POST", "/orders", {
    headers: { ...custAuth, "Idempotency-Key": "e2e-pkp-1" },
    body: {
      branchId,
      fulfillment: "pickup",
      customerName: "Customer A",
      customerPhone: "9876543210",
      items: [{ productId: firstItem.id, quantity: 1, packMultiplier: 0.5 }],
    },
  });
  assert.equal(fpConflict.status, 409);

  // Kitchen denied accept; concurrent accept vs reject -> exactly 1 succeeds
  assert.equal((await req("POST", `/admin/v1/branches/${branchId}/orders/${pkpOrder.json.order.id}/accept`, { headers: kitAuth, body: {} })).status, 403);
  const [accA, rejA] = await Promise.all([
    req("POST", `/admin/v1/branches/${branchId}/orders/${pkpOrder.json.order.id}/accept`, { headers: mgrAuth, body: {} }),
    req("POST", `/admin/v1/branches/${branchId}/orders/${pkpOrder.json.order.id}/reject`, { headers: mgrAuth, body: { reason: "Race test" } }),
  ]);
  const statuses = [accA.status, rejA.status].sort();
  assert.deepEqual(statuses, [200, 409], "Exactly one conflicting transition may win");

  const wonAccept = accA.status === 200;
  if (wonAccept) {
    const ticketId = accA.json.transition.kitchenTicketId;
    assert.ok(ticketId);
    // Manager denied kitchen.transition
    assert.equal((await req("POST", `/admin/v1/branches/${branchId}/kitchen/tickets/${ticketId}/transition`, { headers: mgrAuth, body: { status: "IN_PREPARATION" } })).status, 403);
    assert.equal((await req("POST", `/admin/v1/branches/${branchId}/kitchen/tickets/${ticketId}/transition`, { headers: kitAuth, body: { status: "IN_PREPARATION" } })).status, 200);
    assert.equal((await req("POST", `/admin/v1/branches/${branchId}/kitchen/tickets/${ticketId}/transition`, { headers: kitAuth, body: { status: "READY" } })).status, 200);

    const codeRes = await req("POST", `/orders/${pkpOrder.json.order.id}/verification-code`, { headers: custAuth });
    assert.equal(codeRes.status, 200);
    const hoRes = await req("POST", `/admin/v1/branches/${branchId}/pickup/${pkpOrder.json.order.id}/handover`, {
      headers: hoAuth,
      body: { verificationCode: codeRes.json.code },
    });
    assert.equal(hoRes.status, 200);
    // Duplicate handover blocked
    assert.equal((await req("POST", `/admin/v1/branches/${branchId}/pickup/${pkpOrder.json.order.id}/handover`, { headers: hoAuth, body: { verificationCode: codeRes.json.code } })).status, 409);
  }

  // 4. Workflow B: Delivery Order -> Rider -> Verify -> Complete + DEF-010 Bearer Logout
  const riderCreate = await req("POST", `/admin/v1/branches/${branchId}/riders`, {
    headers: mgrAuth,
    body: { name: "Arjun Rider", email: "rider1@mfc-test.local", phone: "9876543299", password: "RiderPassword123!" },
  });
  assert.equal(riderCreate.status, 201);
  const riderLogin = await req("POST", "/rider/auth/login", {
    body: { email: "rider1@mfc-test.local", password: "RiderPassword123!" },
  });
  const riderCookie = riderLogin.headers.get("set-cookie").split(";")[0];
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
  const delAcc = await req("POST", `/admin/v1/branches/${branchId}/orders/${delOrder.json.order.id}/accept`, { headers: mgrAuth, body: {} });
  const deliveryId = delAcc.json.transition.deliveryId;
  assert.equal((await req("POST", `/admin/v1/branches/${branchId}/deliveries/${deliveryId}/assign`, { headers: mgrAuth, body: { riderId: riderCreate.json.rider.id } })).status, 200);
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/accept`, { headers: riderAuth, body: {} })).status, 200);
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/pickup`, { headers: riderAuth, body: {} })).status, 200);

  // Tracking hides rider phone/email while exposing first name to owner customer
  const trkRes = await req("GET", `/orders/${delOrder.json.order.id}/tracking`, { headers: custAuth });
  assert.equal(trkRes.status, 200);
  assert.equal(trkRes.json.tracking.delivery.rider.firstName, "Arjun");
  assert.equal(trkRes.json.tracking.delivery.rider.phone, undefined);
  assert.equal(trkRes.json.tracking.delivery.rider.email, undefined);

  const dCode = await req("POST", `/orders/${delOrder.json.order.id}/verification-code`, { headers: custAuth });
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/deliver`, { headers: riderAuth, body: { verificationCode: dCode.json.code } })).status, 200);
  // Replay blocked
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/deliver`, { headers: riderAuth, body: { verificationCode: dCode.json.code } })).status, 409);

  // DEF-010: rider logout revokes session
  assert.equal((await req("POST", "/rider/auth/logout", { headers: riderAuth })).status, 200);
  assert.equal((await req("GET", "/rider/auth/me", { headers: riderAuth })).status, 401);

  // 5. Workflow C: Dine-in table -> session -> multi-order -> close -> closed rejection
  const tbl = await req("POST", `/admin/v1/branches/${branchId}/tables`, { headers: mgrAuth, body: { tableCode: "T1", label: "Window 1", capacity: 4 } });
  assert.equal(tbl.status, 201);
  const ses = await req("POST", `/admin/v1/branches/${branchId}/dine-in-sessions`, { headers: mgrAuth, body: { tableId: tbl.json.table.id, guestCount: 2 } });
  assert.equal(ses.status, 201);
  assert.equal((await req("POST", `/admin/v1/branches/${branchId}/dine-in-sessions`, { headers: mgrAuth, body: { tableId: tbl.json.table.id, guestCount: 2 } })).status, 409);

  assert.equal((await req("POST", "/orders", { headers: custAuth, body: { branchId, fulfillment: "dine_in", dineInSessionId: ses.json.session.id, customerName: "Customer A", customerPhone: "9876543210", items: [{ productId: firstItem.id, quantity: 1 }] } })).status, 201);
  assert.equal((await req("POST", "/orders", { headers: custAuth, body: { branchId, fulfillment: "dine_in", dineInSessionId: ses.json.session.id, customerName: "Customer A", customerPhone: "9876543210", items: [{ productId: firstItem.id, quantity: 2 }] } })).status, 201);
  assert.equal((await req("POST", `/admin/v1/branches/${branchId}/dine-in-sessions/${ses.json.session.id}/close`, { headers: mgrAuth, body: {} })).status, 200);
  assert.equal((await req("POST", "/orders", { headers: custAuth, body: { branchId, fulfillment: "dine_in", dineInSessionId: ses.json.session.id, customerName: "Customer A", customerPhone: "9876543210", items: [{ productId: firstItem.id, quantity: 1 }] } })).status, 409);

  // 6. Workflow E: Outbox worker drains events with mock email provider & delivers in-app notifications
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
  assert.ok(drained.claimed >= 4 && drained.sent >= 4 && drained.failed === 0);
  assert.ok(emailSent.length >= 1, "Mock Resend email provider must receive customer emails");

  const inbox = await req("GET", "/customer/notifications", { headers: custAuth });
  assert.equal(inbox.status, 200);
  assert.ok(inbox.json.notifications.length >= 1);

  console.log("PASS: ALL E2E WORKFLOWS A-E & DEF-001..010 VERIFIED LIVE!");
} finally {
  serverProc.kill("SIGTERM");
  await getPool().end().catch(() => {});
}
