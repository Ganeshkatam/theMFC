import test from "node:test";
import assert from "node:assert/strict";
import { resolveEffectiveItem, resolveEffectiveLinePrice } from "../lib/pricingEngine.mjs";
import {
  allocateUnifiedCartLines,
  buildUnifiedCustomerMenu,
  computeMaxFulfillableStock,
} from "../lib/unifiedCatalog.mjs";
import { computeOverview } from "../db/analytics.mjs";
import { verifyStaticPrivilegeManifest } from "../scripts/verify-privileges.mjs";

const BIRYANI_ITEM = {
  id: "chicken-dum-biryani",
  name: "Chicken Dum Biryani",
  category: "biryani",
  floor: "first",
  dietary: "non-veg",
  rate: 239,
  unit: "per plate",
  available: true,
  variants: [
    { id: 101, label: "Single", shortLabel: "1x", multiplier: 1, available: true },
    { id: 102, label: "Family Pack", shortLabel: "FP", multiplier: 3, overrideRate: 649, available: true },
  ],
};

const BRANCHES = [
  { id: "thagarapuvalasa", shortName: "Thagarapuvalasa", active: true },
  { id: "sangivalasa", shortName: "Sangivalasa", active: true },
];

test("resolveEffectiveItem treats visible=false and stockQty=0 as unavailable", () => {
  const hidden = resolveEffectiveItem({
    item: BIRYANI_ITEM,
    itemOverride: { visible: false, available: true, stockQty: 10 },
  });
  assert.equal(hidden.visible, false);
  assert.equal(hidden.available, false);

  const zeroStock = resolveEffectiveItem({
    item: BIRYANI_ITEM,
    itemOverride: { visible: true, available: true, stockQty: 0, lowStockThreshold: 5 },
  });
  assert.equal(zeroStock.visible, true);
  assert.equal(zeroStock.available, false);
  assert.equal(zeroStock.stockQty, 0);

  const lowStock = resolveEffectiveItem({
    item: BIRYANI_ITEM,
    itemOverride: { visible: true, available: true, stockQty: 3, lowStockThreshold: 5 },
  });
  assert.equal(lowStock.available, true);
  assert.equal(lowStock.stockQty, 3);
  assert.equal(lowStock.lowStockThreshold, 5);

  const unlimited = resolveEffectiveItem({
    item: BIRYANI_ITEM,
    itemOverride: { visible: true, available: true, stockQty: null },
  });
  assert.equal(unlimited.available, true);
  assert.equal(unlimited.stockQty, null);
});

test("resolveEffectiveItem respects variant stockQty independently", () => {
  const varOverrides = new Map([["102", { variantId: 102, stockQty: 0, available: true }]]);
  const effective = resolveEffectiveItem({
    item: BIRYANI_ITEM,
    itemOverride: { visible: true, available: true, stockQty: null },
    variantOverridesById: varOverrides,
  });
  assert.equal(effective.available, true);
  assert.equal(effective.variants[0].available, true);
  assert.equal(effective.variants[1].available, false);
  assert.equal(effective.variants[1].stockQty, 0);
});

test("resolveEffectiveLinePrice enforces assortment and quantity against branch stock", () => {
  const notSold = resolveEffectiveLinePrice({
    item: BIRYANI_ITEM,
    itemOverride: { visible: false, available: true },
    quantity: 1,
  });
  assert.equal(notSold.ok, false);
  assert.equal(notSold.status, 409);
  assert.equal(notSold.code, "ITEM_NOT_SOLD_AT_BRANCH");

  const tooMany = resolveEffectiveLinePrice({
    item: BIRYANI_ITEM,
    itemOverride: { visible: true, available: true, stockQty: 2 },
    quantity: 3,
  });
  assert.equal(tooMany.ok, false);
  assert.equal(tooMany.status, 409);
  assert.equal(tooMany.code, "INSUFFICIENT_STOCK");
  assert.match(tooMany.error, /Only 2 left/);

  const exactFit = resolveEffectiveLinePrice({
    item: BIRYANI_ITEM,
    itemOverride: { visible: true, available: true, stockQty: 2 },
    quantity: 2,
  });
  assert.equal(exactFit.ok, true);
  assert.equal(exactFit.unitRate, 239);

  const varShort = resolveEffectiveLinePrice({
    item: BIRYANI_ITEM,
    itemOverride: { visible: true, available: true, stockQty: null },
    variantOverridesById: new Map([["102", { variantId: 102, stockQty: 1, available: true }]]),
    packMultiplier: 3,
    quantity: 2,
  });
  assert.equal(varShort.ok, false);
  assert.equal(varShort.status, 409);
  assert.equal(varShort.code, "INSUFFICIENT_STOCK");
});

