import test from "node:test";
import assert from "node:assert/strict";
import {
  computeBranchPerformance,
  computeCategoryPerformance,
  computeFulfillment,
  computeOverview,
  computeSubtotalTrend,
  computeTopProducts,
  resolveBranchScope,
  resolveDateRange,
  toIstDateStr,
} from "../db/analytics.mjs";

const NOW = new Date("2026-12-13T06:00:00.000Z"); // 2026-12-13 11:30 IST

test("resolveDateRange handles IST boundaries and custom validation", () => {
  assert.equal(toIstDateStr(new Date("2026-12-12T18:30:00.000Z")), "2026-12-13");

  const today = resolveDateRange({ period: "today" }, NOW);
  assert.equal(today.startDate, "2026-12-13");
  assert.equal(today.endDate, "2026-12-13");
  assert.equal(today.dayCount, 1);

  const seven = resolveDateRange({ period: "last_7_days" }, NOW);
  assert.equal(seven.startDate, "2026-12-07");
  assert.equal(seven.endDate, "2026-12-13");
  assert.equal(seven.dayCount, 7);

  const badOrder = resolveDateRange(
    { period: "custom", startDate: "2026-12-10", endDate: "2026-12-05" },
    NOW
  );
  assert.equal(badOrder.status, 400);

  const tooLong = resolveDateRange(
    { period: "custom", startDate: "2025-01-01", endDate: "2026-12-13" },
    NOW
  );
  assert.equal(tooLong.status, 400);
});

test("resolveBranchScope enforces manager branch isolation", () => {
  const owner = { role: "owner", branchId: null };
  assert.deepEqual(resolveBranchScope(owner, null), { branchId: null });
  assert.deepEqual(resolveBranchScope(owner, "all"), { branchId: null });
  assert.deepEqual(resolveBranchScope(owner, "sangivalasa"), { branchId: "sangivalasa" });

  const manager = { role: "manager", branchId: "thagarapuvalasa" };
  assert.deepEqual(resolveBranchScope(manager, null), { branchId: "thagarapuvalasa" });
  assert.deepEqual(resolveBranchScope(manager, "all"), { branchId: "thagarapuvalasa" });
  assert.deepEqual(resolveBranchScope(manager, "thagarapuvalasa"), {
    branchId: "thagarapuvalasa",
  });

  const forbidden = resolveBranchScope(manager, "sangivalasa");
  assert.equal(forbidden.status, 403);
});

test("analytics aggregations reconcile subtotals, channels, deleted products, and sold-out count", () => {
  const range = resolveDateRange({ period: "last_7_days" }, NOW);
  const dataset = {
    branches: [
      { id: "thagarapuvalasa", name: "MFC Thagarapuvalasa", shortName: "Thagarapuvalasa" },
      { id: "sangivalasa", name: "MFC Sangivalasa", shortName: "Sangivalasa" },
    ],
    categories: [
      { id: "biryani", label: "Biryanis" },
      { id: "curries", label: "Curries" },
    ],
    menuItems: [
      { id: "chicken-dum-biryani", name: "Chicken Dum Biryani", category: "biryani", available: true },
      { id: "mutton-curry", name: "Mutton Curry", category: "curries", available: false },
    ],
    orders: [
      {
        id: "ORD-1",
        branchId: "thagarapuvalasa",
        branchName: "MFC Thagarapuvalasa",
        fulfillment: "pickup",
        knownSubtotal: 850,
        hasUnlistedRates: false,
        status: "ACCEPTED",
        createdAt: "2026-12-12T10:00:00.000Z",
        lines: [
          {
            productId: "chicken-dum-biryani",
            name: "Chicken Dum Biryani",
            quantity: 2,
            unitRate: 425,
            lineSubtotal: 850,
          },
        ],
      },
      {
        id: "ORD-2",
        branchId: "sangivalasa",
        branchName: "MFC Sangivalasa",
        fulfillment: "delivery",
        knownSubtotal: 300,
        hasUnlistedRates: true,
        status: "SUBMITTED",
        createdAt: "2026-12-13T05:00:00.000Z",
        lines: [
          {
            productId: "deleted-legacy-item",
            name: "Legacy Combo Bowl",
            quantity: 1,
            unitRate: 300,
            lineSubtotal: 300,
          },
        ],
      },
      {
        id: "ORD-3-REJECTED",
        branchId: "thagarapuvalasa",
        branchName: "MFC Thagarapuvalasa",
        fulfillment: "delivery",
        knownSubtotal: 5000,
        hasUnlistedRates: false,
        status: "REJECTED",
        createdAt: "2026-12-12T12:00:00.000Z",
        lines: [],
      },
      {
        id: "ORD-PREV",
        branchId: "thagarapuvalasa",
        branchName: "MFC Thagarapuvalasa",
        fulfillment: "pickup",
        knownSubtotal: 500,
        hasUnlistedRates: false,
        status: "ACCEPTED",
        createdAt: "2026-12-03T10:00:00.000Z",
        lines: [
          {
            productId: "chicken-dum-biryani",
            name: "Chicken Dum Biryani",
            quantity: 1,
            unitRate: 500,
            lineSubtotal: 500,
          },
        ],
      },
    ],
  };

  const overview = computeOverview(dataset, range, null);
  assert.equal(overview.knownSubtotal.amountInr, 1150);
  assert.equal(overview.knownSubtotal.previousAmountInr, 500);
  assert.equal(overview.knownSubtotal.deltaPercent, 130);
  assert.equal(overview.knownSubtotal.unlistedOrderCount, 1);
  assert.equal(overview.orders.total, 2);
  assert.equal(overview.orders.rejectedCount, 1);
  assert.equal(overview.orders.cancelledCount, 1);
  assert.equal(overview.activeOrders, 2);
  assert.equal(overview.soldOutItems, 1);

  const trend = computeSubtotalTrend(dataset, range, null);
  assert.equal(trend.granularity, "day");
  assert.equal(trend.series.length, 7);
  const sumCurrentTrend = trend.series.reduce((s, p) => s + p.currentSubtotalInr, 0);
  assert.equal(sumCurrentTrend, 1150);

  const fulfillment = computeFulfillment(dataset, range, null);
  assert.equal(fulfillment.totalOrders, 2);
  assert.deepEqual(
    fulfillment.channels.map((c) => [c.channel, c.count, c.percentage]),
    [
      ["pickup", 1, 50],
      ["delivery", 1, 50],
    ]
  );

  const topProducts = computeTopProducts(dataset, range, null);
  assert.equal(topProducts.items[0].productId, "chicken-dum-biryani");
  assert.equal(topProducts.items[0].unitsSold, 2);
  assert.equal(topProducts.items[1].productId, "deleted-legacy-item");
  assert.equal(topProducts.items[1].name, "Legacy Combo Bowl");

  const categories = computeCategoryPerformance(dataset, range, null);
  assert.equal(categories.items[0].categoryId, "biryani");
  assert.equal(categories.items[0].knownSalesInr, 850);

  const branches = computeBranchPerformance(dataset, range, null);
  assert.equal(branches.items[0].branchId, "thagarapuvalasa");
  assert.equal(branches.items[0].knownSubtotalInr, 850);
  assert.equal(branches.items[1].branchId, "sangivalasa");
  assert.equal(branches.items[1].knownSubtotalInr, 300);
});
