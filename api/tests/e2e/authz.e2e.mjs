/**
 * MFC V1 Batch 18A — Live Behavioral Authorization Integration Tests.
 * Runs against a disposable local PostgreSQL 17 test database using the restricted
 * `mfc_app_role` runtime connection (MIGRATION_DATABASE_URL strictly stripped).
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4098;
const BASE = `http://127.0.0.1:${PORT}`;
const VERIFY_RESTRICTED = process.env.VERIFY_RESTRICTED_ROLE === "true";

if (!process.env.DATABASE_URL || !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL)) {
  console.error("REFUSING to run authz E2E suite against non-local DATABASE_URL!");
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

const RUN_TAG = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
const BRANCH_A = "thagarapuvalasa";
const BRANCH_B = "sangivalasa";

async function waitForHealth() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  console.error("Authz E2E server failed to start:\n" + serverLogs.join(""));
  throw new Error("Authz E2E server failed to become ready.");
}

async function req(method, urlPath, { body, headers = {}, ip } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(ip ? { "X-Forwarded-For": ip } : {}),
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

function assertNoLeak(text, label) {
  assert.doesNotMatch(
    text,
    /scrypt:|passwordHash|password_hash|token_hash|csrf_token_hash|ReferenceError|TypeError|SELECT\s+|INSERT\s+/i,
    `Response body leaked internal/sensitive details on: ${label}`
  );
}

function extractCookieValue(setCookie, name) {
  const match = new RegExp(`${name}=([^;]+)`).exec(setCookie || "");
  return match ? decodeURIComponent(match[1]) : "";
}

try {
  await waitForHealth();
  const pool = getPool();

  if (VERIFY_RESTRICTED) {
    const who = await pool.query(
      "SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user"
    );
    assert.equal(who.rows[0].current_user, "mfc_app_role", "authz E2E MUST run as mfc_app_role");
    assert.equal(who.rows[0].rolsuper, false);
    assert.equal(who.rows[0].rolbypassrls, false);
  }

  // Bootstrap or log in as Owner
  let ownerEmail = "owner@mfc-test.local";
  let ownerToken = "";
  const setupRes = await req("POST", "/auth/setup-owner", {
    ip: "10.18.0.1",
    body: { name: "MFC Owner", email: ownerEmail, password: "OwnerPassword123!" },
  });
  if (setupRes.status === 201) {
    ownerToken = setupRes.json.token;
  } else {
    const ownerRow = await pool.query("SELECT email FROM users WHERE role = 'owner' LIMIT 1");
    ownerEmail = ownerRow.rows[0].email;
    const loginRes = await req("POST", "/auth/login", {
      ip: "10.18.0.2",
      body: { email: ownerEmail, password: "OwnerPassword123!" },
    });
    assert.equal(loginRes.status, 200, "Owner login must succeed");
    ownerToken = loginRes.json.token;
  }
  const ownerAuth = { Authorization: `Bearer ${ownerToken}` };
  const ownerBefore = (
    await pool.query("SELECT id, role, active, password_hash FROM users WHERE email = $1", [
      ownerEmail,
    ])
  ).rows[0];

  // Store & first available item
  const storeRes = await req("GET", "/store");
  assert.equal(storeRes.status, 200);
  const firstItem = storeRes.json.menu.find((m) => m.available && m.rate !== null);

  // Invite Branch A branch_manager, kitchen_staff, order_handover_staff
  const bmEmail = `bm-${RUN_TAG}@mfc-test.local`;
  const kitEmail = `kit-${RUN_TAG}@mfc-test.local`;
  const hoEmail = `ho-${RUN_TAG}@mfc-test.local`;

  const invBm = await req("POST", `/admin/v1/branches/${BRANCH_A}/staff-invitations`, {
    headers: ownerAuth,
    body: { name: "BM A", email: bmEmail, role: "branch_manager" },
  });
  assert.equal(invBm.status, 201);
  assert.equal(
    (
      await req("POST", "/auth/invitations/accept", {
        ip: "10.18.1.1",
        body: { token: invBm.json.invitationToken, password: "BmPassword123!" },
      })
    ).status,
    200
  );
  const bmLogin = await req("POST", "/auth/login", {
    ip: "10.18.1.2",
    body: { email: bmEmail, password: "BmPassword123!" },
  });
  assert.equal(bmLogin.status, 200);
  const bmAuth = { Authorization: `Bearer ${bmLogin.json.token}` };
  const bmUserId = bmLogin.json.user.id;

  const invKit = await req("POST", `/admin/v1/branches/${BRANCH_A}/staff-invitations`, {
    headers: bmAuth,
    body: { name: "Chef A", email: kitEmail, role: "kitchen_staff" },
  });
  assert.equal(invKit.status, 201);
  // Test concurrent invitation acceptance: exactly 1 succeeds (200), 1 fails (400)
  const [acc1, acc2] = await Promise.all([
    req("POST", "/auth/invitations/accept", {
      ip: "10.18.2.1",
      body: { token: invKit.json.invitationToken, password: "KitPassword123!" },
    }),
    req("POST", "/auth/invitations/accept", {
      ip: "10.18.2.2",
      body: { token: invKit.json.invitationToken, password: "OtherPassword999!" },
    }),
  ]);
  const statuses = [acc1.status, acc2.status].sort();
  assert.deepEqual(statuses, [200, 400], "Concurrent invite accept must allow exactly 1 winner");
  const winnerPw = acc1.status === 200 ? "KitPassword123!" : "OtherPassword999!";
  const kitLogin = await req("POST", "/auth/login", {
    ip: "10.18.2.3",
    body: { email: kitEmail, password: winnerPw },
  });
  assert.equal(kitLogin.status, 200);
  const kitAuth = { Authorization: `Bearer ${kitLogin.json.token}` };

  const invHo = await req("POST", `/admin/v1/branches/${BRANCH_A}/staff-invitations`, {
    headers: bmAuth,
    body: { name: "HO A", email: hoEmail, role: "order_handover_staff" },
  });
  assert.equal(invHo.status, 201);
  assert.equal(
    (
      await req("POST", "/auth/invitations/accept", {
        ip: "10.18.3.1",
        body: { token: invHo.json.invitationToken, password: "HoPassword123!" },
      })
    ).status,
    200
  );
  const hoLogin = await req("POST", "/auth/login", {
    ip: "10.18.3.2",
    body: { email: hoEmail, password: "HoPassword123!" },
  });
  assert.equal(hoLogin.status, 200);
  const hoAuth = { Authorization: `Bearer ${hoLogin.json.token}` };
  console.log("PASS: concurrent invitation acceptance (exactly one 200, one 400)");

  // 1. Owner vs manager branch scope + staff attempting owner-only analytics
  assert.equal((await req("GET", "/admin/orders", { headers: ownerAuth })).status, 200);
  assert.equal((await req("GET", "/admin/analytics/overview", { headers: ownerAuth })).status, 200);
  assert.equal(
    (await req("GET", `/admin/analytics/overview?branchId=${BRANCH_A}`, { headers: bmAuth })).status,
    200
  );
  const bmCrossAnalytics = await req("GET", `/admin/analytics/overview?branchId=${BRANCH_B}`, {
    headers: bmAuth,
  });
  assert.equal(bmCrossAnalytics.status, 403);
  assertNoLeak(bmCrossAnalytics.text, "bm cross-branch analytics");

  for (const [label, auth] of [
    ["kitchen_staff", kitAuth],
    ["order_handover_staff", hoAuth],
  ]) {
    const aRes = await req("GET", `/admin/analytics/overview?branchId=${BRANCH_A}`, {
      headers: auth,
    });
    assert.equal(aRes.status, 403, `${label} must be denied analytics`);
    assertNoLeak(aRes.text, `${label} analytics`);

    const pRes = await req("PATCH", "/branches", {
      headers: auth,
      body: { id: BRANCH_A, primaryPhone: "0000000000" },
    });
    assert.equal(pRes.status, 403, `${label} must be denied PATCH /branches`);
    assertNoLeak(pRes.text, `${label} PATCH /branches`);
  }

  // kitchen_staff must also be denied GET /admin/orders
  assert.equal(
    (await req("GET", `/admin/orders?branchId=${BRANCH_A}`, { headers: kitAuth })).status,
    403
  );
  console.log("PASS: owner vs manager scope and staff denied owner/manager analytics & PATCH /branches");

  // 2. Cross-branch PATCH /branches (must NOT mutate Branch B phone!)
  const branchBBefore = (
    await pool.query("SELECT primary_phone FROM branches WHERE id = $1", [BRANCH_B])
  ).rows[0];
  const crossPatch = await req("PATCH", "/branches", {
    headers: bmAuth,
    body: { id: BRANCH_B, primaryPhone: "9999999999" },
  });
  assert.equal(crossPatch.status, 403);
  assertNoLeak(crossPatch.text, "cross-branch PATCH /branches");
  const branchBAfter = (
    await pool.query("SELECT primary_phone FROM branches WHERE id = $1", [BRANCH_B])
  ).rows[0];
  assert.equal(branchBAfter.primary_phone, branchBBefore.primary_phone, "Branch B must not mutate");
  console.log("PASS: cross-branch PATCH /branches denied with zero DB mutation");

  // 3. Existing owner invitation attempt (must be 403; owner password_hash & role unchanged)
  const invOwner = await req("POST", `/admin/v1/branches/${BRANCH_A}/staff-invitations`, {
    headers: bmAuth,
    body: { name: "Fake Owner", email: ownerEmail, role: "order_handover_staff" },
  });
  assert.equal(invOwner.status, 403);
  assertNoLeak(invOwner.text, "owner invitation attempt");
  const ownerAfter = (
    await pool.query("SELECT id, role, active, password_hash FROM users WHERE id = $1", [
      ownerBefore.id,
    ])
  ).rows[0];
  assert.equal(ownerAfter.password_hash, ownerBefore.password_hash);
  assert.equal(ownerAfter.role, "owner");

  // 4. Active-user invitation attempt (must NOT overwrite active user's password_hash!)
  const hoBefore = (
    await pool.query("SELECT id, password_hash FROM users WHERE email = $1", [hoEmail])
  ).rows[0];
  const invActive = await req("POST", `/admin/v1/branches/${BRANCH_B}/staff-invitations`, {
    headers: ownerAuth,
    body: { name: "HO Active", email: hoEmail, role: "order_handover_staff" },
  });
  assert.equal(invActive.status, 201);
  const accActive = await req("POST", "/auth/invitations/accept", {
    ip: "10.18.4.1",
    body: { token: invActive.json.invitationToken, password: "AttemptedOverwrite999!" },
  });
  assert.equal(accActive.status, 200);
  const hoAfter = (
    await pool.query("SELECT id, password_hash FROM users WHERE id = $1", [hoBefore.id])
  ).rows[0];
  assert.equal(
    hoAfter.password_hash,
    hoBefore.password_hash,
    "Accepting second-branch invite MUST NOT overwrite active user's password_hash"
  );
  console.log("PASS: owner invite rejected & active-user password_hash preserved");

  // 5. Non-owner branch_manager invitation attempt (403, no invitation row created)
  const peerEmail = `peer-bm-${RUN_TAG}@mfc-test.local`;
  const invCountBefore = Number(
    (await pool.query("SELECT COUNT(*) AS c FROM staff_invitations")).rows[0].c
  );
  const invPeerBm = await req("POST", `/admin/v1/branches/${BRANCH_A}/staff-invitations`, {
    headers: bmAuth,
    body: { name: "Peer BM", email: peerEmail, role: "branch_manager" },
  });
  assert.equal(invPeerBm.status, 403);
  assertNoLeak(invPeerBm.text, "non-owner branch_manager invite");
  const invCountAfter = Number(
    (await pool.query("SELECT COUNT(*) AS c FROM staff_invitations")).rows[0].c
  );
  assert.equal(invCountAfter, invCountBefore);

  // 6. Self-role escalation attempt (403, membership unchanged)
  const selfEsc = await req("PATCH", `/admin/v1/branches/${BRANCH_A}/staff-memberships/${bmUserId}`, {
    headers: bmAuth,
    body: { role: "branch_manager", status: "active", extraPermissions: ["kitchen.transition"] },
  });
  assert.equal(selfEsc.status, 403);
  assertNoLeak(selfEsc.text, "self-role escalation");
  const bmMemAfter = (
    await pool.query(
      "SELECT role, status, extra_permissions FROM staff_branch_memberships WHERE user_id = $1 AND branch_id = $2",
      [bmUserId, BRANCH_A]
    )
  ).rows[0];
  assert.equal(bmMemAfter.role, "branch_manager");
  assert.equal(bmMemAfter.status, "active");
  assert.deepEqual(bmMemAfter.extra_permissions, []);
  console.log("PASS: non-owner BM invite and self-role escalation blocked with zero mutation");

  // 7. Customer auth + verification-code CSRF enforcement + Guest X-Order-Token + TDZ regression
  const custEmail = `cust-b18-${RUN_TAG}@mfc-test.local`;
  const regCust = await req("POST", "/customer/auth/register", {
    ip: "10.18.5.1",
    body: { name: "Cust B18", email: custEmail, password: "CustPassword123!" },
  });
  assert.equal(regCust.status, 201);
  assert.equal(
    (
      await req("POST", "/customer/auth/verify-email", {
        body: { token: regCust.json.verificationToken },
      })
    ).status,
    200
  );
  const custLogin = await req("POST", "/customer/auth/login", {
    ip: "10.18.5.2",
    body: { email: custEmail, password: "CustPassword123!" },
  });
  assert.equal(custLogin.status, 200);
  const custCookie = `mfc_customer_session=${encodeURIComponent(
    extractCookieValue(custLogin.headers.get("set-cookie"), "mfc_customer_session")
  )}`;
  const custCsrf = custLogin.json.csrfToken;
  const custNoCsrf = { Cookie: custCookie };
  const custAuth = { Cookie: custCookie, "X-CSRF-Token": custCsrf };

  // Create & accept customer order
  const ordRes = await req("POST", "/orders", {
    headers: custAuth,
    body: {
      branchId: BRANCH_A,
      fulfillment: "pickup",
      customerName: "Cust B18",
      customerPhone: "9876543210",
      items: [{ productId: firstItem.id, quantity: 1 }],
    },
  });
  assert.equal(ordRes.status, 201);
  const orderId = ordRes.json.order.id;
  const guestOrderToken = ordRes.json.accessToken;
  assert.equal(
    (
      await req("POST", `/admin/v1/branches/${BRANCH_A}/orders/${orderId}/accept`, {
        headers: bmAuth,
        body: { expectedStatus: "SUBMITTED" },
      })
    ).status,
    200
  );

  // Cookie-auth WITHOUT CSRF -> 403
  const vcNoCsrf = await req("POST", `/orders/${orderId}/verification-code`, {
    headers: custNoCsrf,
  });
  assert.equal(vcNoCsrf.status, 403, "Cookie-auth verification-code MUST require CSRF");
  assertNoLeak(vcNoCsrf.text, "verification-code no CSRF");

  // Guest with wrong X-Order-Token -> 403
  assert.equal(
    (
      await req("POST", `/orders/${orderId}/verification-code`, {
        headers: { "X-Order-Token": "wrong_order_token_123456" },
      })
    ).status,
    403
  );

  // Guest with valid X-Order-Token (no cookie/CSRF) -> 200
  const vcGuest = await req("POST", `/orders/${orderId}/verification-code`, {
    headers: { "X-Order-Token": guestOrderToken },
  });
  assert.equal(vcGuest.status, 200);
  assert.match(vcGuest.json.code, /^\d{6}$/);

  // Customer cookie WITH valid CSRF -> 200
  const vcCsrf = await req("POST", `/orders/${orderId}/verification-code`, {
    headers: custAuth,
  });
  assert.equal(vcCsrf.status, 200);
  assert.match(vcCsrf.json.code, /^\d{6}$/);

  // TDZ regression checks on all 4 previously affected customer routes (must NEVER return 500)
  for (const [m, p, b] of [
    ["POST", "/customer/notifications/nonexistent_id/read", {}],
    ["PATCH", "/customer/notification-preferences", { inAppEnabled: true }],
    ["POST", "/customer/me/push-token", { token: `tok_tdz_${RUN_TAG}_123456`, platform: "web" }],
    ["DELETE", "/customer/me/push-token", { token: `tok_tdz_${RUN_TAG}_123456` }],
  ]) {
    const noCsrfRes = await req(m, p, { headers: custNoCsrf, body: b });
    assert.equal(noCsrfRes.status, 403, `TDZ check (no CSRF): ${m} ${p} must return 403, not 500`);
    assertNoLeak(noCsrfRes.text, `${m} ${p} no CSRF`);

    const withCsrfRes = await req(m, p, { headers: custAuth, body: b });
    assert.notEqual(withCsrfRes.status, 500, `TDZ check (with CSRF): ${m} ${p} must not 500`);
    assert.ok(
      [200, 404].includes(withCsrfRes.status),
      `Expected 200 or 404 for ${m} ${p}, got ${withCsrfRes.status}`
    );
  }
  console.log("PASS: verification-code CSRF, guest order token, and 4 customer TDZ regression checks");

  // 8. Invitation acceptance rate-limit exhaustion & Retry-After header
  const rlIp = `10.18.9.${Math.floor(Math.random() * 200) + 1}`;
  let hit429 = null;
  for (let i = 0; i < 20; i++) {
    const r = await req("POST", "/auth/invitations/accept", {
      ip: rlIp,
      body: { token: "invalid_tok_for_rl_test", password: "ValidPassword123!" },
    });
    if (r.status === 429) {
      hit429 = r;
      break;
    }
  }
  assert.ok(hit429, "Invitation accept endpoint MUST return 429 after repeated failures");
  assert.match(hit429.headers.get("retry-after") || "", /^\d+$/);
  assertNoLeak(hit429.text, "invitation rate limit 429");
  console.log("PASS: invitation rate-limit exhaustion returned 429 with Retry-After");

  console.log("PASS: ALL BATCH 18A LIVE RESTRICTED-ROLE AUTHORIZATION TESTS PASSED!");
} finally {
  serverProc.kill("SIGTERM");
  await closePools();
}