test("buildUnifiedCustomerMenu hides items only when hidden at all branches and strips internal stock counts", () => {
  const overridesHiddenAll = new Map([
    ["thagarapuvalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: false }]]), variantOverridesById: new Map() }],
    ["sangivalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: false }]]), variantOverridesById: new Map() }],
  ]);
  assert.equal(
    buildUnifiedCustomerMenu({
      menu: [BIRYANI_ITEM],
      participatingBranches: BRANCHES,
      overridesByBranch: overridesHiddenAll,
      resolveEffectiveItem,
    }).length,
    0
  );

  const overridesOneSells = new Map([
    ["thagarapuvalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: false }]]), variantOverridesById: new Map() }],
    ["sangivalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: true, stockQty: 4, overrideRate: 259 }]]), variantOverridesById: new Map() }],
  ]);
  const unified = buildUnifiedCustomerMenu({
    menu: [BIRYANI_ITEM],
    participatingBranches: BRANCHES,
    overridesByBranch: overridesOneSells,
    resolveEffectiveItem,
  });
  assert.equal(unified.length, 1);
  assert.equal(unified[0].available, true);
  assert.equal(unified[0].rate, 259);
  assert.equal("stockQty" in unified[0], false);
  assert.equal("lowStockThreshold" in unified[0], false);
  assert.equal("priceSource" in unified[0], false);

  const overridesZeroStock = new Map([
    ["thagarapuvalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: false }]]), variantOverridesById: new Map() }],
    ["sangivalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: true, stockQty: 0 }]]), variantOverridesById: new Map() }],
  ]);
  const soldOut = buildUnifiedCustomerMenu({
    menu: [BIRYANI_ITEM],
    participatingBranches: BRANCHES,
    overridesByBranch: overridesZeroStock,
    resolveEffectiveItem,
  });
  assert.equal(soldOut.length, 1);
  assert.equal(soldOut[0].available, false);
});

test("allocateUnifiedCartLines skips branches without assortment or sufficient stock", () => {
  const overridesByBranch = new Map([
    [
      "thagarapuvalasa",
      {
        itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: true, available: true, stockQty: 1 }]]),
        variantOverridesById: new Map(),
      },
    ],
    [
      "sangivalasa",
      {
        itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: true, available: true, stockQty: 5 }]]),
        variantOverridesById: new Map(),
      },
    ],
  ]);

  const alloc = allocateUnifiedCartLines({
    rawItems: [{ productId: BIRYANI_ITEM.id, quantity: 3 }],
    storeMenu: [BIRYANI_ITEM],
    rankedBranches: BRANCHES,
    overridesByBranch,
    resolveEffectiveLinePrice,
    formatMenuItemRate: (m) => `₹${m.rate}`,
  });
  assert.equal(alloc.ok, true);
  assert.equal(alloc.unavailableItems.length, 0);
  assert.equal(alloc.lines.length, 1);
  assert.equal(alloc.lines[0].branchId, "sangivalasa");
  assert.equal(alloc.lines[0].quantity, 3);

  const tooBig = allocateUnifiedCartLines({
    rawItems: [{ productId: BIRYANI_ITEM.id, quantity: 10 }],
    storeMenu: [BIRYANI_ITEM],
    rankedBranches: BRANCHES,
    overridesByBranch,
    resolveEffectiveLinePrice,
    formatMenuItemRate: (m) => `₹${m.rate}`,
  });
  assert.equal(tooBig.ok, true);
  assert.deepEqual(tooBig.unavailableItems, [BIRYANI_ITEM.name]);
  assert.equal(tooBig.unavailableReasons.length, 1);
  assert.equal(tooBig.unavailableReasons[0].code, "INSUFFICIENT_STOCK");
  assert.match(tooBig.unavailableReasons[0].message, /Only 5 left/);
});

