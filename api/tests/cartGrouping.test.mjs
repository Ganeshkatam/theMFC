import assert from "node:assert/strict";
import test from "node:test";
import {
  computeCombinedGroupsSummary,
  groupCartEntries,
  resolveItemGroupKey,
  wouldCreateNewGroup,
} from "../lib/cartGrouping.mjs";

const SWEET = { id: "pootharekulu", name: "Pootharekulu", floor: "ground", rate: 425 };
const CAKE = { id: "choc-pastry", name: "Chocolate Pastry", floor: "ground", rate: 60 };
const BIRYANI = { id: "hyd-biryani", name: "Chicken Dum Biryani", floor: "first", rate: 239 };
const UNLISTED = { id: "madugula-halwa", name: "Madugula Halwa", floor: "ground", rate: null };
const OTHER = { id: "custom-item", name: "Custom Box", floor: "other", rate: 500 };

test("same-location addition does not require confirmation", () => {
  const entries = [{ item: SWEET, quantity: 1 }];
  assert.equal(wouldCreateNewGroup(entries, CAKE), false);
});

test("different-location addition requires explicit customer confirmation", () => {
  const entries = [{ item: SWEET, quantity: 1 }];
  assert.equal(wouldCreateNewGroup(entries, BIRYANI), true);
  assert.equal(wouldCreateNewGroup([], BIRYANI), false);
});

test("groups keep independent subtotals, counts, and unlisted-rate flags", () => {
  const entries = [
    { item: SWEET, quantity: 1 },
    { item: UNLISTED, quantity: 2 },
    { item: BIRYANI, quantity: 2 },
    { item: OTHER, quantity: 1 },
  ];
  const groups = groupCartEntries(entries, "delivery");
  assert.equal(groups.length, 3);

  const bakery = groups.find((g) => g.groupId === "grp-bakery-sweets");
  const kitchen = groups.find((g) => g.groupId === "grp-kitchen-dining");
  const general = groups.find((g) => g.groupId === "grp-general");

  assert.equal(bakery.knownSubtotal, 425);
  assert.equal(bakery.totalCount, 3);
  assert.equal(bakery.hasUnlistedRates, true);

  assert.equal(kitchen.knownSubtotal, 478);
  assert.equal(kitchen.totalCount, 2);
  assert.equal(kitchen.hasUnlistedRates, false);

  assert.equal(general.knownSubtotal, 500);

  const combined = computeCombinedGroupsSummary(groups);
  assert.equal(combined.groupCount, 3);
  assert.equal(combined.totalItems, 6);
  assert.equal(combined.knownSubtotal, 1403);
  assert.equal(combined.hasUnlistedRates, true);
});

test("opaque group keys never expose internal branch IDs", () => {
  for (const it of [SWEET, BIRYANI, OTHER]) {
    const key = resolveItemGroupKey(it);
    assert.ok(key.startsWith("grp-"));
    assert.ok(!key.includes("thagarapuvalasa"));
    assert.ok(!key.includes("sangivalasa"));
    assert.ok(!key.includes("pydibhimavaram"));
  }
});
