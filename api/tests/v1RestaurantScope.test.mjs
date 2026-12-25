import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFERRED_V1_CATEGORY_IDS,
  V1_RESTAURANT_CATEGORY_IDS,
  filterV1RestaurantCategories,
  filterV1RestaurantMenu,
  isV1RestaurantCategory,
} from "../lib/v1RestaurantScope.mjs";

test("V1 restaurant category allowlist matches approved 9 restaurant categories", () => {
  assert.deepEqual([...V1_RESTAURANT_CATEGORY_IDS], [
    "biryani",
    "curries",
    "roti-naans",
    "kababs",
    "starters",
    "fried-chicken",
    "noodles",
    "fried-rice",
    "burgers",
  ]);
  assert.deepEqual([...DEFERRED_V1_CATEGORY_IDS], [
    "sweets",
    "namkeen",
    "bakery",
    "cakes",
    "pastries",
    "mocktails",
    "milkshakes",
    "beverages",
  ]);

  assert.equal(isV1RestaurantCategory("biryani"), true);
  assert.equal(isV1RestaurantCategory("BIRYANI"), true);
  assert.equal(isV1RestaurantCategory("sweets"), false);
  assert.equal(isV1RestaurantCategory("bakery"), false);
  assert.equal(isV1RestaurantCategory("cakes"), false);
  assert.equal(isV1RestaurantCategory("namkeen"), false);
  assert.equal(isV1RestaurantCategory("pastries"), false);
  assert.equal(isV1RestaurantCategory("mocktails"), false);
  assert.equal(isV1RestaurantCategory("milkshakes"), false);
  assert.equal(isV1RestaurantCategory("beverages"), false);

  const cats = filterV1RestaurantCategories([
    { id: "sweets" },
    { id: "bakery" },
    { id: "biryani" },
    { id: "curries" },
  ]);
  assert.deepEqual(cats.map((c) => c.id), ["biryani", "curries"]);

  const items = filterV1RestaurantMenu([
    { id: "a", category: "sweets" },
    { id: "b", category: "cakes" },
    { id: "c", category: "biryani" },
  ]);
  assert.deepEqual(items.map((i) => i.id), ["c"]);
});