test("computeMaxFulfillableStock returns highest single-branch stock or null when unlimited", () => {
  const limited = new Map([
    ["thagarapuvalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: true, available: true, stockQty: 2 }]]), variantOverridesById: new Map() }],
    ["sangivalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: true, available: true, stockQty: 7 }]]), variantOverridesById: new Map() }],
  ]);
  assert.equal(
    computeMaxFulfillableStock({ item: BIRYANI_ITEM, participatingBranches: BRANCHES, overridesByBranch: limited }),
    7
  );

  const oneUnlimited = new Map([
    ["thagarapuvalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: true, available: true, stockQty: 2 }]]), variantOverridesById: new Map() }],
    ["sangivalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: true, available: true, stockQty: null }]]), variantOverridesById: new Map() }],
  ]);
  assert.equal(
    computeMaxFulfillableStock({ item: BIRYANI_ITEM, participatingBranches: BRANCHES, overridesByBranch: oneUnlimited }),
    null
  );

  const noneLeft = new Map([
    ["thagarapuvalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: false }]]), variantOverridesById: new Map() }],
    ["sangivalasa", { itemOverridesById: new Map([[BIRYANI_ITEM.id, { visible: true, stockQty: 0 }]]), variantOverridesById: new Map() }],
  ]);
  assert.equal(
    computeMaxFulfillableStock({ item: BIRYANI_ITEM, participatingBranches: BRANCHES, overridesByBranch: noneLeft }),
    0
  );
});

test("analytics computeOverview reflects branch-aware soldOut, lowStock, and notSold counts", () => {
  const now = new Date();
  const range = {
    period: "today",
    timezone: "Asia/Kolkata",
    startDate: "2026-12-28",
    endDate: "2026-12-28",
    startUtc: new Date(now.getTime() - 3600_000),
    endUtc: new Date(now.getTime() + 3600_000),
    prevStartUtc: new Date(now.getTime() - 7200_000),
    prevEndUtc: new Date(now.getTime() - 3600_000),
  };
  const overview = computeOverview(
    {
      orders: [],
      menuItems: [
        { id: "a", name: "A", category: "biryani", available: true },
        { id: "b", name: "B", category: "biryani", available: true },
        { id: "c", name: "C", category: "biryani", available: true },
        { id: "d", name: "D", category: "biryani", available: true },
      ],
      branchOverrides: [
        { branchId: "sangivalasa", menuItemId: "a", visible: false, available: null, stockQty: null, lowStockThreshold: 5 },
        { branchId: "sangivalasa", menuItemId: "b", visible: true, available: true, stockQty: 0, lowStockThreshold: 5 },
        { branchId: "sangivalasa", menuItemId: "c", visible: true, available: true, stockQty: 3, lowStockThreshold: 5 },
      ],
    },
    range,
    "sangivalasa"
  );
  assert.equal(overview.notSoldAtBranchItems, 1);
  assert.equal(overview.soldOutItems, 1);
  assert.equal(overview.lowStockItems, 1);
});

test("privilege manifest includes branch_inventory_movements as audit append-only", async () => {
  const summary = await verifyStaticPrivilegeManifest();
  assert.ok(summary.manifest.auditAppendOnlyTables.includes("branch_inventory_movements"));
});
