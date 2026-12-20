import test from "node:test";
import assert from "node:assert/strict";
import { resolveBranchScope } from "../db/analytics.mjs";
import { ALLOWED_ORDER_TRANSITIONS } from "../db/repository.mjs";

test("resolveBranchScope fails closed for managers without assigned branch", () => {
  const unscopedManager = { role: "manager", branchId: null };
  const result = resolveBranchScope(unscopedManager, null);
  assert.equal(result.status, 403);
  assert.ok(result.error);

  const emptyManager = { role: "manager", branchId: "" };
  assert.equal(resolveBranchScope(emptyManager, "thagarapuvalasa").status, 403);
});

test("resolveBranchScope enforces branch equality for assigned managers", () => {
  const manager = { role: "manager", branchId: "sangivalasa" };
  assert.deepEqual(resolveBranchScope(manager, null), { branchId: "sangivalasa" });
  assert.deepEqual(resolveBranchScope(manager, "sangivalasa"), {
    branchId: "sangivalasa",
  });
  assert.equal(resolveBranchScope(manager, "thagarapuvalasa").status, 403);
});

test("ALLOWED_ORDER_TRANSITIONS enforces valid order lifecycle state machine", () => {
  assert.equal(ALLOWED_ORDER_TRANSITIONS.ORDER_PLACED.has("CONFIRMED"), true);
  assert.equal(ALLOWED_ORDER_TRANSITIONS.ORDER_PLACED.has("CANCELLED"), true);
  assert.equal(ALLOWED_ORDER_TRANSITIONS.ORDER_PLACED.has("DELIVERED"), false);

  assert.equal(ALLOWED_ORDER_TRANSITIONS.CONFIRMED.has("PREPARING"), true);
  assert.equal(ALLOWED_ORDER_TRANSITIONS.PREPARING.has("READY_FOR_PICKUP"), true);
  assert.equal(ALLOWED_ORDER_TRANSITIONS.PREPARING.has("OUT_FOR_DELIVERY"), true);

  assert.equal(ALLOWED_ORDER_TRANSITIONS.READY_FOR_PICKUP.has("DELIVERED"), true);
  assert.equal(ALLOWED_ORDER_TRANSITIONS.OUT_FOR_DELIVERY.has("DELIVERED"), true);

  // Terminal states cannot reopen
  assert.equal(ALLOWED_ORDER_TRANSITIONS.DELIVERED.size, 0);
  assert.equal(ALLOWED_ORDER_TRANSITIONS.CANCELLED.size, 0);
});
