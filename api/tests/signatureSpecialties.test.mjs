import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeSignatureSpecialties,
  validateSignatureSpecialtiesInput,
} from "../lib/signatureSpecialties.mjs";

const MENU = [
  { id: "biryani-1", name: "Chicken Dum Biryani", category: "biryani", rate: 299 },
  { id: "curry-1", name: "Paneer Butter Masala", category: "curries", rate: 249 },
  { id: "sweet-1", name: "Kaju Katli", category: "sweets", rate: 900 },
];

test("normalizeSignatureSpecialties defaults safely and deduplicates IDs", () => {
  const empty = normalizeSignatureSpecialties(null);
  assert.deepEqual(empty, {
    visible: true,
    featuredItemId: null,
    specialtyItemIds: [],
    promotionalPricing: {},
  });

  const normalized = normalizeSignatureSpecialties({
    visible: false,
    featuredItemId: " biryani-1 ",
    specialtyItemIds: ["curry-1", "curry-1", "biryani-1", ""],
    promotionalPricing: {
      "biryani-1": { promoRate: 249, originalRate: 299, label: "Save ₹50", active: true },
      "bad-promo": { promoRate: -5 },
    },
  });
  assert.equal(normalized.visible, false);
  assert.equal(normalized.featuredItemId, "biryani-1");
  assert.deepEqual(normalized.specialtyItemIds, ["curry-1", "biryani-1"]);
  assert.deepEqual(normalized.promotionalPricing, {
    "biryani-1": { promoRate: 249, originalRate: 299, label: "Save ₹50", active: true },
  });
});

test("validateSignatureSpecialtiesInput blocks non-existent, deferred, and invalid promo prices", () => {
  assert.equal(
    validateSignatureSpecialtiesInput({ featuredItemId: "missing" }, MENU).ok,
    false
  );
  assert.equal(
    validateSignatureSpecialtiesInput({ featuredItemId: "sweet-1" }, MENU).ok,
    false
  );
  assert.equal(
    validateSignatureSpecialtiesInput({ specialtyItemIds: ["sweet-1"] }, MENU).ok,
    false
  );
  assert.equal(
    validateSignatureSpecialtiesInput(
      { promotionalPricing: { "biryani-1": { promoRate: 300, originalRate: 200 } } },
      MENU
    ).ok,
    false
  );
  assert.equal(
    validateSignatureSpecialtiesInput(
      { promotionalPricing: { "biryani-1": { promoRate: -10 } } },
      MENU
    ).ok,
    false
  );

  const ok = validateSignatureSpecialtiesInput(
    {
      visible: true,
      featuredItemId: "biryani-1",
      specialtyItemIds: ["curry-1", "biryani-1", "curry-1"],
      promotionalPricing: {
        "biryani-1": { promoRate: 249, originalRate: 299, label: "Chef Offer", active: true },
      },
    },
    MENU
  );
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value.specialtyItemIds, ["curry-1", "biryani-1"]);
});
