import assert from "node:assert/strict";
import test from "node:test";
import {
  buildEmptyCartResponse,
  hydrateCanonicalCart,
  MAX_CART_LINE_QTY,
  MAX_PACK_MULTIPLIER,
  resolveCartLineUnitRate,
  validateAddCartItemInput,
  validateExpectedVersion,
  validateUpdateCartItemInput,
} from "../lib/cartPolicy.mjs";

test("cart input validators enforce quantity, multiplier, productId, and expectedVersion bounds", () => {
  assert.equal(validateAddCartItemInput({}).ok, false);
  assert.equal(validateAddCartItemInput({ productId: "b1", quantity: 0 }).ok, false);
  assert.equal(
    validateAddCartItemInput({ productId: "b1", quantity: MAX_CART_LINE_QTY + 1 }).ok,
    false
  );
  assert.equal(
    validateAddCartItemInput({ productId: "b1", quantity: 1, packMultiplier: 0 }).ok,
    false
  );
  assert.equal(
    validateAddCartItemInput({
      productId: "b1",
      quantity: 1,
      packMultiplier: MAX_PACK_MULTIPLIER + 1,
    }).ok,
    false
  );
  assert.equal(validateExpectedVersion(-1).ok, false);
  assert.equal(validateExpectedVersion("abc").ok, false);
  assert.deepEqual(validateExpectedVersion("3"), { ok: true, expectedVersion: 3 });

  const okAdd = validateAddCartItemInput({
    productId: "chicken-dum-biryani",
    quantity: 2,
    variantId: 7,
    packMultiplier: 1.5,
    expectedVersion: 4,
    // Client-supplied pricing must be ignored
    rate: 1,
    unitRate: 1,
  });
  assert.deepEqual(okAdd, {
    ok: true,
    productId: "chicken-dum-biryani",
    quantity: 2,
    variantId: 7,
    packMultiplier: 1.5,
    expectedVersion: 4,
  });

  assert.equal(validateUpdateCartItemInput({ quantity: -1 }).ok, false);
  assert.deepEqual(validateUpdateCartItemInput({ quantity: 0, expectedVersion: 2 }), {
    ok: true,
    quantity: 0,
    expectedVersion: 2,
  });
});

test("hydrateCanonicalCart computes authoritative totals, distinct product counts, and strips branch internals", () => {
  assert.deepEqual(buildEmptyCartResponse().items, []);

  const unifiedMenuById = new Map([
    [
      "biryani-1",
      {
        id: "biryani-1",
        name: "Dum Biryani",
        category: "biryani",
        floor: "first",
        dietary: "non-veg",
        rate: 250,
        unit: "per plate",
        available: true,
        imageUrl: "/images/categories/biryani.webp",
        variants: [{ id: 10, label: "Half", multiplier: 0.5, overrideRate: 140, available: true }],
      },
    ],
    [
      "curry-1",
      {
        id: "curry-1",
        name: "Special Curry",
        category: "curries",
        floor: "first",
        dietary: "veg",
        rate: null,
        unit: "per plate",
        available: true,
        imageUrl: "/images/categories/curries.webp",
      },
    ],
  ]);

  const hydrated = hydrateCanonicalCart({
    cart: {
      id: "crt_1",
      version: 5,
      status: "active",
      updated_at: "2026-12-25T12:00:00.000Z",
    },
    rows: [
      { id: "cri_1", menu_item_id: "biryani-1", variant_id: null, pack_multiplier: 1, quantity: 2, updated_at: "2026-12-25T12:00:00.000Z" },
      { id: "cri_2", menu_item_id: "biryani-1", variant_id: 10, pack_multiplier: 0.5, quantity: 3, updated_at: "2026-12-25T12:00:00.000Z" },
      { id: "cri_3", menu_item_id: "curry-1", variant_id: null, pack_multiplier: 1, quantity: 1, updated_at: "2026-12-25T12:00:00.000Z" },
    ],
    unifiedMenuById,
  });

  // 2 unique products (biryani-1 counted once even with 2 pack variants), 6 total units
  assert.equal(hydrated.uniqueProductCount, 2);
  assert.equal(hydrated.totalQuantity, 6);
  // 2*250 + 3*140 = 500 + 420 = 920
  assert.equal(hydrated.knownSubtotal, 920);
  assert.equal(hydrated.hasUnlistedRates, true);
  assert.equal(hydrated.version, 5);
  assert.equal(hydrated.items[0].branchId, undefined);
  assert.equal(hydrated.items[0].priceSource, undefined);
  assert.equal(resolveCartLineUnitRate(unifiedMenuById.get("biryani-1"), null, 2), 500);
});
