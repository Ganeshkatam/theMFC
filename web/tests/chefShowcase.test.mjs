import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  isValidActiveOffer,
  resolveCatalogueImageUrl,
  resolveShowcasePricing,
  selectChefShowcase,
} from "../src/lib/chefShowcaseCore.ts";
import { filterV1RestaurantMenu } from "../src/lib/v1Scope.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.resolve(__dirname, "..", "src");

function makeItem(overrides = {}) {
  return {
    id: overrides.id ?? "dish-1",
    name: overrides.name ?? "Sample Dish",
    category: overrides.category ?? "biryani",
    floor: "first",
    dietary: "non-veg",
    rate: 250,
    unit: "per plate",
    rateSource: "in-store-confirmed",
    available: true,
    featured: false,
    isChefCombo: false,
    imageUrl: "/images/categories/biryani.webp",
    ...overrides,
  };
}

test("selectChefShowcase handles featured present, absent, zero/one/multiple combos, and excludes duplicates", () => {
  // Empty input -> no featured, no combos
  assert.deepEqual(selectChefShowcase([]), { featured: null, combos: [] });

  // Featured present, zero combos
  const onlyFeatured = selectChefShowcase([makeItem({ id: "f1", featured: true })]);
  assert.equal(onlyFeatured.featured?.id, "f1");
  assert.equal(onlyFeatured.combos.length, 0);

  // No featured, one combo
  const onlyOneCombo = selectChefShowcase([
    makeItem({ id: "c1", isChefCombo: true, comboSortOrder: 1 }),
  ]);
  assert.equal(onlyOneCombo.featured, null);
  assert.deepEqual(
    onlyOneCombo.combos.map((c) => c.id),
    ["c1"]
  );

  // Featured + multiple ordered combos + hidden item excluded + deferred category excluded
  const mixed = selectChefShowcase(
    filterV1RestaurantMenu([
      makeItem({ id: "c3", isChefCombo: true, comboSortOrder: 3 }),
      makeItem({ id: "f-non-combo", featured: true, isChefCombo: false }),
      makeItem({ id: "c1", isChefCombo: true, comboSortOrder: 1 }),
      makeItem({ id: "hidden", isChefCombo: true, visible: false, comboSortOrder: 0 }),
      makeItem({ id: "bad-cat", category: "sweets", isChefCombo: true, comboSortOrder: 0 }),
      makeItem({ id: "c2", isChefCombo: true, featured: true, comboSortOrder: 2 }),
    ])
  );
  assert.equal(mixed.featured?.id, "f-non-combo");
  assert.deepEqual(
    mixed.combos.map((c) => c.id),
    ["c1", "c2", "c3"]
  );

  // If the only featured item is also a combo, it is NOT duplicated in combos
  const overlap = selectChefShowcase([
    makeItem({ id: "both", featured: true, isChefCombo: true, comboSortOrder: 1 }),
    makeItem({ id: "other", isChefCombo: true, comboSortOrder: 2 }),
  ]);
  assert.equal(overlap.featured?.id, "both");
  assert.deepEqual(
    overlap.combos.map((c) => c.id),
    ["other"]
  );
});

test("resolveShowcasePricing validates active offers, rejects expired/invalid offers, and handles missing MRP", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");

  // No offer -> selling price only, no fabricated MRP
  const plain = resolveShowcasePricing(makeItem({ rate: 299 }), now);
  assert.deepEqual(plain, {
    sellingPrice: 299,
    mrp: null,
    offerLabel: null,
    hasValidOffer: false,
    isStartingPrice: false,
  });

  // Valid offer -> shows server sellingPrice, originalPrice MRP, and label
  const validOffer = {
    offerId: "off_1",
    title: "Festival Deal",
    discountType: "fixed_amount",
    discountValue: 50,
    originalPrice: 349,
    sellingPrice: 299,
    discountInr: 50,
    offerLabel: "Save ₹50",
    endsAt: "2026-12-26T12:00:00Z",
  };
  assert.equal(isValidActiveOffer(validOffer, now), true);
  assert.deepEqual(resolveShowcasePricing(makeItem({ activeOffer: validOffer }), now), {
    sellingPrice: 299,
    mrp: 349,
    offerLabel: "Save ₹50",
    hasValidOffer: true,
    isStartingPrice: false,
  });

  // Expired offer -> MUST NOT render discount or crossed-out MRP
  const expiredOffer = { ...validOffer, endsAt: "2026-12-25T11:59:59Z" };
  assert.equal(isValidActiveOffer(expiredOffer, now), false);
  const afterExpiry = resolveShowcasePricing(makeItem({ rate: 349, activeOffer: expiredOffer }), now);
  assert.equal(afterExpiry.hasValidOffer, false);
  assert.equal(afterExpiry.mrp, null);
  assert.equal(afterExpiry.offerLabel, null);

  // Invalid offer where sellingPrice >= originalPrice -> rejected
  const bogusOffer = { ...validOffer, originalPrice: 299, sellingPrice: 299, discountInr: 50 };
  assert.equal(isValidActiveOffer(bogusOffer, now), false);

  // Variant starting price range
  const variants = resolveShowcasePricing(
    makeItem({
      rate: 250,
      variants: [
        { label: "Half", shortLabel: "Half", multiplier: 0.5, effectiveRate: 180, available: true },
        { label: "Full", shortLabel: "Full", multiplier: 1, effectiveRate: 320, available: true },
      ],
    }),
    now
  );
  assert.equal(variants.sellingPrice, 180);
  assert.equal(variants.isStartingPrice, true);
  assert.equal(variants.mrp, null);
});

test("resolveCatalogueImageUrl never substitutes hardcoded dish photography when missing", () => {
  assert.equal(resolveCatalogueImageUrl({ imageUrl: "" }), null);
  assert.equal(resolveCatalogueImageUrl({ imageUrl: undefined }), null);
  assert.equal(resolveCatalogueImageUrl({ imageUrl: "javascript:alert(1)" }), null);
  assert.equal(
    resolveCatalogueImageUrl({ imageUrl: "/images/categories/kababs.webp" }),
    "/images/categories/kababs.webp"
  );
  assert.equal(
    resolveCatalogueImageUrl({ imageUrl: "https://cdn.example.com/item.webp" }),
    "https://cdn.example.com/item.webp"
  );
});

test("ChefCombosSection uses existing CartContext & ProductDetailModal with no hardcoded content or localStorage", () => {
  const src = fs.readFileSync(
    path.join(WEB_SRC, "components/home/ChefCombosSection.tsx"),
    "utf8"
  );
  assert.equal(src.includes("useCart"), true);
  assert.equal(src.includes("ProductDetailModal"), true);
  assert.equal(src.includes("localStorage"), false);
  assert.equal(src.includes("getMenuItemImage"), false);
  assert.equal(src.includes("COMBO_IDS"), false);
  assert.equal(/catering|sweets|bakery|Signature Specialties/i.test(src), false);
});
