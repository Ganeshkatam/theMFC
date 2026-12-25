import assert from "node:assert/strict";
import test from "node:test";
import {
  addCartEntry,
  computeCartCounts,
  getCartLineKey,
  parseCartState,
  removeCartEntry,
  serializeCartState,
  updateCartEntryQty,
} from "../src/lib/cartLineCore.ts";

const PROD_A = {
  id: "biryani-chicken",
  name: "Chicken Biryani",
  category: "biryani",
  floor: "first",
  dietary: "non-veg",
  rate: 250,
  unit: "per plate",
  rateSource: "in-store-confirmed",
  available: true,
};

const PROD_B = {
  id: "curry-paneer",
  name: "Paneer Butter Masala",
  category: "curries",
  floor: "first",
  dietary: "veg",
  rate: 200,
  unit: "per plate",
  rateSource: "in-store-confirmed",
  available: true,
};

test("cart line operations track individual quantities, unique products, and total units separately", () => {
  // Add A once -> 1 line, 1 unit
  let entries = addCartEntry([], PROD_A, 1);
  let counts = computeCartCounts(entries);
  assert.equal(counts.uniqueProductCount, 1);
  assert.equal(counts.totalQuantity, 1);
  assert.equal(counts.knownSubtotal, 250);

  // Add A again -> 1 line, 2 units
  entries = addCartEntry(entries, PROD_A, 1);
  counts = computeCartCounts(entries);
  assert.equal(counts.uniqueProductCount, 1);
  assert.equal(counts.totalQuantity, 2);
  assert.equal(counts.knownSubtotal, 500);

  // Add B once -> 2 lines, 3 total units
  entries = addCartEntry(entries, PROD_B, 1);
  counts = computeCartCounts(entries);
  assert.equal(counts.uniqueProductCount, 2);
  assert.equal(counts.totalQuantity, 3);
  assert.equal(counts.knownSubtotal, 700);

  // Increase A -> only A increases
  entries = updateCartEntryQty(entries, PROD_A.id, 3);
  assert.equal(entries.find((e) => e.item.id === PROD_A.id)?.quantity, 3);
  assert.equal(entries.find((e) => e.item.id === PROD_B.id)?.quantity, 1);

  // Decrease B -> only B decreases (to 0 -> removes B only)
  entries = updateCartEntryQty(entries, PROD_B.id, 0);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].item.id, PROD_A.id);

  // Re-add B, remove A -> B remains
  entries = addCartEntry(entries, PROD_B, 2);
  entries = removeCartEntry(entries, PROD_A.id);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].item.id, PROD_B.id);
  assert.equal(entries[0].quantity, 2);
});

test("same product with different pack multipliers stays independent on add, update, and remove", () => {
  const HALF_A = { ...PROD_A, rate: 150 };
  let entries = addCartEntry([], PROD_A, 1, 1);
  entries = addCartEntry(entries, HALF_A, 2, 0.5);
  assert.equal(entries.length, 2);
  assert.notEqual(getCartLineKey(PROD_A.id, 1), getCartLineKey(PROD_A.id, 0.5));

  const counts = computeCartCounts(entries);
  assert.equal(counts.uniqueProductCount, 1, "Different pack multipliers must NOT inflate uniqueProductCount");
  assert.equal(counts.lineCount, 2);
  assert.equal(counts.totalQuantity, 3);
  assert.equal(counts.knownSubtotal, 1 * 250 + 2 * 150);

  // Updating 0.5x pack must NOT touch 1x pack
  entries = updateCartEntryQty(entries, PROD_A.id, 4, 0.5);
  assert.equal(entries.find((e) => e.packMultiplier === 1)?.quantity, 1);
  assert.equal(entries.find((e) => e.packMultiplier === 0.5)?.quantity, 4);
  assert.equal(computeCartCounts(entries).knownSubtotal, 1 * 250 + 4 * 150);
  assert.equal(computeCartCounts(entries).uniqueProductCount, 1);
  assert.equal(computeCartCounts(entries).totalQuantity, 5);

  // Removing 1x pack must NOT remove 0.5x pack
  entries = removeCartEntry(entries, PROD_A.id, 1);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].packMultiplier, 0.5);
  assert.equal(entries[0].quantity, 4);
  assert.equal(computeCartCounts(entries).knownSubtotal, 4 * 150);
});

test("serialized cart state preserves exact entries and pack multipliers across refresh", () => {
  let entries = addCartEntry([], PROD_A, 2, 1);
  entries = addCartEntry(entries, PROD_A, 1, 2);
  entries = addCartEntry(entries, PROD_B, 3);

  const raw = serializeCartState({
    entries,
    selectedBranchId: "thagarapuvalasa",
    fulfillmentMode: "pickup",
  });
  const restored = parseCartState(raw);
  assert.equal(restored.entries.length, 3);
  assert.equal(restored.fulfillmentMode, "pickup");
  const counts = computeCartCounts(restored.entries);
  assert.equal(counts.uniqueProductCount, 2, "2 distinct product IDs across 3 cart lines");
  assert.equal(counts.lineCount, 3);
  assert.equal(counts.totalQuantity, 6);
});
