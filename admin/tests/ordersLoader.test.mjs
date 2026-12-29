import assert from "node:assert/strict";
import test from "node:test";
import {
  dedupeAndSortOrders,
  loadScopedOrders,
  resolveOrderTargetBranches,
} from "../src/features/orders/ordersLoader.ts";

const BRANCHES = [
  { id: "thagarapuvalasa" },
  { id: "sangivalasa" },
];

const mkOrder = (id, branchId, createdAt, updatedAt = createdAt) => ({
  id,
  branchId,
  branchName: branchId,
  branchPhone: "9876543210",
  fulfillment: "pickup",
  customerName: "Guest",
  customerPhone: "9848012345",
  knownSubtotal: 250,
  hasUnlistedRates: false,
  status: "SUBMITTED",
  lines: [],
  createdAt,
  updatedAt,
});

test("1. single-branch manager resolves strictly to assigned branch", async () => {
  const target = resolveOrderTargetBranches({
    isOwner: false,
    selectedBranchId: null,
    branches: BRANCHES,
    allowedBranchIds: ["thagarapuvalasa"],
  });
  assert.deepEqual(target, {
    mode: "scoped",
    branchIds: ["thagarapuvalasa"],
    unauthorized: false,
  });
  const calls = [];
  const res = await loadScopedOrders({
    target,
    fetcher: async (url) => {
      calls.push(url);
      return { orders: [mkOrder("O1", "thagarapuvalasa", "2026-12-29T10:00:00Z")] };
    },
  });
  assert.deepEqual(calls, ["/admin/orders?branchId=thagarapuvalasa"]);
  assert.equal(res.orders.length, 1);
  assert.equal(res.partial, false);
});

test("2. multi-branch manager with selectedBranchId=null fetches each authorized branch explicitly", async () => {
  const target = resolveOrderTargetBranches({
    isOwner: false,
    selectedBranchId: null,
    branches: BRANCHES,
    allowedBranchIds: ["thagarapuvalasa", "sangivalasa"],
  });
  assert.deepEqual(target, {
    mode: "scoped",
    branchIds: ["thagarapuvalasa", "sangivalasa"],
    unauthorized: false,
  });
  const calls = [];
  const res = await loadScopedOrders({
    target,
    fetcher: async (url) => {
      calls.push(url);
      if (url.includes("thagarapuvalasa")) {
        return { orders: [mkOrder("O1", "thagarapuvalasa", "2026-12-29T10:00:00Z")] };
      }
      return { orders: [mkOrder("O2", "sangivalasa", "2026-12-29T11:00:00Z")] };
    },
  });
  assert.deepEqual(calls, [
    "/admin/orders?branchId=thagarapuvalasa",
    "/admin/orders?branchId=sangivalasa",
  ]);
  assert.deepEqual(res.orders.map((o) => o.id), ["O2", "O1"]);
  assert.equal(res.partial, false);
});

test("3. owner global view calls unscoped /admin/orders once", async () => {
  const target = resolveOrderTargetBranches({
    isOwner: true,
    selectedBranchId: null,
    branches: BRANCHES,
    allowedBranchIds: null,
  });
  assert.equal(target.mode, "global");
  const calls = [];
  await loadScopedOrders({
    target,
    fetcher: async (url) => {
      calls.push(url);
      return { orders: [mkOrder("O1", "thagarapuvalasa", "2026-12-29T10:00:00Z")] };
    },
  });
  assert.deepEqual(calls, ["/admin/orders"]);
});

test("4. explicit authorized branch selection narrows to that branch", () => {
  const target = resolveOrderTargetBranches({
    isOwner: false,
    selectedBranchId: "sangivalasa",
    branches: BRANCHES,
    allowedBranchIds: ["thagarapuvalasa", "sangivalasa"],
  });
  assert.deepEqual(target, {
    mode: "scoped",
    branchIds: ["sangivalasa"],
    unauthorized: false,
  });
});

test("5. unauthorized branch selection fails closed without issuing network calls", async () => {
  const target = resolveOrderTargetBranches({
    isOwner: false,
    selectedBranchId: "sangivalasa",
    branches: BRANCHES,
    allowedBranchIds: ["thagarapuvalasa"],
  });
  assert.equal(target.mode, "empty");
  assert.equal(target.unauthorized, true);
  let called = false;
  const res = await loadScopedOrders({
    target,
    fetcher: async () => {
      called = true;
      return { orders: [] };
    },
  });
  assert.equal(called, false);
  assert.equal(res.unauthorized, true);
  assert.equal(res.orders.length, 0);
});

test("6. empty membership fails closed without issuing network calls", async () => {
  const target = resolveOrderTargetBranches({
    isOwner: false,
    selectedBranchId: null,
    branches: BRANCHES,
    allowedBranchIds: [],
  });
  assert.equal(target.mode, "empty");
  assert.equal(target.unauthorized, true);
  const res = await loadScopedOrders({
    target,
    fetcher: async () => ({ orders: [] }),
  });
  assert.equal(res.unauthorized, true);
});

test("7. partial request failure preserves fulfilled branch orders and surfaces failedBranchIds", async () => {
  const target = {
    mode: "scoped",
    branchIds: ["thagarapuvalasa", "sangivalasa"],
    unauthorized: false,
  };
  const res = await loadScopedOrders({
    target,
    fetcher: async (url) => {
      if (url.includes("sangivalasa")) throw new Error("Sangivalasa 503");
      return { orders: [mkOrder("O1", "thagarapuvalasa", "2026-12-29T10:00:00Z")] };
    },
  });
  assert.equal(res.partial, true);
  assert.deepEqual(res.failedBranchIds, ["sangivalasa"]);
  assert.equal(res.firstError, "Sangivalasa 503");
  assert.deepEqual(res.orders.map((o) => o.id), ["O1"]);
});

test("8. duplicate records across merged responses are deduplicated keeping newest updatedAt", () => {
  const older = mkOrder("O1", "thagarapuvalasa", "2026-12-29T10:00:00Z", "2026-12-29T10:01:00Z");
  const newer = {
    ...mkOrder("O1", "thagarapuvalasa", "2026-12-29T10:00:00Z", "2026-12-29T10:05:00Z"),
    status: "ACCEPTED",
  };
  const out = dedupeAndSortOrders([older, newer]);
  assert.equal(out.length, 1);
  assert.equal(out[0].status, "ACCEPTED");
});

test("9. request cancellation during branch switching sets aborted=true and ignores stale data", async () => {
  const controller = new AbortController();
  const target = {
    mode: "scoped",
    branchIds: ["thagarapuvalasa", "sangivalasa"],
    unauthorized: false,
  };
  const res = await loadScopedOrders({
    target,
    signal: controller.signal,
    fetcher: async (_url, { signal } = {}) => {
      controller.abort();
      if (signal?.aborted) {
        const err = new Error("aborted");
        err.name = "AbortError";
        throw err;
      }
      return { orders: [mkOrder("O-STALE", "thagarapuvalasa", "2026-12-29T10:00:00Z")] };
    },
  });
  assert.equal(res.aborted, true);
  assert.equal(res.orders.length, 0);
});
