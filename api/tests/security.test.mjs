import test from "node:test";
import assert from "node:assert/strict";
import { resolveBranchScope } from "../db/analytics.mjs";
import {
  ALLOWED_ORDER_TRANSITIONS,
  computeOrderFingerprint,
  generateUniqueOrderId,
} from "../db/repository.mjs";

test("resolveBranchScope fails closed for managers without assigned branch", () => {
  assert.equal(resolveBranchScope({ role: "manager", branchId: null }, null).status, 403);
  assert.equal(resolveBranchScope({ role: "manager", branchId: "" }, "thagarapuvalasa").status, 403);
  assert.equal(resolveBranchScope({ role: "manager", branchId: null }, "thagarapuvalasa").status, 403);
});

test("resolveBranchScope enforces branch equality for assigned managers and allows owners", () => {
  const manager = { role: "manager", branchId: "sangivalasa" };
  assert.deepEqual(resolveBranchScope(manager, null), { branchId: "sangivalasa" });
  assert.deepEqual(resolveBranchScope(manager, "sangivalasa"), { branchId: "sangivalasa" });
  assert.equal(resolveBranchScope(manager, "thagarapuvalasa").status, 403);

  const owner = { role: "owner", branchId: null };
  assert.deepEqual(resolveBranchScope(owner, null), { branchId: null });
  assert.deepEqual(resolveBranchScope(owner, "pydibhimavaram"), {
    branchId: "pydibhimavaram",
  });
});

test("ALLOWED_ORDER_TRANSITIONS enforces exhaustive 7x7 order lifecycle matrix", () => {
  const expected = {
    ORDER_PLACED: ["CONFIRMED", "CANCELLED"],
    CONFIRMED: ["PREPARING", "CANCELLED"],
    PREPARING: ["READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "CANCELLED"],
    READY_FOR_PICKUP: ["DELIVERED", "CANCELLED"],
    OUT_FOR_DELIVERY: ["DELIVERED", "CANCELLED"],
    DELIVERED: [],
    CANCELLED: [],
  };
  const statuses = Object.keys(expected);

  for (const from of statuses) {
    for (const to of statuses) {
      const shouldAllow = expected[from].includes(to);
      assert.equal(
        ALLOWED_ORDER_TRANSITIONS[from].has(to),
        shouldAllow,
        `Transition ${from} -> ${to} expected ${shouldAllow}`
      );
    }
  }
});

test("computeOrderFingerprint is stable across item order and sensitive to payload changes", () => {
  const base = {
    branchId: "thagarapuvalasa",
    fulfillment: "pickup",
    customerName: "Asha Rao",
    customerPhone: "9876543210",
    deliveryAddress: "",
    instructions: "No nuts",
    items: [
      { productId: "butter-murukku", quantity: 2 },
      { productId: "dry-fruit-pootharekulu", quantity: 1 },
    ],
  };

  const reordered = {
    ...base,
    items: [
      { productId: "dry-fruit-pootharekulu", quantity: 1 },
      { productId: "butter-murukku", quantity: 2 },
    ],
  };

  const fpBase = computeOrderFingerprint(base);
  assert.equal(fpBase, computeOrderFingerprint(reordered));

  assert.notEqual(fpBase, computeOrderFingerprint({ ...base, branchId: "sangivalasa" }));
  assert.notEqual(fpBase, computeOrderFingerprint({ ...base, fulfillment: "delivery" }));
  assert.notEqual(fpBase, computeOrderFingerprint({ ...base, customerPhone: "9876543211" }));
  assert.notEqual(
    fpBase,
    computeOrderFingerprint({
      ...base,
      items: [
        { productId: "butter-murukku", quantity: 3 },
        { productId: "dry-fruit-pootharekulu", quantity: 1 },
      ],
    })
  );
});

test("generateUniqueOrderId includes branch initial prefix and stays collision-free under burst", () => {
  const thg = generateUniqueOrderId({ id: "thagarapuvalasa" });
  const sng = generateUniqueOrderId({ id: "sangivalasa" });
  const pyd = generateUniqueOrderId({ id: "pydibhimavaram" });
  assert.match(thg, /^MFC-THA-[A-Z0-9]+-[A-F0-9]{8}$/);
  assert.match(sng, /^MFC-SAN-[A-Z0-9]+-[A-F0-9]{8}$/);
  assert.match(pyd, /^MFC-PYD-[A-Z0-9]+-[A-F0-9]{8}$/);

  const ids = new Set();
  for (let i = 0; i < 1000; i++) {
    const id = generateUniqueOrderId({ id: "thagarapuvalasa" });
    assert.match(id, /^MFC-THA-[A-Z0-9]+-[A-F0-9]{8}$/);
    ids.add(id);
  }
  assert.equal(ids.size, 1000);
});
