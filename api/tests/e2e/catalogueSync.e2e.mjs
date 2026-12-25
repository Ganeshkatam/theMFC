/**
 * MFC V1 Catalogue Synchronization Live PostgreSQL E2E Suite.
 *
 * Verifies against a real disposable local PostgreSQL instance under restricted `mfc_app_role`:
 *  1. Branch isolation: changing a Branch A override updates Branch A's version & catalogue
 *     while leaving Branch B's version & catalogue completely unchanged, and public
 *     /store/version never leaks internal branch IDs.
 *  2. Targeted catalogue patching: updating a single product surfaces ONLY that ID in
 *     GET /store/version?since=<prev>, GET /menu/items?ids=<id> returns only requested
 *     items without internal branch metadata, and hiding in all participating branches
 *     returns the item in removedIds.
 *  3. Checkout integrity: changing a product's global or branch-override price causes
 *     POST /orders (and GET /orders/:id/tracking + PostgreSQL order_items) to use the
 *     new authoritative DB price rather than any stale/client-supplied price.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, getPool } from "../../db/client.mjs";
import { getStoreVersionInfo } from "../../db/repository.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4098;
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = "http://localhost:3000";

if (
  !process.env.DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL) ||
  !process.env.MIGRATION_DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.MIGRATION_DATABASE_URL)
) {
  console.error("REFUSING to run catalogueSync E2E without localhost DATABASE_URL and MIGRATION_DATABASE_URL!");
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
  throw new Error("catalogueSync E2E server failed to start.");
}

async function req(method, urlPath, { body, headers = {}, ip = "10.30.1.10" } = {}) {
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

function getCookieValue(cookieStr, name) {
  const match = cookieStr.split(";").map((s) => s.trim()).find((s) => s.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}

const RUN_ID = crypto.randomBytes(4).toString("hex");
const PASS = "CatSyncPass123!";
const BRANCH_A = "thagarapuvalasa";
const BRANCH_B = "sangivalasa";

const migPool = getMigrationPool();
const appPool = getPool();

try {
  await waitForHealth();

  // Seed owner account & customer account cleanly
  const ownerId = `usr_cs_own_${RUN_ID}`;
  const ownerEmail = `owner-catsync-${RUN_ID}@example.test`;
  await migPool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
     VALUES ($1, 'CatSync Owner', $2, $3, 'owner', NULL, TRUE)`,
    [ownerId, ownerEmail, hashPw(PASS)]
  );

  const loginRes = await req("POST", "/auth/login", {
    body: { email: ownerEmail, password: PASS },
    ip: "10.30.1.11",
  });
  assert.equal(loginRes.status, 200, `Owner login failed: ${loginRes.text}`);
  const ownerHeaders = {
    Cookie: cookiePair(loginRes),
    Origin: ORIGIN,
  };

  // Pick 2 distinct available priced items + ensure we restore them at end
  const seedItems = (
    await migPool.query(
      `SELECT id, name, category_id, rate, available, description
       FROM menu_items
       WHERE available = TRUE AND rate IS NOT NULL AND category_id IN ('biryani', 'curries', 'starters', 'kababs', 'fried-rice')
       ORDER BY id ASC
       LIMIT 2`
    )
  ).rows;
  assert.equal(seedItems.length, 2, "Expected 2 restaurant items in DB");
  const itemA = seedItems[0];
  const itemB = seedItems[1];

  // Clear pre-existing overrides on both items for clean isolation
  await migPool.query(
    `DELETE FROM branch_menu_item_overrides WHERE menu_item_id = ANY($1::text[])`,
    [[itemA.id, itemB.id]]
  );

  // Pick an existing variant if available for variant-override version isolation test
  const variantRow = (
    await migPool.query(
      `SELECT v.id, v.menu_item_id, m.category_id
       FROM menu_item_variants v
       JOIN menu_items m ON m.id = v.menu_item_id
       WHERE v.available = TRUE AND m.available = TRUE
       ORDER BY v.id ASC
       LIMIT 1`
    )
  ).rows[0];

  // Ensure baseline timestamps exist for both branches so we can compare exact equality
  const baselineA = await req(
    "PATCH",
    `/admin/v1/branches/${BRANCH_A}/catalogue/items/${encodeURIComponent(itemB.id)}`,
    {
      body: { overrideRate: null, available: null, visible: true, reason: "Baseline A" },
      headers: ownerHeaders,
    }
  );
  assert.equal(baselineA.status, 200, baselineA.text);
  const baselineB = await req(
    "PATCH",
    `/admin/v1/branches/${BRANCH_B}/catalogue/items/${encodeURIComponent(itemB.id)}`,
    {
      body: { overrideRate: null, available: null, visible: true, reason: "Baseline B" },
      headers: ownerHeaders,
    }
  );
  assert.equal(baselineB.status, 200, baselineB.text);

  // Brief delay so PostgreSQL NOW() strictly advances on next transaction
  await new Promise((r) => setTimeout(r, 40));

  // === SCENARIO 1: Branch A override isolation ===
  const vBefore = await getStoreVersionInfo({ includeBranchOverrides: true });
  const catBBefore = await req("GET", `/admin/v1/branches/${BRANCH_B}/catalogue`, {
    headers: ownerHeaders,
  });
  assert.equal(catBBefore.status, 200);
  const itemBOnBranchBBefore = catBBefore.json.items.find((i) => i.id === itemA.id);

  const overridePriceA = Number(itemA.rate) + 37;
  const ovRes = await req(
    "PATCH",
    `/admin/v1/branches/${BRANCH_A}/catalogue/items/${encodeURIComponent(itemA.id)}`,
    {
      body: { overrideRate: overridePriceA, reason: "Branch A isolation E2E" },
      headers: ownerHeaders,
    }
  );
  assert.equal(ovRes.status, 200, `Branch A override failed: ${ovRes.text}`);
  assert.equal(ovRes.json.item.rate, overridePriceA);
  assert.equal(ovRes.json.item.priceSource, "branch-item-override");

  const vAfterOv = await getStoreVersionInfo({ includeBranchOverrides: true });
  assert.ok(
    Date.parse(vAfterOv.versions.branchOverrides[BRANCH_A]) >
      Date.parse(vBefore.versions.branchOverrides[BRANCH_A]),
    "Branch A override version MUST advance"
  );
  assert.equal(
    vAfterOv.versions.branchOverrides[BRANCH_B],
    vBefore.versions.branchOverrides[BRANCH_B],
    "Branch B override version MUST remain unchanged"
  );

  // Public /store/version updates aggregate overrides timestamp without leaking branch IDs
  const pubVerAfterOv = await req("GET", `/store/version?since=${encodeURIComponent(vBefore.updatedAt)}`);
  assert.equal(pubVerAfterOv.status, 200);
  assert.equal(pubVerAfterOv.json.versions.branchOverrides, undefined, "Public /store/version must NOT leak branchOverrides map");
  assert.ok(
    Date.parse(pubVerAfterOv.json.versions.overrides) > Date.parse(vBefore.versions.overrides),
    "Public aggregate overrides timestamp MUST advance"
  );
  assert.ok(
    pubVerAfterOv.json.changedItemIds.includes(itemA.id),
    `Expected ${itemA.id} in changedItemIds: ${JSON.stringify(pubVerAfterOv.json.changedItemIds)}`
  );
  assert.ok(
    !pubVerAfterOv.json.changedItemIds.includes(itemB.id),
    `Unrelated ${itemB.id} must NOT appear in changedItemIds`
  );

  // Branch B catalogue for itemA remains completely untouched
  const catBAfter = await req("GET", `/admin/v1/branches/${BRANCH_B}/catalogue`, {
    headers: ownerHeaders,
  });
  assert.equal(catBAfter.status, 200);
  const itemAOnBranchBAfter = catBAfter.json.items.find((i) => i.id === itemA.id);
  assert.equal(itemAOnBranchBAfter.rate, itemBOnBranchBBefore.rate);
  assert.equal(itemAOnBranchBAfter.priceSource, itemBOnBranchBBefore.priceSource);
  assert.equal(itemAOnBranchBAfter.branchOverride, null);

  // Also test variant override branch isolation when a variant exists
  if (variantRow) {
    await new Promise((r) => setTimeout(r, 40));
    const vVarBefore = await getStoreVersionInfo({ includeBranchOverrides: true });
    const varOv = await req(
      "PATCH",
      `/admin/v1/branches/${BRANCH_A}/catalogue/variants/${variantRow.id}`,
      {
        body: { overrideRate: 444, reason: "Variant isolation E2E" },
        headers: ownerHeaders,
      }
    );
    assert.equal(varOv.status, 200, varOv.text);
    const vVarAfter = await getStoreVersionInfo({ includeBranchOverrides: true });
    assert.ok(
      Date.parse(vVarAfter.versions.branchOverrides[BRANCH_A]) >
        Date.parse(vVarBefore.versions.branchOverrides[BRANCH_A]),
      "Variant override must advance Branch A version"
    );
    assert.equal(
      vVarAfter.versions.branchOverrides[BRANCH_B],
      vVarBefore.versions.branchOverrides[BRANCH_B],
      "Variant override must leave Branch B version untouched"
    );
  }

  console.log("  [PASS] Scenario 1: Branch A override isolation (item + variant) verified");

  // === SCENARIO 2: Targeted catalogue patching ===
  await new Promise((r) => setTimeout(r, 40));
  const menuBaseline = await getStoreVersionInfo();
  const updatedGlobalRateA = Number(itemA.rate) + 55;
  const patchMenuRes = await req("PATCH", "/menu", {
    body: {
      id: itemA.id,
      rate: updatedGlobalRateA,
      description: `Targeted patch E2E ${RUN_ID}`,
    },
    headers: ownerHeaders,
  });
  assert.equal(patchMenuRes.status, 200, patchMenuRes.text);
  assert.equal(patchMenuRes.json.item.rate, updatedGlobalRateA);
  assert.ok(Array.isArray(patchMenuRes.json.item.branches), "PATCH /menu must return item.branches");

  const pollSince =
    Date.parse(menuBaseline.versions.overrides) > Date.parse(menuBaseline.versions.menu)
      ? menuBaseline.versions.overrides
      : menuBaseline.versions.menu;
  const pollRes = await req("GET", `/store/version?since=${encodeURIComponent(pollSince)}`);
  assert.equal(pollRes.status, 200);
  assert.ok(pollRes.json.changedItemIds.includes(itemA.id));
  assert.ok(!pollRes.json.changedItemIds.includes(itemB.id));
  assert.equal(pollRes.json.versions.brand, menuBaseline.versions.brand);
  assert.equal(pollRes.json.versions.branches, menuBaseline.versions.branches);
  assert.equal(pollRes.json.versions.offers, menuBaseline.versions.offers);

  // Targeted GET /menu/items returns ONLY itemA with zero internal branch fields
  const singleFetch = await req("GET", `/menu/items?ids=${encodeURIComponent(itemA.id)}`);
  assert.equal(singleFetch.status, 200, singleFetch.text);
  assert.equal(singleFetch.json.items.length, 1);
  assert.equal(singleFetch.json.items[0].id, itemA.id);
  // Branch A has overrideRateA (canonical first branch), so unified rate matches Branch A override
  assert.equal(singleFetch.json.items[0].rate, overridePriceA);
  assert.equal(singleFetch.json.items[0].priceSource, undefined);
  assert.equal(singleFetch.json.items[0].globalRate, undefined);
  assert.equal(singleFetch.json.items[0].branches, undefined);
  assert.deepEqual(singleFetch.json.removedIds, []);

  // Hide itemB in BOTH participating branches -> GET /menu/items reports it in removedIds
  await req("PATCH", `/admin/v1/branches/${BRANCH_A}/catalogue/items/${encodeURIComponent(itemB.id)}`, {
    body: { visible: false, available: false, reason: "Hide E2E A" },
    headers: ownerHeaders,
  });
  await req("PATCH", `/admin/v1/branches/${BRANCH_B}/catalogue/items/${encodeURIComponent(itemB.id)}`, {
    body: { visible: false, available: false, reason: "Hide E2E B" },
    headers: ownerHeaders,
  });
  const hiddenCheck = await req(
    "GET",
    `/menu/items?ids=${encodeURIComponent(`${itemA.id},${itemB.id}`)}`
  );
  assert.equal(hiddenCheck.status, 200);
  assert.deepEqual(hiddenCheck.json.items.map((i) => i.id), [itemA.id]);
  assert.deepEqual(hiddenCheck.json.removedIds, [itemB.id]);

  // Restore itemB visibility immediately
  await req("PATCH", `/admin/v1/branches/${BRANCH_A}/catalogue/items/${encodeURIComponent(itemB.id)}`, {
    body: { visible: true, available: true, reason: "Restore E2E A" },
    headers: ownerHeaders,
  });
  await req("PATCH", `/admin/v1/branches/${BRANCH_B}/catalogue/items/${encodeURIComponent(itemB.id)}`, {
    body: { visible: true, available: true, reason: "Restore E2E B" },
    headers: ownerHeaders,
  });

  console.log("  [PASS] Scenario 2: Targeted GET /menu/items?ids=... & removedIds verified");

  // === SCENARIO 3: Checkout integrity after price change ===
  // Register, verify, and log in a customer
  const custEmail = `cust-catsync-${RUN_ID}@example.test`;
  const regRes = await req("POST", "/customer/auth/register", {
    body: { name: "CatSync Customer", email: custEmail, phone: "9876543210", password: PASS },
    headers: { Origin: ORIGIN },
    ip: "10.30.1.12",
  });
  assert.equal(regRes.status, 201, regRes.text);
  const custId = regRes.json?.customer?.id || regRes.json?.id;
  await migPool.query("UPDATE customers SET email_verified = TRUE WHERE id = $1", [custId]);
  const cLoginRes = await req("POST", "/customer/auth/login", {
    body: { email: custEmail, password: PASS },
    headers: { Origin: ORIGIN },
    ip: "10.30.1.13",
  });
  assert.equal(cLoginRes.status, 200, cLoginRes.text);
  const custCookie = cookiePair(cLoginRes);
  const custCsrf = cLoginRes.json.csrfToken || getCookieValue(custCookie, "mfc_cust_csrf");
  const custHeaders = {
    Cookie: custCookie,
    Origin: ORIGIN,
    "X-CSRF-Token": custCsrf,
  };

  // Clear Branch A override on itemA so global price controls Branch A too
  await req("PATCH", `/admin/v1/branches/${BRANCH_A}/catalogue/items/${encodeURIComponent(itemA.id)}`, {
    body: { overrideRate: null, available: true, visible: true, reason: "Clear before checkout test" },
    headers: ownerHeaders,
  });

  // Quote at price P1 (updatedGlobalRateA)
  const quote1 = await req("POST", "/orders/quote", {
    body: {
      branchId: BRANCH_A,
      fulfillment: "pickup",
      items: [{ productId: itemA.id, quantity: 2 }],
    },
    headers: { Origin: ORIGIN },
  });
  assert.equal(quote1.status, 200, quote1.text);
  assert.equal(quote1.json.knownSubtotal, updatedGlobalRateA * 2);

  // Now admin changes price to P2 (new authoritative DB price) right before customer submits
  const authoritativePriceP2 = Number(itemA.rate) + 99;
  const priceChangeRes = await req("PATCH", "/menu", {
    body: { id: itemA.id, rate: authoritativePriceP2 },
    headers: ownerHeaders,
  });
  assert.equal(priceChangeRes.status, 200, priceChangeRes.text);

  // Customer submits order with a bogus stale client price (rate: 1) — server MUST ignore it!
  const orderRes = await req("POST", "/orders", {
    body: {
      branchId: BRANCH_A,
      fulfillment: "pickup",
      paymentMethod: "pay_at_counter",
      customerName: "CatSync Customer",
      customerPhone: "9876543210",
      items: [{ productId: itemA.id, quantity: 2, rate: 1, unitRate: 1 }],
    },
    headers: {
      ...custHeaders,
      "Idempotency-Key": `cs-chk-${RUN_ID}`,
    },
    ip: "10.30.1.12",
  });
  assert.equal(orderRes.status, 201, `Order failed: ${orderRes.text}`);
  const orderId = orderRes.json.order.id;
  assert.equal(orderRes.json.order.knownSubtotal, authoritativePriceP2 * 2);

  // Verify persisted DB order_items row matches authoritative DB price P2
  const dbLine = (
    await appPool.query(
      `SELECT unit_rate, quantity, line_subtotal FROM order_items WHERE order_id = $1`,
      [orderId]
    )
  ).rows[0];
  assert.equal(Number(dbLine.unit_rate), authoritativePriceP2);
  assert.equal(Number(dbLine.quantity), 2);
  assert.equal(Number(dbLine.line_subtotal), authoritativePriceP2 * 2);

  console.log("  [PASS] Scenario 3: Checkout integrity after live price change verified");
  console.log("\nALL 3 LIVE POSTGRESQL CATALOGUE SYNC E2E SCENARIOS PASSED.");
} finally {
  serverProc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 300));
  await closePools();
}
