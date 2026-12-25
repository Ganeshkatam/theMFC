/**
 * MFC V1 Batch 19B — Real PostgreSQL + HTTP Behavioral Integration Tests.
 * Covers B19-006, B19-007, B19-008, and B19-009 under restricted `mfc_app_role`.
 * Refuses non-localhost DATABASE_URL so production can never be touched.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4096;
const BASE = `http://127.0.0.1:${PORT}`;
const TRUSTED_ORIGIN = "http://localhost:3000";

if (!process.env.DATABASE_URL || !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL)) {
  console.error("REFUSING to run Batch 19B E2E suite against non-local DATABASE_URL!");
  process.exit(1);
}

const serverEnv = {
  ...process.env,
  PORT: String(PORT),
  OUTBOX_WORKER_ENABLED: "false",
  RUN_MIGRATIONS_ON_STARTUP: "false",
  CORS_ORIGIN: `${TRUSTED_ORIGIN},http://localhost:3001`,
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
  throw new Error("Batch 19B E2E server did not become ready.");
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

function extractCookie(setCookieHeader, name) {
  const raw = Array.isArray(setCookieHeader) ? setCookieHeader.join("; ") : String(setCookieHeader || "");
  const m = raw.match(new RegExp(`${name}=([^;]+)`));
  return m ? `${name}=${m[1]}` : "";
}

const RUN_ID = crypto.randomBytes(4).toString("hex");
const PASS = "TestPass123!";

try {
  await waitForHealth();
  const pool = getPool();

  const globalStore = await req("GET", "/store");
  assert.equal(globalStore.status, 200);
  const branchA = globalStore.json.branches[0].id;
  const branchB = globalStore.json.branches[1].id;
  const itemA = globalStore.json.menu.find((m) => m.available && typeof m.rate === "number");
  const itemB = globalStore.json.menu.find((m) => m.available && m.id !== itemA.id);
  assert.ok(branchA && branchB && itemA && itemB);

  // Seed owner & kitchen staff (with active branchA + revoked branchB membership)
  const ownerId = `usr_o19b_${RUN_ID}`;
  const ownerEmail = `owner_19b_${RUN_ID}@mfc.test`;
  const chefId = `usr_c19b_${RUN_ID}`;
  const chefEmail = `chef_19b_${RUN_ID}@mfc.test`;
  await pool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
     VALUES ($1, 'Owner 19B', $2, $3, 'owner', NULL, TRUE),
            ($4, 'Chef 19B', $5, $3, 'manager', NULL, TRUE)`,
    [ownerId, ownerEmail, hashPw(PASS), chefId, chefEmail]
  );
  await pool.query(
    `INSERT INTO staff_branch_memberships (id, user_id, branch_id, role, status)
     VALUES ($1, $2, $3, 'kitchen_staff', 'active'),
            ($4, $2, $5, 'branch_manager', 'revoked')`,
    [`sbm_a_${RUN_ID}`, chefId, branchA, `sbm_b_${RUN_ID}`, branchB]
  );

  // --- B19-006: /auth/login and /auth/me return ONLY active memberships ---
  const chefLogin = await req("POST", "/auth/login", {
    body: { email: chefEmail, password: PASS },
  });
  assert.equal(chefLogin.status, 200, chefLogin.text);
  assert.equal(chefLogin.json.user.memberships.length, 1, "Only active membership must be returned");
  assert.equal(chefLogin.json.user.memberships[0].branchId, branchA);
  assert.equal(chefLogin.json.user.memberships[0].role, "kitchen_staff");
  assert.equal(chefLogin.json.user.branchId, branchA);

  const chefAuth = { Authorization: `Bearer ${chefLogin.json.token}` };
  const chefMe = await req("GET", "/auth/me", { headers: chefAuth });
  assert.equal(chefMe.status, 200);
  assert.equal(chefMe.json.user.memberships.length, 1);
  assert.equal(chefMe.json.user.memberships[0].role, "kitchen_staff");

  // Kitchen staff MUST still be denied analytics & cross-branch kitchen
  assert.equal(
    (await req("GET", `/admin/analytics/overview?branchId=${branchA}`, { headers: chefAuth })).status,
    403
  );
  assert.equal(
    (await req("GET", `/admin/v1/branches/${branchB}/kitchen/tickets`, { headers: chefAuth })).status,
    403
  );

  const ownerLogin = await req("POST", "/auth/login", {
    body: { email: ownerEmail, password: PASS },
  });
  assert.equal(ownerLogin.status, 200);
  const ownerAuth = { Authorization: `Bearer ${ownerLogin.json.token}` };
  assert.equal(ownerLogin.json.user.role, "owner");

  // --- B19-007: Enriched pickup & delivery queues ---
  const riderRes = await req("POST", `/admin/v1/branches/${branchA}/riders`, {
    headers: ownerAuth,
    body: {
      name: "Queue Rider",
      email: `qr_${RUN_ID}@mfc.test`,
      phone: `96${String(Math.floor(10000000 + Math.random() * 89999999))}`,
      password: PASS,
    },
  });
  assert.equal(riderRes.status, 201, riderRes.text);
  const rider = riderRes.json.rider;
  const rLogin = await req("POST", "/rider/auth/login", {
    body: { email: rider.email, password: PASS },
  });
  await req("PATCH", "/rider/me/availability", {
    headers: { Authorization: `Bearer ${rLogin.json.token}` },
    body: { available: true },
  });

  // Seed authenticated customer upfront (required for ALL new orders under ACC-001)
  const custEmail = `cust_19b_${RUN_ID}@mfc.test`;
  const custId = `cust_${RUN_ID}`;
  await pool.query(
    `INSERT INTO customers (id, name, email, password_hash, email_verified, active)
     VALUES ($1, 'Customer 19B', $2, $3, TRUE, TRUE)`,
    [custId, custEmail, hashPw(PASS)]
  );
  const cLogin = await req("POST", "/customer/auth/login", {
    body: { email: custEmail, password: PASS },
  });
  assert.equal(cLogin.status, 200, cLogin.text);
  const custCookie = extractCookie(cLogin.headers.get("set-cookie"), "mfc_customer_session");
  assert.ok(custCookie);
  const initialCsrf = cLogin.json.csrfToken;
  assert.ok(initialCsrf);
  const custAuth19b = { Cookie: custCookie, "X-CSRF-Token": initialCsrf };

  // Delivery order -> accept -> assign rider
  const dOrd = await req("POST", "/orders", {
    headers: custAuth19b,
    body: {
      fulfillment: "delivery",
      branchId: branchA,
      customerName: "Priya Delivery",
      customerPhone: "9876543212",
      deliveryAddress: "45 Beach Road, Vizag",
      instructions: "Ring bell twice",
      items: [{ productId: itemA.id, quantity: 2 }],
    },
  });
  assert.equal(dOrd.status, 201, dOrd.text);
  const dAcc = await req("POST", `/admin/v1/branches/${branchA}/orders/${dOrd.json.order.id}/accept`, {
    headers: ownerAuth,
    body: { expectedStatus: "SUBMITTED" },
  });
  assert.equal(dAcc.status, 200, dAcc.text);
  await req("POST", `/admin/v1/branches/${branchA}/deliveries/${dAcc.json.transition.deliveryId}/assign`, {
    headers: ownerAuth,
    body: { riderId: rider.id },
  });

  const delQueue = await req("GET", `/admin/v1/branches/${branchA}/deliveries`, {
    headers: ownerAuth,
  });
  assert.equal(delQueue.status, 200);
  const dRow = delQueue.json.deliveries.find((d) => d.orderId === dOrd.json.order.id);
  assert.ok(dRow);
  assert.equal(dRow.customerName, "Priya Delivery");
  assert.equal(dRow.customerPhone, "9876543212");
  assert.equal(dRow.deliveryAddress, "45 Beach Road, Vizag");
  assert.equal(dRow.riderName, "Queue Rider");
  assert.equal(dRow.instructions, "Ring bell twice");
  assert.ok(Array.isArray(dRow.lines) && dRow.lines.length === 1 && dRow.lines[0].name === itemA.name);
  assert.equal(typeof dRow.knownSubtotal, "number");
  assert.equal("verification_code_hash" in dRow, false);
  assert.equal("verificationCodeHash" in dRow, false);
  assert.equal("passwordHash" in dRow, false);

  // Pickup order -> accept -> kitchen READY -> check pickup queue
  const pOrd = await req("POST", "/orders", {
    headers: custAuth19b,
    body: {
      fulfillment: "pickup",
      branchId: branchA,
      customerName: "Ravi Pickup",
      customerPhone: "9876543213",
      instructions: "No plastic bag",
      items: [{ productId: itemA.id, quantity: 1 }],
    },
  });
  assert.equal(pOrd.status, 201, pOrd.text);
  const pAcc = await req("POST", `/admin/v1/branches/${branchA}/orders/${pOrd.json.order.id}/accept`, {
    headers: ownerAuth,
    body: { expectedStatus: "SUBMITTED" },
  });
  assert.equal(pAcc.status, 200, pAcc.text);
  const ticketId = pAcc.json.transition.kitchenTicketId;
  await req("POST", `/admin/v1/branches/${branchA}/kitchen/tickets/${ticketId}/transition`, {
    headers: ownerAuth,
    body: { status: "IN_PREPARATION", expectedStatus: "QUEUED" },
  });
  await req("POST", `/admin/v1/branches/${branchA}/kitchen/tickets/${ticketId}/transition`, {
    headers: ownerAuth,
    body: { status: "READY", expectedStatus: "IN_PREPARATION" },
  });

  const pQueue = await req("GET", `/admin/v1/branches/${branchA}/pickup-queue`, {
    headers: ownerAuth,
  });
  assert.equal(pQueue.status, 200);
  const pRow = pQueue.json.queue.find((q) => q.orderId === pOrd.json.order.id);
  assert.ok(pRow);
  assert.equal(pRow.customerName, "Ravi Pickup");
  assert.equal(pRow.customerPhone, "9876543213");
  assert.equal(pRow.instructions, "No plastic bag");
  assert.ok(Array.isArray(pRow.lines) && pRow.lines.length === 1 && pRow.lines[0].name === itemA.name);
  assert.equal(typeof pRow.knownSubtotal, "number");
  assert.equal("verificationCodeHash" in pRow, false);

  // --- B19-008: Branch-aware /store and /menu ---
  const storeBBefore = await req("GET", `/store?branchId=${branchB}`);
  assert.equal(storeBBefore.status, 200);
  const itemABeforeB = storeBBefore.json.menu.find((m) => m.id === itemA.id);
  const customRate = itemA.rate + 75;
  await req("PATCH", `/admin/v1/branches/${branchA}/catalogue/items/${itemA.id}`, {
    headers: ownerAuth,
    body: { overrideRate: customRate, available: false, reason: "Test override" },
  });
  await req("PATCH", `/admin/v1/branches/${branchA}/catalogue/items/${itemB.id}`, {
    headers: ownerAuth,
    body: { visible: false, reason: "Hidden in branch A" },
  });

  try {
    const storeA = await req("GET", `/store?branchId=${branchA}`);
    assert.equal(storeA.status, 200);
    assert.equal(storeA.json.branchId, branchA);
    assert.ok(String(storeA.headers.get("cache-control") || "").includes("no-store"));
    const sAItemA = storeA.json.menu.find((m) => m.id === itemA.id);
    assert.equal(sAItemA.rate, customRate);
    assert.equal(sAItemA.available, false);
    assert.equal(storeA.json.menu.some((m) => m.id === itemB.id), false, "Hidden item must be excluded");

    const menuA = await req("GET", `/menu?branchId=${branchA}&availableOnly=true`);
    assert.equal(menuA.status, 200);
    assert.equal(menuA.json.items.some((m) => m.id === itemA.id), false);
    assert.equal(menuA.json.items.some((m) => m.id === itemB.id), false);

    // Branch B unaffected by Branch A override
    const storeB = await req("GET", `/store?branchId=${branchB}`);
    assert.equal(storeB.status, 200);
    assert.equal(storeB.json.menu.find((m) => m.id === itemA.id).rate, itemABeforeB.rate);
    assert.equal(storeB.json.menu.find((m) => m.id === itemA.id).available, true);
    assert.equal(storeB.json.menu.some((m) => m.id === itemB.id), true);

    // Unknown branch returns 404 (never silently falls back to global prices)
    assert.equal((await req("GET", "/store?branchId=no-such-branch")).status, 404);
    assert.equal((await req("GET", "/menu?branchId=no-such-branch")).status, 404);
  } finally {
    // Restore branch A overrides so subsequent E2E suites see clean catalogue state
    await pool
      .query(
        "DELETE FROM branch_menu_item_overrides WHERE branch_id = $1 AND menu_item_id = ANY($2)",
        [branchA, [itemA.id, itemB.id]]
      )
      .catch(() => {});
  }

  // --- B19-009: Customer CSRF refresh + strict Origin enforcement + B19-001 regression check ---
  // Untrusted / missing origin MUST be rejected (403)
  assert.equal(
    (await req("POST", "/customer/auth/refresh-csrf", { headers: { Cookie: custCookie } })).status,
    403
  );
  assert.equal(
    (await req("POST", "/customer/auth/refresh-csrf", {
      headers: { Cookie: custCookie, Origin: "https://evil.example.com" },
    })).status,
    403
  );

  // Trusted origin rotates CSRF token
  const rotated = await req("POST", "/customer/auth/refresh-csrf", {
    headers: { Cookie: custCookie, Origin: TRUSTED_ORIGIN },
  });
  assert.equal(rotated.status, 200, rotated.text);
  const newCsrf = rotated.json.csrfToken;
  assert.ok(newCsrf && newCsrf !== initialCsrf);

  // Old CSRF token MUST fail on state mutation (403)
  const oldMut = await req("PATCH", "/customer/notification-preferences", {
    headers: { Cookie: custCookie, "X-CSRF-Token": initialCsrf },
    body: { emailEnabled: false },
  });
  assert.equal(oldMut.status, 403);

  // New CSRF token MUST succeed on state mutation (200)
  const newMut = await req("PATCH", "/customer/notification-preferences", {
    headers: { Cookie: custCookie, "X-CSRF-Token": newCsrf },
    body: { emailEnabled: false },
  });
  assert.equal(newMut.status, 200);

  // Confirm B19-001: owner can GET /orders/:id/tracking with cookie ONLY (no CSRF header!)
  const custOrd = await req("POST", "/orders", {
    headers: { Cookie: custCookie },
    body: {
      fulfillment: "pickup",
      branchId: branchB,
      customerName: "Customer 19B",
      customerPhone: "9876543214",
      items: [{ productId: itemB.id, quantity: 1 }],
    },
  });
  assert.equal(custOrd.status, 201, custOrd.text);
  const trackingNoCsrf = await req("GET", `/orders/${custOrd.json.order.id}/tracking`, {
    headers: { Cookie: custCookie },
  });
  assert.equal(trackingNoCsrf.status, 200, trackingNoCsrf.text);
  assert.ok(trackingNoCsrf.json.tracking);

  console.log("PASS: Batch 19B real PostgreSQL + HTTP integration tests passed!");
} finally {
  serverProc.kill("SIGTERM");
  await closePools().catch(() => {});
}
