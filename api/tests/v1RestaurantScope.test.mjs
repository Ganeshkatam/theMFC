import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFERRED_V1_CATEGORY_IDS,
  V1_RESTAURANT_CATEGORY_IDS,
  filterV1RestaurantCategories,
  filterV1RestaurantMenu,
  isV1RestaurantCategory,
} from "../lib/v1RestaurantScope.mjs";

test("V1 restaurant category allowlist matches approved 12 categories and excludes sweets/bakery/cakes/namkeen/pastries/catering", () => {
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
    "mocktails",
    "milkshakes",
    "beverages",
  ]);
  assert.deepEqual([...DEFERRED_V1_CATEGORY_IDS], [
    "sweets",
    "namkeen",
    "bakery",
    "cakes",
    "pastries",
    "catering",
  ]);

  assert.equal(isV1RestaurantCategory("biryani"), true);
  assert.equal(isV1RestaurantCategory("BIRYANI"), true);
  assert.equal(isV1RestaurantCategory("mocktails"), true);
  assert.equal(isV1RestaurantCategory("milkshakes"), true);
  assert.equal(isV1RestaurantCategory("beverages"), true);
  assert.equal(isV1RestaurantCategory("sweets"), false);
  assert.equal(isV1RestaurantCategory("bakery"), false);
  assert.equal(isV1RestaurantCategory("cakes"), false);
  assert.equal(isV1RestaurantCategory("namkeen"), false);
  assert.equal(isV1RestaurantCategory("pastries"), false);
  assert.equal(isV1RestaurantCategory("catering"), false);

  const cats = filterV1RestaurantCategories([
    { id: "sweets" },
    { id: "bakery" },
    { id: "biryani" },
    { id: "mocktails" },
  ]);
  assert.deepEqual(cats.map((c) => c.id), ["biryani", "mocktails"]);

  const items = filterV1RestaurantMenu([
    { id: "a", category: "sweets" },
    { id: "b", category: "cakes" },
    { id: "c", category: "biryani" },
    { id: "d", category: "beverages" },
  ]);
  assert.deepEqual(items.map((i) => i.id), ["c", "d"]);
});
