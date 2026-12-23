import assert from "node:assert/strict";
import test from "node:test";
import { canPlaceDineInOrder } from "../lib/kitchenWorkflow.mjs";
import { computeOrderFingerprint } from "../db/repository.mjs";

test("R001: canPlaceDineInOrder enforces active, available, open session, and exact table/branch match", () => {
  const validTable = { id: "tbl_1", branchId: "thagarapuvalasa", active: true, available: true };
  const validSession = { id: "dis_1", branchId: "thagarapuvalasa", tableId: "tbl_1", status: "OPEN" };

  assert.deepEqual(
    canPlaceDineInOrder({
      table: validTable,
      session: validSession,
      expectedBranchId: "thagarapuvalasa",
      expectedTableId: "tbl_1",
    }),
    { ok: true }
  );

  // Missing table / missing session
  assert.equal(canPlaceDineInOrder({ table: null, session: validSession }).code, "TABLE_NOT_FOUND");
  assert.equal(canPlaceDineInOrder({ table: validTable, session: null }).code, "SESSION_NOT_FOUND");

  // Inactive table with open session
  const inactive = canPlaceDineInOrder({
    table: { ...validTable, active: false },
    session: validSession,
    expectedBranchId: "thagarapuvalasa",
    expectedTableId: "tbl_1",
  });
  assert.equal(inactive.ok, false);
  assert.equal(inactive.status, 409);
  assert.equal(inactive.code, "TABLE_INACTIVE");

  // Unavailable table with open session
  const unavailable = canPlaceDineInOrder({
    table: { ...validTable, available: false },
    session: validSession,
    expectedBranchId: "thagarapuvalasa",
    expectedTableId: "tbl_1",
  });
  assert.equal(unavailable.ok, false);
  assert.equal(unavailable.status, 409);
  assert.equal(unavailable.code, "TABLE_UNAVAILABLE");

  // Closed session on active & available table
  const closed = canPlaceDineInOrder({
    table: validTable,
    session: { ...validSession, status: "CLOSED" },
    expectedBranchId: "thagarapuvalasa",
    expectedTableId: "tbl_1",
  });
  assert.equal(closed.ok, false);
  assert.equal(closed.status, 409);
  assert.equal(closed.code, "SESSION_CLOSED");

  // Session from another branch
  const wrongBranch = canPlaceDineInOrder({
    table: validTable,
    session: validSession,
    expectedBranchId: "sangivalasa",
    expectedTableId: "tbl_1",
  });
  assert.equal(wrongBranch.ok, false);
  assert.equal(wrongBranch.status, 403);
  assert.equal(wrongBranch.code, "SESSION_BRANCH_MISMATCH");

  // Table/session branch mismatch (defense in depth)
  const crossBranchLink = canPlaceDineInOrder({
    table: { ...validTable, branchId: "sangivalasa" },
    session: validSession,
    expectedBranchId: "thagarapuvalasa",
    expectedTableId: "tbl_1",
  });
  assert.equal(crossBranchLink.ok, false);
  assert.equal(crossBranchLink.status, 403);
  assert.equal(crossBranchLink.code, "SESSION_BRANCH_MISMATCH");

  // Session associated with another table
  const wrongTable = canPlaceDineInOrder({
    table: validTable,
    session: validSession,
    expectedBranchId: "thagarapuvalasa",
    expectedTableId: "tbl_other",
  });
  assert.equal(wrongTable.ok, false);
  assert.equal(wrongTable.status, 409);
  assert.equal(wrongTable.code, "TABLE_SESSION_MISMATCH");
});

test("R001: computeOrderFingerprint includes dineInTableId only when supplied", () => {
  const base = {
    branchId: "thagarapuvalasa",
    fulfillment: "pickup",
    customerName: "Asha",
    customerPhone: "9876543210",
    items: [{ productId: "sw_1", quantity: 1 }],
  };
  assert.equal(
    computeOrderFingerprint(base),
    computeOrderFingerprint({ ...base, dineInSessionId: null, dineInTableId: null })
  );
  const fpA = computeOrderFingerprint({
    ...base,
    fulfillment: "dine_in",
    dineInSessionId: "dis_1",
    dineInTableId: "tbl_1",
  });
  const fpB = computeOrderFingerprint({
    ...base,
    fulfillment: "dine_in",
    dineInSessionId: "dis_1",
    dineInTableId: "tbl_2",
  });
  assert.notEqual(fpA, fpB);
});
