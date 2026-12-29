import assert from "node:assert/strict";
import test from "node:test";
import {
  computeAdminCatalogSummary,
  computeBranchCatalogueSummary,
  filterAdminCatalogItems,
  filterBranchCatalogueItems,
  parseCatalogWindow,
  sliceCatalogWindow,
} from "../lib/catalogPaging.mjs";

test("parseCatalogWindow returns null when limit is omitted and clamps out-of-range values", () => {
  assert.equal(parseCatalogWindow(new URLSearchParams("")), null);
  assert.deepEqual(parseCatalogWindow(new URLSearchParams("limit=20&offset=40")), {
    limit: 20,
    offset: 40,
  });
  assert.deepEqual(parseCatalogWindow(new URLSearchParams("limit=500&offset=-5")), {
    limit: 100,
    offset: 0,
  });
  assert.deepEqual(parseCatalogWindow(new URLSearchParams("limit=0")), {
    limit: 1,
    offset: 0,
  });
});

test("filterAdminCatalogItems, computeAdminCatalogSummary, and sliceCatalogWindow work accurately", () => {
  const items = [
    {
      id: "a",
      name: "Chicken Dum Biryani",
      category: "biryani",
      dietary: "non-veg",
      floor: "first",
      available: true,
      branches: [
        { branchId: "t1", visible: true, available: true, stockQty: 3, lowStockThreshold: 5 },
      ],
    },
    {
      id: "b",
      name: "Paneer Butter Masala",
      category: "curries",
      dietary: "veg",
      floor: "first",
      available: true,
      branches: [
        { branchId: "t1", visible: true, available: false, stockQty: 0, lowStockThreshold: 5 },
      ],
    },
    {
      id: "c",
      name: "Hidden Dish",
      category: "biryani",
      dietary: "veg",
      floor: "ground",
      available: true,
      branches: [{ branchId: "t1", visible: false, available: false }],
    },
  ];

  const summary = computeAdminCatalogSummary(items, "t1");
  assert.deepEqual(summary, {
    total: 3,
    sold: 2,
    notSold: 1,
    available: 1,
    unavailable: 1,
    lowStock: 1,
  });

  const filtered = filterAdminCatalogItems(
    items,
    new URLSearchParams("branchId=t1&category=biryani&availability=low_stock")
  );
  assert.deepEqual(
    filtered.map((i) => i.id),
    ["a"]
  );

  const visibleDefault = filterAdminCatalogItems(
    items,
    new URLSearchParams("branchId=t1")
  );
  const page1 = sliceCatalogWindow(visibleDefault, { limit: 1, offset: 0 });
  assert.deepEqual(
    page1.items.map((i) => i.id),
    ["a"]
  );
  assert.deepEqual(page1.pagination, {
    total: 2,
    offset: 0,
    limit: 1,
    hasMore: true,
    nextOffset: 1,
  });
  const page2 = sliceCatalogWindow(visibleDefault, { limit: 1, offset: page1.pagination.nextOffset });
  assert.deepEqual(
    page2.items.map((i) => i.id),
    ["b"]
  );
  assert.equal(page2.pagination.hasMore, false);
});

test("branch catalogue summary and filtering preserve override/global/unavailable semantics", () => {
  const items = [
    { id: "1", name: "Veg Biryani", category: "biryani", priceSource: "branch-item-override", globalAvailable: true, visible: true, available: true },
    { id: "2", name: "Mutton Curry", category: "curries", priceSource: "global-base", globalAvailable: true, visible: true, available: false },
    { id: "3", name: "Hidden Item", category: "curries", priceSource: "global-base", globalAvailable: false, visible: true, available: false },
  ];
  assert.deepEqual(computeBranchCatalogueSummary(items), {
    total: 3,
    overrides: 1,
    global: 2,
    unavailable: 1,
    restricted: 1,
  });
  assert.deepEqual(
    filterBranchCatalogueItems(items, new URLSearchParams("status=override")).map((i) => i.id),
    ["1"]
  );
  assert.deepEqual(
    filterBranchCatalogueItems(items, new URLSearchParams("q=mutton")).map((i) => i.id),
    ["2"]
  );
});
