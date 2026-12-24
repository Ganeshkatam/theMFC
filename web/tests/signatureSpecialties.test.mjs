import assert from "node:assert/strict";
import test from "node:test";
import {
  formatInrPrice,
  resolveSafeDishImage,
  resolveSpecialtyDisplayPrice,
  selectSignatureSpecialties,
} from "../src/lib/signatureSpecialties.ts";
import { isV1RestaurantCategory } from "../src/lib/v1Scope.ts";

const ITEMS = [
  {
    id: "dish-1",
    name: "Dish One",
    category: "biryani",
    floor: "first",
    dietary: "non-veg",
    rate: 299,
    unit: "per plate",
    rateSource: "in-store-confirmed",
    available: true,
    featured: true,
    description: "First dish",
    imageUrl: "https://example.com/1.webp",
  },
  {
    id: "dish-2",
    name: "Dish Two",
    category: "curries",
    floor: "first",
    dietary: "veg",
    rate: 249,
    unit: "per plate",
    rateSource: "in-store-confirmed",
    available: true,
    featured: false,
    imageUrl: "https://example.com/2.webp",
  },
  {
    id: "dish-3",
    name: "Dish Three (Sold Out)",
    category: "kababs",
    floor: "first",
    dietary: "non-veg",
    rate: 320,
    unit: "per plate",
    rateSource: "in-store-confirmed",
    available: false,
    featured: true,
  },
  {
    id: "dish-4",
    name: "Dish Four (No Image)",
    category: "noodles",
    floor: "first",
    dietary: "veg",
    rate: null,
    unit: "in-store",
    rateSource: "unlisted",
    available: true,
    featured: true,
    variants: [
      { label: "Half", shortLabel: "Half", multiplier: 0.5, overrideRate: 140, available: true },
      { label: "Full", shortLabel: "Full", multiplier: 1, overrideRate: 220, available: true },
    ],
  },
  {
    id: "deferred-sweet",
    name: "Deferred Item",
    category: "sweets",
    floor: "ground",
    dietary: "veg",
    rate: 500,
    unit: "per kg",
    rateSource: "in-store-confirmed",
    available: true,
    featured: true,
  },
];

test("hides entire section when admin sets visible=false", () => {
  const res = selectSignatureSpecialties({
    items: ITEMS,
    config: { visible: false, featuredItemId: "dish-1", specialtyItemIds: ["dish-2"], promotionalPricing: {} },
  });
  assert.equal(res.hidden, true);
  assert.equal(res.featuredDish, null);
  assert.deepEqual(res.specialtyDishes, []);
});

test("uses admin featured dish, preserves exact order, deduplicates, hides sold-out & deferred items", () => {
  const res = selectSignatureSpecialties({
    items: ITEMS,
    isAllowedCategory: isV1RestaurantCategory,
    config: {
      visible: true,
      featuredItemId: "dish-2",
      specialtyItemIds: ["dish-4", "dish-3", "dish-2", "dish-1", "dish-4", "deferred-sweet"],
      promotionalPricing: {},
    },
  });
  assert.equal(res.hidden, false);
  assert.equal(res.featuredDish?.id, "dish-2");
  assert.deepEqual(res.specialtyDishes.map((d) => d.id), ["dish-4", "dish-1"]);
});

test("handles empty specialty list gracefully without inventing hardcoded dishes", () => {
  const res = selectSignatureSpecialties({
    items: [],
    config: { visible: true, featuredItemId: null, specialtyItemIds: [], promotionalPricing: {} },
  });
  assert.equal(res.hidden, false);
  assert.equal(res.featuredDish, null);
  assert.deepEqual(res.specialtyDishes, []);
});

test("resolves selling price, optional MRP, promo discount, variant starting price, and safe missing images", () => {
  assert.equal(formatInrPrice(1299), "₹1,299");
  assert.equal(resolveSafeDishImage(ITEMS[3]), null);
  assert.equal(resolveSafeDishImage(ITEMS[0]), "https://example.com/1.webp");

  // Regular item without promo/MRP -> no invented discount
  const regular = resolveSpecialtyDisplayPrice(ITEMS[0]);
  assert.equal(regular.sellingPrice, 299);
  assert.equal(regular.originalPrice, null);
  assert.equal(regular.offerLabel, null);
  assert.equal(regular.formattedSellingPrice, "₹299");

  // Active promo -> shows promo selling price, original MRP, and offer label
  const promo = resolveSpecialtyDisplayPrice(ITEMS[0], {
    promoRate: 249,
    originalRate: 299,
    label: null,
    active: true,
  });
  assert.equal(promo.sellingPrice, 249);
  assert.equal(promo.originalPrice, 299);
  assert.equal(promo.discountAmount, 50);
  assert.equal(promo.offerLabel, "Save ₹50");

  // Multi-price variants -> starting price without fake discount
  const variant = resolveSpecialtyDisplayPrice(ITEMS[3]);
  assert.equal(variant.sellingPrice, 140);
  assert.equal(variant.isStartingPrice, true);
  assert.equal(variant.originalPrice, null);
  assert.equal(variant.offerLabel, null);
});
