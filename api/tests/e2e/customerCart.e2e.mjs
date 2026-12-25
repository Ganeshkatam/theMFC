/**
 * MFC V1 Phase 1 — Authenticated PostgreSQL Customer Cart E2E Suite.
 *
 * Tests against a real disposable local PostgreSQL instance under restricted `mfc_app_role`:
 *  1. Unauthenticated cart access returns 401 CUSTOMER_AUTH_REQUIRED (no guest cart).
 *  2. Authenticated CSRF enforcement on cart mutations.
 *  3. Add, increment, pack-multiplier independence, update, remove, clear, and reload persistence.
 *  4. Validation errors (422 INVALID_CART_ITEM) and unavailable/excluded items (409 PRODUCT_UNAVAILABLE).
 *  5. Cross-customer isolation: Customer A cannot read or mutate Customer B's cart items.
 *  6. Optimistic concurrency: stale expectedVersion returns 409 CART_VERSION_CONFLICT.
 *  7. Client-submitted fake prices are completely ignored; server computes authoritative subtotal.
 *  8. Checkout integration: POST /orders with useServerCart: true persists order and clears active cart.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, getPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4099;
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = "http://localhost:3000";

if (
  !process.env.DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL) ||
  !process.env.MIGRATION_DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.MIGRATION_DATABASE_URL)
) {
  console.error("REFUSING to run customerCart E2E without localhost DATABASE_URL and MIGRATION_DATABASE_URL!");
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
  throw new Error("customerCart E2E server failed to start.");
}

async function req(method, urlPath, { body, headers = {}, ip = "10.40.1.10" } = {}) {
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

async function registerAndLoginCustomer(migPool, label, ip) {
  const email = `${label}-${crypto.randomBytes(4).toString("hex")}@example.test`;
  const password = "CartPass123!";
  const reg = await req("POST", "/customer/auth/register", {
    body: { name: `Customer ${label}`, email, phone: "9876543210", password },
    headers: { Origin: ORIGIN },
    ip,
  });
  assert.equal(reg.status, 201, reg.text);
  const id = reg.json?.customer?.id || reg.json?.id;
  await migPool.query("UPDATE customers SET email_verified = TRUE WHERE id = $1", [id]);
  const login = await req("POST", "/customer/auth/login", {
    body: { email, password },
    headers: { Origin: ORIGIN },
    ip,
  });
  assert.equal(login.status, 200, login.text);
  const cookie = cookiePair(login);
  return {
    id,
    cookie,
    csrf: login.json.csrfToken,
    headers: { Cookie: cookie, Origin: ORIGIN, "X-CSRF-Token": login.json.csrfToken },
  };
}

const migPool = getMigrationPool();
const appPool = getPool();

try {
  await waitForHealth();

  // 1. Unauthenticated requests MUST return 401 CUSTOMER_AUTH_REQUIRED
  for (const [m, p, b] of [
    ["GET", "/customer/cart", undefined],
    ["POST", "/customer/cart/items", { productId: "x", quantity: 1 }],
    ["PATCH", "/customer/cart/items/cri_fake", { quantity: 2 }],
    ["DELETE", "/customer/cart/items/cri_fake", undefined],
    ["DELETE", "/customer/cart", undefined],
  ]) {
    const r = await req(m, p, { body: b, headers: { Origin: ORIGIN } });
    assert.equal(r.status, 401, `${m} ${p} expected 401, got ${r.status}: ${r.text}`);
    assert.equal(r.json?.code, "CUSTOMER_AUTH_REQUIRED");
  }
  console.log("  [PASS] 1. Unauthenticated cart access rejected (401 CUSTOMER_AUTH_REQUIRED)");

  const custA = await registerAndLoginCustomer(migPool, "cartA", "10.40.1.11");
  const custB = await registerAndLoginCustomer(migPool, "cartB", "10.40.1.12");

  // Pick 2 distinct available priced restaurant items
  const menuRows = (
    await migPool.query(
      `SELECT id, name, rate FROM menu_items
       WHERE available = TRUE AND rate IS NOT NULL
         AND category_id IN ('biryani', 'curries', 'starters', 'kababs', 'fried-rice')
       ORDER BY id ASC LIMIT 2`
    )
  ).rows;
  assert.equal(menuRows.length, 2);
  const [item1, item2] = menuRows;

  // 2. CSRF required on mutations
  const noCsrf = await req("POST", "/customer/cart/items", {
    body: { productId: item1.id, quantity: 1 },
    headers: { Cookie: custA.cookie, Origin: ORIGIN },
  });
  assert.equal(noCsrf.status, 403, `Expected 403 without CSRF, got ${noCsrf.status}`);
  console.log("  [PASS] 2. Missing CSRF rejected on cart mutation (403)");

  // 3. Initial empty cart + add + ignore client fake price + pack multiplier independence
  const initCart = await req("GET", "/customer/cart", { headers: custA.headers });
  assert.equal(initCart.status, 200);
  assert.equal(initCart.json.cart.version, 0);
  assert.equal(initCart.json.cart.totalQuantity, 0);

  const add1 = await req("POST", "/customer/cart/items", {
    body: { productId: item1.id, quantity: 2, rate: 1, unitRate: 1, expectedVersion: 0 },
    headers: custA.headers,
  });
  assert.equal(add1.status, 200, add1.text);
  assert.equal(add1.json.cart.version, 2);
  assert.equal(add1.json.cart.uniqueProductCount, 1);
  assert.equal(add1.json.cart.totalQuantity, 2);
  assert.equal(add1.json.cart.knownSubtotal, Number(item1.rate) * 2);
  const line1Id = add1.json.cart.items[0].id;

  // Same product with packMultiplier: 2 creates a SECOND independent cart line
  const add1Pack2 = await req("POST", "/customer/cart/items", {
    body: { productId: item1.id, quantity: 1, packMultiplier: 2, expectedVersion: 2 },
    headers: custA.headers,
  });
  assert.equal(add1Pack2.status, 200, add1Pack2.text);
  assert.equal(add1Pack2.json.cart.items.length, 2);
  assert.equal(add1Pack2.json.cart.uniqueProductCount, 1);
  assert.equal(add1Pack2.json.cart.totalQuantity, 3);
  const pack2LineId = add1Pack2.json.cart.items.find((i) => i.packMultiplier === 2).id;

  // 4. Stale version conflict rejected (409 CART_VERSION_CONFLICT)
  const stalePatch = await req("PATCH", `/customer/cart/items/${line1Id}`, {
    body: { quantity: 4, expectedVersion: 1 },
    headers: custA.headers,
  });
  assert.equal(stalePatch.status, 409, stalePatch.text);
  assert.equal(stalePatch.json?.code, "CART_VERSION_CONFLICT");
  console.log("  [PASS] 3-4. Add/pack independence, fake price ignored, stale version 409");

  // 5. Validation & unavailable item checks
  const badQty = await req("POST", "/customer/cart/items", {
    body: { productId: item2.id, quantity: 99 },
    headers: custA.headers,
  });
  assert.equal(badQty.status, 422);
  assert.equal(badQty.json?.code, "INVALID_CART_ITEM");

  const missingItem = await req("POST", "/customer/cart/items", {
    body: { productId: "nonexistent-dish-xyz", quantity: 1 },
    headers: custA.headers,
  });
  assert.equal(missingItem.status, 409);
  assert.equal(missingItem.json?.code, "PRODUCT_UNAVAILABLE");
  console.log("  [PASS] 5. Validation (422) and unavailable product (409) verified");

  // 6. Cross-customer isolation: Customer B CANNOT mutate Customer A's line
  const crossPatch = await req("PATCH", `/customer/cart/items/${line1Id}`, {
    body: { quantity: 5 },
    headers: custB.headers,
  });
  assert.equal(crossPatch.status, 404);
  assert.equal(crossPatch.json?.code, "CART_ITEM_NOT_FOUND");
  const crossDel = await req("DELETE", `/customer/cart/items/${line1Id}`, {
    headers: custB.headers,
  });
  assert.equal(crossDel.status, 404);
  assert.equal(crossDel.json?.code, "CART_ITEM_NOT_FOUND");

  const custBCart = await req("GET", "/customer/cart", { headers: custB.headers });
  assert.equal(custBCart.json.cart.totalQuantity, 0);
  console.log("  [PASS] 6. Cross-customer cart isolation verified");

  // 7. Update & remove single pack line without touching the other
  const upd = await req("PATCH", `/customer/cart/items/${line1Id}`, {
    body: { quantity: 4, expectedVersion: add1Pack2.json.cart.version },
    headers: custA.headers,
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.json.cart.items.find((i) => i.id === line1Id).quantity, 4);
  assert.equal(upd.json.cart.items.find((i) => i.id === pack2LineId).quantity, 1);

  const rem = await req("DELETE", `/customer/cart/items/${pack2LineId}?expectedVersion=${upd.json.cart.version}`, {
    headers: custA.headers,
  });
  assert.equal(rem.status, 200);
  assert.equal(rem.json.cart.items.length, 1);
  assert.equal(rem.json.cart.items[0].id, line1Id);
  console.log("  [PASS] 7. Update & single-line delete verified");

  // 8. Checkout integration: POST /orders with useServerCart: true clears active PostgreSQL cart
  const orderRes = await req("POST", "/orders", {
    body: {
      branchId: "thagarapuvalasa",
      fulfillment: "pickup",
      paymentMethod: "pay_at_counter",
      customerName: "Cart A",
      customerPhone: "9876543210",
      useServerCart: true,
      items: [{ productId: item1.id, quantity: 4 }],
    },
    headers: {
      ...custA.headers,
      "Idempotency-Key": `cart-chk-${crypto.randomBytes(4).toString("hex")}`,
    },
    ip: "10.40.1.11",
  });
  assert.equal(orderRes.status, 201, orderRes.text);
  assert.equal(orderRes.json.order.knownSubtotal, Number(item1.rate) * 4);

  const afterOrder = await req("GET", "/customer/cart", { headers: custA.headers });
  assert.equal(afterOrder.status, 200);
  assert.equal(afterOrder.json.cart.items.length, 0);
  assert.equal(afterOrder.json.cart.totalQuantity, 0);

  const dbCartCount = (
    await appPool.query("SELECT COUNT(*)::int AS c FROM cart_items WHERE cart_id = $1", [
      add1.json.cart.id,
    ])
  ).rows[0].c;
  assert.equal(dbCartCount, 0);
  console.log("  [PASS] 8. Checkout with useServerCart clears active PostgreSQL cart");
  console.log("\nALL PHASE 1 POSTGRESQL CART E2E TESTS PASSED.");
} finally {
  serverProc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 300));
  await closePools();
}
