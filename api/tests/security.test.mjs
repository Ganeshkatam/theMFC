import test from "node:test";
import assert from "node:assert/strict";
import { evaluateBranchAuthorization } from "../lib/permissions.mjs";
import {
  ALLOWED_ORDER_TRANSITIONS,
  computeOrderFingerprint,
  generateUniqueOrderId,
} from "../db/repository.mjs";

test("evaluateBranchAuthorization fails closed for managers without active membership", () => {
  assert.equal(
    evaluateBranchAuthorization({
      user: { id: "m1", role: "manager", active: true, branchId: null },
      memberships: [],
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "orders.view",
    }).status,
    403
  );
  assert.equal(
    evaluateBranchAuthorization({
      user: { id: "m2", role: "manager", active: true, branchId: "thagarapuvalasa" },
      memberships: [],
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "orders.view",
    }).status,
    403
  );
});

test("evaluateBranchAuthorization enforces branch equality for assigned managers and allows owners", () => {
  const manager = { id: "m3", role: "manager", active: true };
  const memberships = [
    { branchId: "sangivalasa", role: "branch_manager", status: "active" },
  ];
  assert.equal(
    evaluateBranchAuthorization({
      user: manager,
      memberships,
      targetBranchId: "sangivalasa",
      requiredPermission: "audit.view",
    }).allowed,
    true
  );
  assert.equal(
    evaluateBranchAuthorization({
      user: manager,
      memberships,
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "audit.view",
    }).status,
    403
  );

  const owner = { id: "o1", role: "owner", active: true };
  assert.equal(
    evaluateBranchAuthorization({
      user: owner,
      memberships: [],
      targetBranchId: "sangivalasa",
      requiredPermission: "audit.view",
    }).allowed,
    true
  );
});

test("ALLOWED_ORDER_TRANSITIONS enforces exhaustive canonical 3x3 V1 order lifecycle matrix", () => {
  const expected = {
    SUBMITTED: ["ACCEPTED", "REJECTED"],
    ACCEPTED: [],
    REJECTED: [],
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
      { productId: "chicken-dum-biryani", quantity: 2 },
      { productId: "paneer-butter-masala", quantity: 1 },
    ],
  };

  const reordered = {
    ...base,
    items: [
      { productId: "paneer-butter-masala", quantity: 1 },
      { productId: "chicken-dum-biryani", quantity: 2 },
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
        { productId: "chicken-dum-biryani", quantity: 3 },
        { productId: "paneer-butter-masala", quantity: 1 },
      ],
    })
  );
});

test("generateUniqueOrderId includes branch initial prefix and stays collision-free under burst", () => {
  const thg = generateUniqueOrderId({ id: "thagarapuvalasa" });
  const sng = generateUniqueOrderId({ id: "sangivalasa" });
  const leg = generateUniqueOrderId({ id: "legacy-branch" });
  assert.match(thg, /^MFCTHA[A-Z0-9]+[A-F0-9]{8}$/);
  assert.match(sng, /^MFCSAN[A-Z0-9]+[A-F0-9]{8}$/);
  assert.match(leg, /^MFCLEG[A-Z0-9]+[A-F0-9]{8}$/);

  const ids = new Set();
  for (let i = 0; i < 1000; i++) {
    const id = generateUniqueOrderId({ id: "thagarapuvalasa" });
    assert.match(id, /^MFCTHA[A-Z0-9]+[A-F0-9]{8}$/);
    ids.add(id);
  }
  assert.equal(ids.size, 1000);
});
