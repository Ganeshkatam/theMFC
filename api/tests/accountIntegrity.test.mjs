import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { computeOrderFingerprint } from "../db/repository.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(__dirname, "..");

test("ACC-006: computeOrderFingerprint binds idempotency hash to authenticated customerId", () => {
  const base = {
    branchId: "thagarapuvalasa",
    fulfillment: "pickup",
    customerName: "Vikas",
    customerPhone: "9876543210",
    items: [{ productId: "biryani-chicken", quantity: 2, packMultiplier: 1 }],
  };

  const custA = computeOrderFingerprint({ ...base, customerId: "cust_aaa" });
  const custB = computeOrderFingerprint({ ...base, customerId: "cust_bbb" });
  const guest = computeOrderFingerprint({ ...base, customerId: null });

  assert.notEqual(custA, custB, "Different customers must never share order fingerprint");
  assert.notEqual(custA, guest, "Authenticated customer and guest must never share fingerprint");
});

test("ACC-006: server.mjs derives customer identity before idempotency replay and rejects cross-account reuse", async () => {
  const serverSrc = await fs.readFile(path.join(API_ROOT, "server.mjs"), "utf-8");
  const ordersStart = serverSrc.indexOf('if (req.method === "POST" && pathname === "/orders")');
  assert.ok(ordersStart > -1);
  const block = serverSrc.slice(ordersStart, ordersStart + 8000);

  const authIdx = block.indexOf("const customerSession = await readCustomerAuth(req);");
  const replayIdx = block.indexOf("const replay = await getOrderByIdempotencyKey(idempotencyKey);");
  assert.ok(authIdx > -1 && replayIdx > -1);
  assert.ok(authIdx < replayIdx, "readCustomerAuth must run BEFORE idempotency replay lookup");
  assert.ok(
    block.includes("if (replayOwner !== authenticatedCustomerId)"),
    "Idempotency replay must reject cross-account key reuse"
  );
  assert.ok(
    serverSrc.includes('req.method === "PATCH" && pathname === "/customer/auth/me"'),
    "PATCH /customer/auth/me profile endpoint must exist"
  );
  assert.ok(
    block.includes('code: "CUSTOMER_AUTH_REQUIRED"'),
    "POST /orders must reject unauthenticated requests with 401 CUSTOMER_AUTH_REQUIRED"
  );
  assert.ok(authIdx < block.indexOf("const body = await readBody(req);"), "Customer auth check must run immediately on POST /orders");
});

test("ACC-001: createOrder rejects missing customerId as defense-in-depth", async () => {
  const { createOrder } = await import("../db/repository.mjs");
  await assert.rejects(
    () => createOrder({ id: "ord_test" }, { customerId: null }),
    (err) => err?.code === "CUSTOMER_AUTH_REQUIRED" && err?.httpStatus === 401
  );
});

test("ACC-004 & Migration 023: order history includes offer/pack fields and DB enforces single default address + customer idempotency index", async () => {
  const repoSrc = await fs.readFile(path.join(API_ROOT, "db/orderLifecycleRepository.mjs"), "utf-8");
  const fnStart = repoSrc.indexOf("export async function listCustomerOrders(");
  assert.ok(fnStart > -1);
  const fnBody = repoSrc.slice(fnStart, fnStart + 4000);
  for (const field of ["discountAmountInr", "payableTotalInr", "couponCode", "packMultiplier", "variantId"]) {
    assert.ok(fnBody.includes(field), `listCustomerOrders missing ${field}`);
  }

  const migSql = await fs.readFile(
    path.join(API_ROOT, "db/migrations/023_account_integrity_constraints.sql"),
    "utf-8"
  );
  assert.ok(migSql.includes("idx_customer_addresses_single_default"));
  assert.ok(migSql.includes("WHERE is_default = TRUE"));
  assert.ok(migSql.includes("idx_orders_customer_idempotency_unique"));
});
