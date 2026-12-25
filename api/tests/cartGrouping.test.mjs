import assert from "node:assert/strict";
import test from "node:test";
import {
  computeCombinedGroupsSummary,
  groupCartEntries,
  resolveItemGroupKey,
  wouldCreateNewGroup,
} from "../lib/cartGrouping.mjs";

const EXPRESS_A = { id: "rose-milk", name: "Rose Milk", floor: "ground", rate: 80 };
const EXPRESS_B = { id: "mint-lime", name: "Mint Lime", floor: "ground", rate: 60 };
const BIRYANI = { id: "hyd-biryani", name: "Chicken Dum Biryani", floor: "first", rate: 239 };
const UNLISTED = { id: "seasonal-mocktail", name: "Seasonal Mocktail", floor: "ground", rate: null };
const OTHER = { id: "custom-item", name: "Combo Meal", floor: "other", rate: 500 };

test("same-location addition does not require confirmation", () => {
  const entries = [{ item: EXPRESS_A, quantity: 1 }];
  assert.equal(wouldCreateNewGroup(entries, EXPRESS_B), false);
});

test("different-location addition requires explicit customer confirmation", () => {
  const entries = [{ item: EXPRESS_A, quantity: 1 }];
  assert.equal(wouldCreateNewGroup(entries, BIRYANI), true);
  assert.equal(wouldCreateNewGroup([], BIRYANI), false);
});

test("groups keep independent subtotals, counts, and unlisted-rate flags", () => {
  const entries = [
    { item: EXPRESS_A, quantity: 1 },
    { item: UNLISTED, quantity: 2 },
    { item: BIRYANI, quantity: 2 },
    { item: OTHER, quantity: 1 },
  ];
  const groups = groupCartEntries(entries, "delivery");
  assert.equal(groups.length, 3);

  const express = groups.find((g) => g.groupId === "grp-express-counter");
  const kitchen = groups.find((g) => g.groupId === "grp-kitchen-dining");
  const general = groups.find((g) => g.groupId === "grp-general");

  assert.equal(express.knownSubtotal, 80);
  assert.equal(express.uniqueProductCount, 2);
  assert.equal(express.totalQuantity, 3);
  assert.equal(express.hasUnlistedRates, true);

  assert.equal(kitchen.knownSubtotal, 478);
  assert.equal(kitchen.uniqueProductCount, 1);
  assert.equal(kitchen.totalQuantity, 2);
  assert.equal(kitchen.hasUnlistedRates, false);

  assert.equal(general.knownSubtotal, 500);
  assert.equal(general.uniqueProductCount, 1);
  assert.equal(general.totalQuantity, 1);

  const combined = computeCombinedGroupsSummary(groups);
  assert.equal(combined.groupCount, 3);
  assert.equal(combined.uniqueProductCount, 4);
  assert.equal(combined.totalQuantity, 6);
  assert.equal(combined.knownSubtotal, 1058);
  assert.equal(combined.hasUnlistedRates, true);
});

test("opaque group keys never expose internal branch IDs", () => {
  for (const it of [EXPRESS_A, BIRYANI, OTHER]) {
    const key = resolveItemGroupKey(it);
    assert.ok(key.startsWith("grp-"));
    assert.ok(!key.includes("thagarapuvalasa"));
    assert.ok(!key.includes("sangivalasa"));
    assert.ok(!key.includes("pydibhimavaram"));
  }
});
