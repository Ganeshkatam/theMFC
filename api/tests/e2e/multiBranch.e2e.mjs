/**
 * MFC V1 Multi-Branch Single-Order Orchestration E2E Suite (Migration 020).
 *
 * Tests against real disposable PostgreSQL under restricted `mfc_app_role`:
 *  1. V1 branch exclusion (`pydibhimavaram` excluded from /branches, /store, /menu,
 *     /orders/quote, /orders parent & per-item, and rider assignment authorization)
 *  2. Multi-branch single parent order (`thagarapuvalasa` + `sangivalasa`)
 *  3. Branch staff isolation on order fulfilment groups
 *  4. Two kitchen tickets under one parent order + ONE single delivery + 2 delivery_stops
 *  5. Decision 1: participating branch manager assign/reassign + concurrent serialization
 *     + unrelated branch manager 403 + zero duplicate deliveries
 *  6. Stop collection gating before PICKED_UP + full parent COD collection + completion
 *  7. Decision 2: atomic whole-order rejection cancels other group, kitchen ticket,
 *     delivery stops, delivery, assignment, blocks all follow-up actions & COD, notifies
 *     customer, and surfaces rejected state + reason on customer tracking.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, getPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4097;
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = "http://localhost:3000";

if (
  !process.env.DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL) ||
  !process.env.MIGRATION_DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.MIGRATION_DATABASE_URL)
) {
  console.error("REFUSING to run multiBranch E2E without localhost DATABASE_URL and MIGRATION_DATABASE_URL!");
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
  throw new Error("multiBranch E2E server failed to start.");
}

const SUITE_IP_BASE = `10.20.${crypto.randomInt(1, 250)}`;
let ipCounter = 1;
const nextIp = () => `${SUITE_IP_BASE}.${Math.min(254, ipCounter++)}`;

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
const PASS = "MultiPass123!";
const BRANCH_A = "thagarapuvalasa";
const BRANCH_B = "sangivalasa";
const EXCLUDED = "pydibhimavaram";
let origBranchSettings = [];

try {
  await waitForHealth();
  const migPool = getMigrationPool();
  const appPool = getPool();

  // Ensure participating branches exist and pick 2 distinct priced available items
  const items = (
    await migPool.query(
      "SELECT id, name, rate FROM menu_items WHERE available = TRUE AND rate IS NOT NULL ORDER BY id ASC LIMIT 2"
    )
  ).rows;
  assert.equal(items.length, 2);
  const itemA = items[0];
  const itemB = items[1];
  const expectedTotal = Number(itemA.rate) + Number(itemB.rate);

  origBranchSettings = (
    await migPool.query(
      "SELECT id, cod_enabled, delivery_radius_km FROM branches WHERE id = ANY($1::text[])",
      [[BRANCH_A, BRANCH_B]]
    )
  ).rows;
  await migPool.query(
    "UPDATE branches SET cod_enabled = TRUE, delivery_radius_km = 10 WHERE id = ANY($1::text[])",
    [[BRANCH_A, BRANCH_B]]
  );

  const bARow = (await migPool.query("SELECT latitude, longitude FROM branches WHERE id = $1", [BRANCH_A])).rows[0];
  const lat = Number(bARow.latitude ?? 17.9265);
  const lng = Number(bARow.longitude ?? 83.4285);

  // Ensure legacy inactive excluded branch fixture exists for V1 exclusion assertions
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

  // Seed owner, manager A, manager B, manager excluded (pydibhimavaram), kitchen A, kitchen B, customer
  const pwHash = hashPw(PASS);
  const uOwner = `usr_mbo_${RUN_ID}`;
  const uMgrA = `usr_mbma_${RUN_ID}`;
  const uMgrB = `usr_mbmb_${RUN_ID}`;
  const uMgrX = `usr_mbmx_${RUN_ID}`;
  const uKitA = `usr_mbka_${RUN_ID}`;
  const uKitB = `usr_mbkb_${RUN_ID}`;

  await migPool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
     VALUES ($1,'MB Owner',$7,$13,'owner',NULL,TRUE),
            ($2,'MB MgrA',$8,$13,'manager',$14,TRUE),
            ($3,'MB MgrB',$9,$13,'manager',$15,TRUE),
            ($4,'MB MgrX',$10,$13,'manager',$16,TRUE),
            ($5,'MB KitA',$11,$13,'manager',$14,TRUE),
            ($6,'MB KitB',$12,$13,'manager',$15,TRUE)`,
    [
      uOwner, uMgrA, uMgrB, uMgrX, uKitA, uKitB,
      `mbo_${RUN_ID}@mfc.test`, `mbma_${RUN_ID}@mfc.test`, `mbmb_${RUN_ID}@mfc.test`,
      `mbmx_${RUN_ID}@mfc.test`, `mbka_${RUN_ID}@mfc.test`, `mbkb_${RUN_ID}@mfc.test`,
      pwHash, BRANCH_A, BRANCH_B, EXCLUDED,
    ]
  );
  await migPool.query(
    `INSERT INTO staff_branch_memberships (id, user_id, branch_id, role, status)
     VALUES ($1,$6,$11,'branch_manager','active'),
            ($2,$7,$12,'branch_manager','active'),
            ($3,$8,$13,'branch_manager','active'),
            ($4,$9,$11,'kitchen_staff','active'),
            ($5,$10,$12,'kitchen_staff','active')`,
    [
      `sm1_${RUN_ID}`, `sm2_${RUN_ID}`, `sm3_${RUN_ID}`, `sm4_${RUN_ID}`, `sm5_${RUN_ID}`,
      uMgrA, uMgrB, uMgrX, uKitA, uKitB,
      BRANCH_A, BRANCH_B, EXCLUDED,
    ]
  );

  const login = async (email) => {
    const r = await req("POST", "/auth/login", { ip: nextIp(), body: { email, password: PASS } });
    assert.equal(r.status, 200, `login failed for ${email}: ${r.text}`);
    return { Authorization: `Bearer ${r.json.token}` };
  };
  const ownerHdr = await login(`mbo_${RUN_ID}@mfc.test`);
  const mgrAHdr = await login(`mbma_${RUN_ID}@mfc.test`);
  const mgrBHdr = await login(`mbmb_${RUN_ID}@mfc.test`);
  const mgrXHdr = await login(`mbmx_${RUN_ID}@mfc.test`);
  const kitAHdr = await login(`mbka_${RUN_ID}@mfc.test`);
  const kitBHdr = await login(`mbkb_${RUN_ID}@mfc.test`);

  // Register & verify customer
  const custEmail = `mb_cust_${RUN_ID}@mfc.test`;
  const reg = await req("POST", "/customer/auth/register", {
    ip: nextIp(),
    headers: { Origin: ORIGIN },
    body: { name: "MB Customer", email: custEmail, phone: "9876543210", password: PASS },
  });
  assert.equal(reg.status, 201);
  const custId = reg.json.customer.id;
  await migPool.query("UPDATE customers SET email_verified = TRUE WHERE id = $1", [custId]);
  const cLogin = await req("POST", "/customer/auth/login", {
    ip: nextIp(),
    headers: { Origin: ORIGIN },
    body: { email: custEmail, password: PASS },
  });
  assert.equal(cLogin.status, 200);
  const custCookie = cookiePair(cLogin);
  const custCsrf = cLogin.json.csrfToken;
  const custHdr = { Cookie: custCookie, "X-CSRF-Token": custCsrf, Origin: ORIGIN };

  // Create 2 online riders (rider 1 in Branch A, rider 2 in Branch B)
  const phoneSeed = String(crypto.randomInt(10000000, 99999999));
  const r1Res = await req("POST", `/admin/v1/branches/${BRANCH_A}/riders`, {
    headers: ownerHdr,
    body: { name: "MB Rider 1", email: `mbr1_${RUN_ID}@mfc.test`, phone: `91${phoneSeed}`, password: PASS },
  });
  assert.equal(r1Res.status, 201, r1Res.text);
  const rider1Id = r1Res.json.rider.id;
  const r1Login = await req("POST", "/rider/auth/login", {
    ip: nextIp(),
    body: { email: `mbr1_${RUN_ID}@mfc.test`, password: PASS },
  });
  const r1Hdr = { Authorization: `Bearer ${r1Login.json.token}` };
  await req("PATCH", "/rider/me/availability", { headers: r1Hdr, body: { available: true } });

  const r2Res = await req("POST", `/admin/v1/branches/${BRANCH_B}/riders`, {
    headers: ownerHdr,
    body: { name: "MB Rider 2", email: `mbr2_${RUN_ID}@mfc.test`, phone: `92${phoneSeed}`, password: PASS },
  });
  assert.equal(r2Res.status, 201, r2Res.text);
  const rider2Id = r2Res.json.rider.id;
  const r2Login = await req("POST", "/rider/auth/login", {
    ip: nextIp(),
    body: { email: `mbr2_${RUN_ID}@mfc.test`, password: PASS },
  });
  const r2Hdr = { Authorization: `Bearer ${r2Login.json.token}` };
  await req("PATCH", "/rider/me/availability", { headers: r2Hdr, body: { available: true } });

  // =========================================================================
  // 1. V1 BRANCH EXCLUSION (pydibhimavaram)
  // =========================================================================
  const dbExcl = (await migPool.query("SELECT id, active FROM branches WHERE id = $1", [EXCLUDED])).rows[0];
  assert.ok(dbExcl, "pydibhimavaram row must remain preserved in DB");
  assert.equal(dbExcl.active, false, "pydibhimavaram must be marked active = FALSE by Migration 020");

  const brRes = await req("GET", "/branches");
  assert.equal(brRes.status, 200);
  const brIds = brRes.json.branches.map((b) => b.id);
  assert.deepEqual(brIds.sort(), [BRANCH_A, BRANCH_B].sort());

  const stExcl = await req("GET", `/store?branchId=${EXCLUDED}`);
  assert.equal(stExcl.status, 409);
  assert.equal(stExcl.json.code, "BRANCH_EXCLUDED_V1");

  const mnExcl = await req("GET", `/menu?branchId=${EXCLUDED}`);
  assert.equal(mnExcl.status, 409);
  assert.equal(mnExcl.json.code, "BRANCH_EXCLUDED_V1");

  const qExcl = await req("POST", "/orders/quote", {
    body: {
      branchId: EXCLUDED,
      fulfillment: "pickup",
      items: [{ productId: itemA.id, quantity: 1 }],
    },
  });
  assert.equal(qExcl.status, 409);
  assert.equal(qExcl.json.code, "BRANCH_EXCLUDED_V1");

  const oExclParent = await req("POST", "/orders", {
    headers: custHdr,
    body: {
      branchId: EXCLUDED,
      fulfillment: "pickup",
      paymentMethod: "pay_at_counter",
      customerName: "MB Customer",
      customerPhone: "9876543210",
      items: [{ productId: itemA.id, quantity: 1 }],
    },
  });
  assert.equal(oExclParent.status, 409);
  assert.equal(oExclParent.json.code, "BRANCH_EXCLUDED_V1");

  const oExclItem = await req("POST", "/orders", {
    headers: custHdr,
    body: {
      branchId: BRANCH_A,
      fulfillment: "delivery",
      paymentMethod: "cod",
      customerName: "MB Customer",
      customerPhone: "9876543210",
      deliveryAddress: "12 Multi Branch St, Visakhapatnam",
      location: { lat, lng, source: "geolocation" },
      items: [
        { productId: itemA.id, quantity: 1, branchId: BRANCH_A },
        { productId: itemB.id, quantity: 1, branchId: EXCLUDED },
      ],
    },
  });
  assert.equal(oExclItem.status, 409);
  assert.equal(oExclItem.json.code, "BRANCH_EXCLUDED_V1");

  // =========================================================================
  // 2. HAPPY PATH: 1 Parent Order -> 2 Branch Groups -> 1 Rider -> 2 Stops -> COD Paid -> Completed
  // =========================================================================
  const ordRes = await req("POST", "/orders", {
    headers: custHdr,
    body: {
      branchId: BRANCH_A,
      fulfillment: "delivery",
      paymentMethod: "cod",
      customerName: "MB Customer",
      customerPhone: "9876543210",
      deliveryAddress: "45 Central Rd, Visakhapatnam",
      location: { lat, lng, source: "geolocation" },
      items: [
        { productId: itemA.id, quantity: 1, branchId: BRANCH_A },
        { productId: itemB.id, quantity: 1, branchId: BRANCH_B },
      ],
    },
  });
  assert.equal(ordRes.status, 201, ordRes.text);
  const ordId = ordRes.json.order.id;
  // Customer API boundary: internal branch allocation metadata must NOT leak
  assert.equal(ordRes.json.order.isMultiBranch, undefined);
  assert.equal(ordRes.json.order.branchId, undefined);
  assert.equal(ordRes.json.order.branchName, undefined);
  assert.equal(ordRes.json.order.branchPhone, undefined);
  assert.equal(ordRes.json.order.lines[0].branchId, undefined);
  assert.equal(ordRes.json.order.lines[0].priceSource, undefined);
  assert.equal(ordRes.json.order.knownSubtotal, expectedTotal);
  const ordDbRow = (await appPool.query("SELECT is_multi_branch FROM orders WHERE id = $1", [ordId])).rows[0];
  assert.equal(ordDbRow.is_multi_branch, true);

  // Branch staff isolation on order groups
  const gARes = await req("GET", `/admin/v1/branches/${BRANCH_A}/order-groups`, { headers: mgrAHdr });
  assert.equal(gARes.status, 200);
  const grpA = gARes.json.groups.find((g) => g.orderId === ordId);
  assert.ok(grpA && grpA.items.length === 1 && grpA.items[0].productId === itemA.id);

  const gBRes = await req("GET", `/admin/v1/branches/${BRANCH_B}/order-groups`, { headers: mgrBHdr });
  assert.equal(gBRes.status, 200);
  const grpB = gBRes.json.groups.find((g) => g.orderId === ordId);
  assert.ok(grpB && grpB.items.length === 1 && grpB.items[0].productId === itemB.id);

  // Cross-branch accept denied
  const crossAcc = await req("POST", `/admin/v1/branches/${BRANCH_A}/order-groups/${grpB.id}/accept`, {
    headers: mgrAHdr,
  });
  assert.equal(crossAcc.status, 403);

  // Both branches accept -> 2 distinct kitchen tickets + 1 single delivery + 2 stops
  const accA = await req("POST", `/admin/v1/branches/${BRANCH_A}/order-groups/${grpA.id}/accept`, { headers: mgrAHdr });
  assert.equal(accA.status, 200, accA.text);
  const accB = await req("POST", `/admin/v1/branches/${BRANCH_B}/order-groups/${grpB.id}/accept`, { headers: mgrBHdr });
  assert.equal(accB.status, 200, accB.text);
  assert.equal(accA.json.deliveryId, accB.json.deliveryId, "MUST share ONE single delivery record");
  assert.notEqual(accA.json.kitchenTicketId, accB.json.kitchenTicketId, "MUST have separate kitchen tickets");
  const deliveryId = accA.json.deliveryId;

  const delCount = (await appPool.query("SELECT COUNT(*)::int AS c FROM deliveries WHERE order_id = $1", [ordId])).rows[0].c;
  assert.equal(delCount, 1);

  // Decision 1: Unrelated/excluded branch manager denied (403)
  const exclAssign = await req("POST", `/admin/v1/deliveries/${deliveryId}/assign`, {
    headers: mgrXHdr,
    body: { riderId: rider1Id },
  });
  assert.equal(exclAssign.status, 403);

  // Decision 1: Concurrent assignment attempts serialize -> 1 succeeds (200), 1 gets 409
  const [ca1, ca2] = await Promise.all([
    req("POST", `/admin/v1/deliveries/${deliveryId}/assign`, {
      headers: mgrAHdr,
      body: { riderId: rider1Id },
    }),
    req("POST", `/admin/v1/deliveries/${deliveryId}/assign`, {
      headers: mgrBHdr,
      body: { riderId: rider2Id },
    }),
  ]);
  const caStatuses = [ca1.status, ca2.status].sort();
  assert.deepEqual(caStatuses, [200, 409], `Expected [200, 409], got ${JSON.stringify(caStatuses)}`);

  const activeAssignCount1 = (
    await appPool.query("SELECT COUNT(*)::int AS c FROM delivery_assignments WHERE delivery_id = $1 AND status = 'ACTIVE'", [deliveryId])
  ).rows[0].c;
  assert.equal(activeAssignCount1, 1, "MUST have exactly ONE active rider assignment");

  // Participating Branch B manager can reassign existing delivery to Rider 2 (no duplicate delivery!)
  const reRes = await req("POST", `/admin/v1/branches/${BRANCH_B}/deliveries/${deliveryId}/reassign`, {
    headers: mgrBHdr,
    body: { riderId: rider2Id, reason: "Rider swap" },
  });
  assert.equal(reRes.status, 200, reRes.text);
  assert.equal(reRes.json.delivery.currentRiderId, rider2Id);
  const delCount2 = (await appPool.query("SELECT COUNT(*)::int AS c FROM deliveries WHERE order_id = $1", [ordId])).rows[0].c;
  assert.equal(delCount2, 1, "Reassignment MUST NOT create duplicate delivery records");

  // Rider 2 accepts & sees 2 ordered stops
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/accept`, {
    headers: r2Hdr,
    body: { expectedStatus: "ASSIGNED" },
  })).status, 200);

  const r2List = await req("GET", "/rider/deliveries", { headers: r2Hdr });
  const r2Del = r2List.json.deliveries.find((d) => d.id === deliveryId);
  assert.ok(r2Del && r2Del.stops.length === 2);
  const stopA = r2Del.stops.find((s) => s.branchId === BRANCH_A);
  const stopB = r2Del.stops.find((s) => s.branchId === BRANCH_B);
  assert.ok(stopA && stopB);

  // Kitchen A finishes -> Stop A READY_FOR_PICKUP -> Rider collects Stop A
  for (const [from, to] of [["QUEUED", "IN_PREPARATION"], ["IN_PREPARATION", "READY"]]) {
    assert.equal((await req("POST", `/admin/v1/branches/${BRANCH_A}/kitchen/tickets/${accA.json.kitchenTicketId}/transition`, {
      headers: kitAHdr,
      body: { status: to, expectedStatus: from },
    })).status, 200);
  }
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/stops/${stopA.id}/collect`, { headers: r2Hdr })).status, 200);

  // Pickup MUST fail until Stop B is collected too!
  const earlyPickup = await req("POST", `/rider/deliveries/${deliveryId}/pickup`, {
    headers: r2Hdr,
    body: { expectedStatus: "ACCEPTED" },
  });
  assert.equal(earlyPickup.status, 409);
  assert.equal(earlyPickup.json.code, "STOPS_INCOMPLETE");

  // Kitchen B finishes -> Rider collects Stop B -> Pickup succeeds
  for (const [from, to] of [["QUEUED", "IN_PREPARATION"], ["IN_PREPARATION", "READY"]]) {
    assert.equal((await req("POST", `/admin/v1/branches/${BRANCH_B}/kitchen/tickets/${accB.json.kitchenTicketId}/transition`, {
      headers: kitBHdr,
      body: { status: to, expectedStatus: from },
    })).status, 200);
  }
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/stops/${stopB.id}/collect`, { headers: r2Hdr })).status, 200);
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/pickup`, {
    headers: r2Hdr,
    body: { expectedStatus: "ACCEPTED" },
  })).status, 200);

  // Authoritative COD collection equals FULL combined parent order total
  const codPay = await req("POST", `/rider/deliveries/${deliveryId}/payment/collect`, {
    headers: r2Hdr,
    body: {},
  });
  assert.equal(codPay.status, 200, codPay.text);
  assert.equal(codPay.json.amountInr, expectedTotal);

  // Deliver with customer verification code -> parent order completed
  const vCode = (await req("POST", `/orders/${ordId}/verification-code`, { headers: custHdr })).json.code;
  assert.equal((await req("POST", `/rider/deliveries/${deliveryId}/deliver`, {
    headers: r2Hdr,
    body: { expectedStatus: "PICKED_UP", verificationCode: vCode },
  })).status, 200);

  const trkDone = await req("GET", `/orders/${ordId}/tracking`, { headers: { Cookie: custCookie } });
  assert.equal(trkDone.status, 200);
  assert.equal(trkDone.json.tracking.overallStatus, "COMPLETED");
  assert.ok(trkDone.json.tracking.completedAt);
  // Customer tracking API boundary: never expose branchId, branchName, branchGroups, stops, or isMultiBranch
  assert.equal(trkDone.json.tracking.branchId, undefined);
  assert.equal(trkDone.json.tracking.branchName, undefined);
  assert.equal(trkDone.json.tracking.branchPhone, undefined);
  assert.equal(trkDone.json.tracking.isMultiBranch, undefined);
  assert.equal(trkDone.json.tracking.branchGroups, undefined);
  assert.equal(trkDone.json.tracking.delivery?.stops, undefined);
  for (const ev of trkDone.json.tracking.timeline || []) {
    assert.equal(
      /thagarapuvalasa|sangivalasa|pydibhimavaram|^branch\s/i.test(String(ev.message || "")),
      false,
      `Timeline message must not leak branch names: ${ev.message}`
    );
  }

  // =========================================================================
  // 3. DECISION 2: ATOMIC WHOLE-ORDER REJECTION
  // =========================================================================
  const ord2Res = await req("POST", "/orders", {
    headers: custHdr,
    body: {
      branchId: BRANCH_A,
      fulfillment: "delivery",
      paymentMethod: "cod",
      customerName: "MB Customer",
      customerPhone: "9876543210",
      deliveryAddress: "45 Central Rd, Visakhapatnam",
      location: { lat, lng, source: "geolocation" },
      items: [
        { productId: itemA.id, quantity: 1, branchId: BRANCH_A },
        { productId: itemB.id, quantity: 1, branchId: BRANCH_B },
      ],
    },
  });
  assert.equal(ord2Res.status, 201);
  const ord2Id = ord2Res.json.order.id;

  const g2A = (await req("GET", `/admin/v1/branches/${BRANCH_A}/order-groups`, { headers: mgrAHdr }))
    .json.groups.find((g) => g.orderId === ord2Id);
  const g2B = (await req("GET", `/admin/v1/branches/${BRANCH_B}/order-groups`, { headers: mgrBHdr }))
    .json.groups.find((g) => g.orderId === ord2Id);

  const acc2A = await req("POST", `/admin/v1/branches/${BRANCH_A}/order-groups/${g2A.id}/accept`, { headers: mgrAHdr });
  assert.equal(acc2A.status, 200);
  const del2Id = acc2A.json.deliveryId;
  const stop2AId = acc2A.json.stopId;
  const kt2AId = acc2A.json.kitchenTicketId;

  // Assign rider 1 BEFORE Branch B rejects -> active assignment must be cancelled atomically!
  const preAssign = await req("POST", `/admin/v1/deliveries/${del2Id}/assign`, {
    headers: mgrAHdr,
    body: { riderId: rider1Id },
  });
  assert.equal(preAssign.status, 200, preAssign.text);

  // Branch B rejects -> MUST atomically cancel parent, group A, ticket A, stop A, delivery, and active assignment!
  const rej2B = await req("POST", `/admin/v1/branches/${BRANCH_B}/order-groups/${g2B.id}/reject`, {
    headers: mgrBHdr,
    body: { reason: "Ingredient unavailable" },
  });
  assert.equal(rej2B.status, 200, rej2B.text);
  assert.equal(rej2B.json.to, "REJECTED");

  // Active assignment row must be CANCELLED
  const activeAssignAfter = (
    await appPool.query("SELECT COUNT(*)::int AS c FROM delivery_assignments WHERE delivery_id = $1 AND status = 'ACTIVE'", [del2Id])
  ).rows[0].c;
  assert.equal(activeAssignAfter, 0);

  // Verify database cascade state
  const ord2Row = (await appPool.query("SELECT status, rejection_reason FROM orders WHERE id = $1", [ord2Id])).rows[0];
  assert.equal(ord2Row.status, "REJECTED");
  assert.equal(ord2Row.rejection_reason, "Ingredient unavailable");

  const grp2Statuses = (
    await appPool.query("SELECT branch_id, status FROM order_branch_groups WHERE order_id = $1", [ord2Id])
  ).rows;
  assert.equal(grp2Statuses.find((r) => r.branch_id === BRANCH_B).status, "REJECTED");
  assert.equal(grp2Statuses.find((r) => r.branch_id === BRANCH_A).status, "CANCELLED");

  const kt2Status = (await appPool.query("SELECT status FROM kitchen_tickets WHERE id = $1", [kt2AId])).rows[0].status;
  assert.equal(kt2Status, "CANCELLED");

  const del2Status = (await appPool.query("SELECT status FROM deliveries WHERE id = $1", [del2Id])).rows[0].status;
  assert.equal(del2Status, "CANCELLED");

  const stop2Count = (
    await appPool.query("SELECT COUNT(*)::int AS c FROM delivery_stops WHERE delivery_id = $1 AND status <> 'CANCELLED'", [del2Id])
  ).rows[0].c;
  assert.equal(stop2Count, 0);

  // Follow-up kitchen, rider assign, rider stop collect, rider pickup, rider COD, and staff payment collection ALL blocked!
  assert.equal((await req("POST", `/admin/v1/branches/${BRANCH_A}/kitchen/tickets/${kt2AId}/transition`, {
    headers: kitAHdr,
    body: { status: "IN_PREPARATION", expectedStatus: "QUEUED" },
  })).status, 409);

  assert.equal((await req("POST", `/admin/v1/deliveries/${del2Id}/assign`, {
    headers: mgrAHdr,
    body: { riderId: rider1Id },
  })).status, 409);

  assert.equal((await req("POST", `/rider/deliveries/${del2Id}/stops/${stop2AId}/collect`, {
    headers: r1Hdr,
  })).status, 409);

  assert.equal((await req("POST", `/rider/deliveries/${del2Id}/pickup`, {
    headers: r1Hdr,
    body: { expectedStatus: "ASSIGNED" },
  })).status, 409);

  assert.equal((await req("POST", `/rider/deliveries/${del2Id}/payment/collect`, {
    headers: r1Hdr,
    body: {},
  })).status, 409);

  assert.equal((await req("POST", `/admin/v1/branches/${BRANCH_A}/orders/${ord2Id}/payment/collect`, {
    headers: mgrAHdr,
    body: {},
  })).status, 409);

  // Outbox notification enqueued for customer
  const obxRej = (
    await appPool.query("SELECT COUNT(*)::int AS c FROM outbox_events WHERE aggregate_id = $1 AND event_type = 'ORDER_REJECTED'", [ord2Id])
  ).rows[0].c;
  assert.equal(obxRej, 1);

  // Customer tracking exposes final REJECTED state & cancellation reason (without internal branchGroups)
  const trkRej = await req("GET", `/orders/${ord2Id}/tracking`, { headers: { Cookie: custCookie } });
  assert.equal(trkRej.status, 200);
  assert.equal(trkRej.json.tracking.overallStatus, "REJECTED");
  assert.equal(trkRej.json.tracking.rejectionReason, "Ingredient unavailable");
  assert.equal(trkRej.json.tracking.branchGroups, undefined);
  assert.equal(trkRej.json.tracking.delivery?.stops, undefined);

  // =========================================================================
  // 4. UNIFIED CUSTOMER CATALOGUE & AUTOMATIC MULTI-BRANCH ROUTING
  // =========================================================================
  try {
    // Make itemA available only in BRANCH_A and itemB available only in BRANCH_B
    await migPool.query(
      `INSERT INTO branch_menu_item_overrides (branch_id, menu_item_id, available, visible)
       VALUES ($1, $2, FALSE, TRUE), ($3, $4, FALSE, TRUE)
       ON CONFLICT (branch_id, menu_item_id) DO UPDATE SET available = EXCLUDED.available, visible = EXCLUDED.visible`,
      [BRANCH_B, itemA.id, BRANCH_A, itemB.id]
    );

    const uStore = await req("GET", "/store");
    assert.equal(uStore.status, 200);
    assert.equal(uStore.json.branchId, undefined);
    const uA = uStore.json.menu.find((m) => m.id === itemA.id);
    const uB = uStore.json.menu.find((m) => m.id === itemB.id);
    assert.equal(uA.available, true);
    assert.equal(uB.available, true);
    assert.equal(uA.priceSource, undefined);
    assert.equal(uB.priceSource, undefined);

    // Unified quote without any branchId or per-item branchId
    const uQuote = await req("POST", "/orders/quote", {
      body: {
        fulfillment: "delivery",
        location: { lat, lng, source: "geolocation" },
        items: [
          { productId: itemA.id, quantity: 1 },
          { productId: itemB.id, quantity: 1 },
        ],
      },
    });
    assert.equal(uQuote.status, 200, uQuote.text);
    assert.equal(uQuote.json.valid, true);
    assert.equal(uQuote.json.branchId, undefined);
    assert.equal(uQuote.json.branchName, undefined);
    assert.equal(uQuote.json.lines[0].branchId, undefined);
    assert.equal(uQuote.json.lines[0].priceSource, undefined);
    assert.equal(uQuote.json.knownSubtotal, expectedTotal);

    // Unified checkout without any branchId -> backend auto-allocates to BRANCH_A and BRANCH_B
    const uOrd = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        fulfillment: "delivery",
        paymentMethod: "cod",
        customerName: "MB Unified",
        customerPhone: "9876543210",
        deliveryAddress: "45 Unified Ave, Visakhapatnam",
        location: { lat, lng, source: "geolocation" },
        items: [
          { productId: itemA.id, quantity: 1 },
          { productId: itemB.id, quantity: 1 },
        ],
      },
    });
    assert.equal(uOrd.status, 201, uOrd.text);
    assert.equal(uOrd.json.order.branchId, undefined);
    assert.equal(uOrd.json.order.branchName, undefined);
    assert.equal(uOrd.json.order.isMultiBranch, undefined);
    assert.equal(uOrd.json.order.lines[0].branchId, undefined);
    assert.equal(uOrd.json.order.knownSubtotal, expectedTotal);

    const uOrdId = uOrd.json.order.id;
    const uGroups = (
      await appPool.query(
        "SELECT branch_id FROM order_branch_groups WHERE order_id = $1 ORDER BY branch_id ASC",
        [uOrdId]
      )
    ).rows.map((r) => r.branch_id);
    assert.deepEqual(uGroups, [BRANCH_A, BRANCH_B].sort());

    // Customer order history must also omit internal branch metadata
    const cHist = await req("GET", "/customer/orders", { headers: { Cookie: custCookie } });
    assert.equal(cHist.status, 200);
    const histItem = cHist.json.orders.find((o) => o.id === uOrdId);
    assert.ok(histItem);
    assert.equal(histItem.branchId, undefined);
    assert.equal(histItem.branchName, undefined);
    assert.equal(histItem.branchPhone, undefined);

    // Make itemA unavailable in BOTH participating branches -> explicit 409 ITEM_UNAVAILABLE
    await migPool.query(
      `INSERT INTO branch_menu_item_overrides (branch_id, menu_item_id, available, visible)
       VALUES ($1, $2, FALSE, TRUE)
       ON CONFLICT (branch_id, menu_item_id) DO UPDATE SET available = FALSE, visible = TRUE`,
      [BRANCH_A, itemA.id]
    );
    const uFail = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        fulfillment: "pickup",
        paymentMethod: "pay_at_counter",
        customerName: "MB Unified",
        customerPhone: "9876543210",
        location: { lat, lng, source: "geolocation" },
        items: [{ productId: itemA.id, quantity: 1 }],
      },
    });
    assert.equal(uFail.status, 409, uFail.text);
    assert.equal(uFail.json.code, "ITEM_UNAVAILABLE");
    assert.deepEqual(uFail.json.unavailableItems, [itemA.name]);
  } finally {
    await migPool.query(
      "DELETE FROM branch_menu_item_overrides WHERE menu_item_id = ANY($1::text[]) AND branch_id = ANY($2::text[])",
      [[itemA.id, itemB.id], [BRANCH_A, BRANCH_B]]
    );
  }

  // =========================================================================
  // 5. MIGRATION 020 ROLLBACK REFUSAL GUARD (must protect live data)
  // =========================================================================
  const rollbackSql = await fs.readFile(
    path.join(__dirname, "..", "..", "db", "migrations", "020_multi_branch_order_orchestration.rollback.sql"),
    "utf-8"
  );
  let rollbackRefused = false;
  const rbClient = await migPool.connect();
  try {
    await rbClient.query(rollbackSql);
  } catch (err) {
    rollbackRefused = String(err?.message || "").includes("Refusing rollback of 020_multi_branch_order_orchestration");
    await rbClient.query("ROLLBACK").catch(() => {});
  } finally {
    rbClient.release();
  }
  assert.equal(rollbackRefused, true, "Migration 020 rollback must refuse when multi-branch/stop/cancelled data exists");

  // =========================================================================
  // 6. STRICT V1 ALLOWLIST: ACTIVE UNAPPROVED BRANCH CANNOT ENTER WORKFLOWS
  // =========================================================================
  const unapprovedId = `unapproved_${RUN_ID}`;
  try {
    await migPool.query(
      `INSERT INTO branches (
        id, slug, name, short_name, badge, address, pin,
        primary_phone, whatsapp_phone, secondary_phones,
        hours_summary, hours_detail, is_hours_verified,
        open_hour, open_minute, close_hour, close_minute,
        floors, ratings_summary, google_maps_query, active, latitude, longitude
      ) VALUES ($1,$1,'Unapproved Branch','Unapproved','Test','Test Rd','531162',
        '9999999999','919999999999','[]'::jsonb,
        '9-9','9-9',TRUE,9,0,21,0,'[]'::jsonb,'N/A','Test',TRUE,$2,$3)`,
      [unapprovedId, lat, lng]
    );
    const brList = await req("GET", "/branches");
    assert.equal(brList.status, 200);
    assert.equal(brList.json.branches.some((b) => b.id === unapprovedId), false);
    const unStore = await req("GET", `/store?branchId=${unapprovedId}`);
    assert.equal(unStore.status, 409);
    assert.equal(unStore.json.code, "BRANCH_EXCLUDED_V1");
    const unQuote = await req("POST", "/orders/quote", {
      body: { branchId: unapprovedId, fulfillment: "pickup", items: [{ productId: itemA.id, quantity: 1 }] },
    });
    assert.equal(unQuote.status, 409);
    assert.equal(unQuote.json.code, "BRANCH_EXCLUDED_V1");
    const unOrd = await req("POST", "/orders", {
      headers: custHdr,
      body: {
        branchId: BRANCH_A,
        fulfillment: "pickup",
        paymentMethod: "pay_at_counter",
        customerName: "MB Unapproved",
        customerPhone: "9876543210",
        items: [{ productId: itemA.id, quantity: 1, branchId: unapprovedId }],
      },
    });
    assert.equal(unOrd.status, 409);
    assert.equal(unOrd.json.code, "BRANCH_EXCLUDED_V1");
  } finally {
    await migPool.query("DELETE FROM branches WHERE id = $1", [unapprovedId]);
  }

  // =========================================================================
  // 7. CONCURRENT REJECTION RACES (PARENT-ORDER-FIRST LOCKING)
  // =========================================================================
  // 7a. Concurrent reject vs rider assignment -> ZERO active assignments on rejected order
  const rOrd1 = await req("POST", "/orders", {
    headers: custHdr,
    body: {
      branchId: BRANCH_A,
      fulfillment: "delivery",
      paymentMethod: "cod",
      customerName: "MB Race 1",
      customerPhone: "9876543210",
      deliveryAddress: "1 Race Way, Visakhapatnam",
      location: { lat, lng, source: "geolocation" },
      items: [
        { productId: itemA.id, quantity: 1, branchId: BRANCH_A },
        { productId: itemB.id, quantity: 1, branchId: BRANCH_B },
      ],
    },
  });
  assert.equal(rOrd1.status, 201);
  const rOrd1Id = rOrd1.json.order.id;
  const r1gA = (await req("GET", `/admin/v1/branches/${BRANCH_A}/order-groups`, { headers: mgrAHdr })).json.groups.find((g) => g.orderId === rOrd1Id);
  const r1gB = (await req("GET", `/admin/v1/branches/${BRANCH_B}/order-groups`, { headers: mgrBHdr })).json.groups.find((g) => g.orderId === rOrd1Id);
  const r1Acc = await req("POST", `/admin/v1/branches/${BRANCH_A}/order-groups/${r1gA.id}/accept`, { headers: mgrAHdr });
  assert.equal(r1Acc.status, 200);
  const [raceAssign, raceRej1] = await Promise.all([
    req("POST", `/admin/v1/deliveries/${r1Acc.json.deliveryId}/assign`, { headers: mgrAHdr, body: { riderId: rider1Id } }),
    req("POST", `/admin/v1/branches/${BRANCH_B}/order-groups/${r1gB.id}/reject`, { headers: mgrBHdr, body: { reason: "Race cancel assign" } }),
  ]);
  assert.equal(raceRej1.status, 200, raceRej1.text);
  assert.ok([200, 409].includes(raceAssign.status), `unexpected assign status ${raceAssign.status}: ${raceAssign.text}`);
  const r1ActiveAssign = (await appPool.query("SELECT COUNT(*)::int AS c FROM delivery_assignments WHERE delivery_id = $1 AND status = 'ACTIVE'", [r1Acc.json.deliveryId])).rows[0].c;
  assert.equal(r1ActiveAssign, 0, "Rejected order must never retain an ACTIVE rider assignment");

  // 7b. Concurrent reject vs stop collection -> cancelled order leaves zero active stops
  const rOrd2 = await req("POST", "/orders", {
    headers: custHdr,
    body: {
      branchId: BRANCH_A,
      fulfillment: "delivery",
      paymentMethod: "cod",
      customerName: "MB Race 2",
      customerPhone: "9876543210",
      deliveryAddress: "2 Race Way, Visakhapatnam",
      location: { lat, lng, source: "geolocation" },
      items: [
        { productId: itemA.id, quantity: 1, branchId: BRANCH_A },
        { productId: itemB.id, quantity: 1, branchId: BRANCH_B },
      ],
    },
  });
  assert.equal(rOrd2.status, 201);
  const rOrd2Id = rOrd2.json.order.id;
  const r2gA = (await req("GET", `/admin/v1/branches/${BRANCH_A}/order-groups`, { headers: mgrAHdr })).json.groups.find((g) => g.orderId === rOrd2Id);
  const r2gB = (await req("GET", `/admin/v1/branches/${BRANCH_B}/order-groups`, { headers: mgrBHdr })).json.groups.find((g) => g.orderId === rOrd2Id);
  const r2Acc = await req("POST", `/admin/v1/branches/${BRANCH_A}/order-groups/${r2gA.id}/accept`, { headers: mgrAHdr });
  assert.equal(r2Acc.status, 200);
  await req("POST", `/admin/v1/deliveries/${r2Acc.json.deliveryId}/assign`, { headers: mgrAHdr, body: { riderId: rider1Id } });
  await req("POST", `/admin/v1/branches/${BRANCH_A}/kitchen/tickets/${r2Acc.json.kitchenTicketId}/transition`, { headers: kitAHdr, body: { status: "IN_PREPARATION", expectedStatus: "QUEUED" } });
  await req("POST", `/admin/v1/branches/${BRANCH_A}/kitchen/tickets/${r2Acc.json.kitchenTicketId}/transition`, { headers: kitAHdr, body: { status: "READY", expectedStatus: "IN_PREPARATION" } });
  const [raceStop, raceRej2] = await Promise.all([
    req("POST", `/rider/deliveries/${r2Acc.json.deliveryId}/stops/${r2Acc.json.stopId}/collect`, { headers: r1Hdr }),
    req("POST", `/admin/v1/branches/${BRANCH_B}/order-groups/${r2gB.id}/reject`, { headers: mgrBHdr, body: { reason: "Race cancel stop" } }),
  ]);
  assert.equal(raceRej2.status, 200, raceRej2.text);
  assert.ok([200, 409].includes(raceStop.status), `unexpected stop status ${raceStop.status}: ${raceStop.text}`);
  const r2OpenStops = (await appPool.query("SELECT COUNT(*)::int AS c FROM delivery_stops WHERE delivery_id = $1 AND status <> 'CANCELLED'", [r2Acc.json.deliveryId])).rows[0].c;
  assert.equal(r2OpenStops, 0, "Rejected order must leave zero non-CANCELLED stops");

  // 7c. Concurrent reject vs COD collection (no deadlock; if reject won, payment stays unpaid)
  const rOrd3 = await req("POST", "/orders", {
    headers: custHdr,
    body: {
      branchId: BRANCH_A,
      fulfillment: "delivery",
      paymentMethod: "cod",
      customerName: "MB Race 3",
      customerPhone: "9876543210",
      deliveryAddress: "3 Race Way, Visakhapatnam",
      location: { lat, lng, source: "geolocation" },
      items: [{ productId: itemA.id, quantity: 1, branchId: BRANCH_A }],
    },
  });
  assert.equal(rOrd3.status, 201);
  const rOrd3Id = rOrd3.json.order.id;
  const r3gA = (await req("GET", `/admin/v1/branches/${BRANCH_A}/order-groups`, { headers: mgrAHdr })).json.groups.find((g) => g.orderId === rOrd3Id);
  const r3Acc = await req("POST", `/admin/v1/branches/${BRANCH_A}/order-groups/${r3gA.id}/accept`, { headers: mgrAHdr });
  await req("POST", `/admin/v1/deliveries/${r3Acc.json.deliveryId}/assign`, { headers: mgrAHdr, body: { riderId: rider1Id } });
  await req("POST", `/rider/deliveries/${r3Acc.json.deliveryId}/accept`, { headers: r1Hdr, body: { expectedStatus: "ASSIGNED" } });
  await req("POST", `/rider/deliveries/${r3Acc.json.deliveryId}/pickup`, { headers: r1Hdr, body: { expectedStatus: "ACCEPTED" } });
  const [raceCod, raceRej3] = await Promise.all([
    req("POST", `/rider/deliveries/${r3Acc.json.deliveryId}/payment/collect`, { headers: r1Hdr, body: {} }),
    req("POST", `/admin/v1/branches/${BRANCH_A}/order-groups/${r3gA.id}/reject`, { headers: mgrAHdr, body: { reason: "Race cancel cod" } }),
  ]);
  assert.equal(raceRej3.status, 200, raceRej3.text);
  assert.ok([200, 409].includes(raceCod.status), `unexpected COD status ${raceCod.status}: ${raceCod.text}`);
  if (raceCod.status === 409) {
    const r3Pay = (await appPool.query("SELECT payment_status FROM orders WHERE id = $1", [rOrd3Id])).rows[0].payment_status;
    assert.equal(r3Pay, "unpaid");
  }

  // =========================================================================
  // 8. CUSTOMER LOCATION WORKFLOW: SERVICEABILITY & COD QUOTE WITHOUT BRANCH LEAK
  // =========================================================================
  const locNear = await req("POST", "/location/resolve", {
    body: { address: "Near Branch Rd", pin: "531162", lat, lng, source: "geolocation", fulfillmentMode: "delivery" },
  });
  assert.equal(locNear.status, 200);
  assert.equal(locNear.json.serviceable, true);
  assert.equal(locNear.json.cod?.available, true);
  assert.equal(locNear.json.branchId, undefined);
  assert.equal(locNear.json.branchName, undefined);

  const nearQuote = await req("POST", "/orders/quote", {
    body: {
      fulfillment: "delivery",
      location: { pin: "531162", lat, lng, source: "geolocation" },
      items: [{ productId: itemA.id, quantity: 1 }],
    },
  });
  assert.equal(nearQuote.status, 200, nearQuote.text);
  assert.equal(nearQuote.json.cod?.available, true);
  assert.equal(nearQuote.json.branchId, undefined);
  assert.equal(nearQuote.json.branchName, undefined);

  const farLoc = await req("POST", "/location/resolve", {
    body: { address: "Far Away Rd", pin: "531162", lat: lat + 0.15, lng, source: "geolocation", fulfillmentMode: "delivery" },
  });
  assert.equal(farLoc.status, 200);
  assert.equal(farLoc.json.cod?.available, false);
  assert.equal(farLoc.json.branchId, undefined);
  assert.equal(farLoc.json.branchName, undefined);

  // Unpinned PIN-only quote still succeeds for serviceability check while keeping COD unavailable
  const pinOnlyQuote = await req("POST", "/orders/quote", {
    body: {
      fulfillment: "delivery",
      location: { pin: "531162", source: "user-address" },
      items: [{ productId: itemA.id, quantity: 1 }],
    },
  });
  assert.equal(pinOnlyQuote.status, 200, pinOnlyQuote.text);
  assert.equal(pinOnlyQuote.json.cod?.available, false);
  assert.equal(pinOnlyQuote.json.branchId, undefined);
  assert.equal(pinOnlyQuote.json.branchName, undefined);

  console.log("PASS: Multi-branch single-order orchestration, strict V1 allowlist, parent-order-first concurrency, customer location workflow & rollback guard passed!");
} finally {
  try {
    const migPool = getMigrationPool();
    for (const row of origBranchSettings ?? []) {
      await migPool.query(
        "UPDATE branches SET cod_enabled = $2, delivery_radius_km = $3 WHERE id = $1",
        [row.id, row.cod_enabled, row.delivery_radius_km]
      );
    }
  } catch {}
  serverProc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 300));
  await closePools();
}
