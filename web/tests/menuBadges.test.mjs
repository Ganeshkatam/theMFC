import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildCouponHintsByItem,
  formatShortNoteTag,
  isFamilyPackItem,
  isMfcSpecialItem,
  resolveCardPrimaryBadge,
  resolveCardSecondaryBadge,
} from "../src/lib/menuBadges.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.resolve(__dirname, "..", "src");

test("isMfcSpecialItem and isFamilyPackItem match only real MFC naming patterns", () => {
  assert.equal(isMfcSpecialItem("MFC Spl. Chicken Biryani"), true);
  assert.equal(isMfcSpecialItem("Tandoori Khazana (MFC Special)"), true);
  assert.equal(isMfcSpecialItem("Plain Naan"), false);

  assert.equal(isFamilyPackItem("MFC Spl. Family Pack Bucket Chicken Biryani"), true);
  assert.equal(isFamilyPackItem("Tandoori Khazana (MFC Special)"), true);
  assert.equal(isFamilyPackItem("Big Bucket"), true);
  assert.equal(isFamilyPackItem("Mini Bucket"), false);
});

test("formatShortNoteTag shortens prep time and long kitchen notes cleanly", () => {
  assert.equal(formatShortNoteTag("Order preparing time 30 min"), "Prep 30 min");
  assert.equal(
    formatShortNoteTag("8 Pcs. Chicken + 250ml Drinks 2nos."),
    "8 Pcs. Chicken + 250ml Drinks 2nos."
  );
  assert.equal(formatShortNoteTag("4 Pcs. + 2 Drinks"), "4 Pcs. + 2 Drinks");
  assert.equal(formatShortNoteTag("  "), null);
  assert.equal(formatShortNoteTag(null), null);
});

test("buildCouponHintsByItem prefers product-scoped offers, ignores expired & cart-wide offers", () => {
  const now = Date.parse("2026-12-30T08:00:00Z");
  const items = [
    { id: "big-bucket", name: "Big Bucket", category: "fried-chicken" },
    { id: "sizzler-chicken", name: "Sizzler Chicken", category: "starters" },
    { id: "plain-biryani", name: "Plain Biryani", category: "biryani" },
  ];
  const offers = [
    {
      id: "ofr-cart",
      title: "First Order Welcome",
      badgeLabel: "₹100 OFF",
      couponCode: "WELCOME100",
      discountType: "fixed_amount",
      discountValue: 100,
      scope: "cart",
      endsAt: "2027-03-26T00:00:00Z",
    },
    {
      id: "ofr-prod",
      title: "Family Combo Savings",
      badgeLabel: "₹150 OFF",
      couponCode: "FAMILY150",
      discountType: "fixed_amount",
      discountValue: 150,
      scope: "product",
      productIds: ["big-bucket"],
      endsAt: "2027-03-26T00:00:00Z",
    },
    {
      id: "ofr-cat",
      title: "Starters & Kababs Deal",
      badgeLabel: "10% OFF",
      couponCode: "GRILL10",
      discountType: "percentage",
      discountValue: 10,
      scope: "category",
      categoryIds: ["starters", "kababs"],
      endsAt: "2027-03-26T00:00:00Z",
    },
    {
      id: "ofr-expired",
      title: "Biryani Feast Offer",
      badgeLabel: "15% OFF",
      couponCode: "BIRYANI15",
      discountType: "percentage",
      discountValue: 15,
      scope: "category",
      categoryIds: ["biryani"],
      endsAt: "2026-12-27T00:00:00Z",
    },
  ];

  const hints = buildCouponHintsByItem(items, offers, now);
  assert.equal(hints.get("big-bucket")?.couponCode, "FAMILY150");
  assert.equal(hints.get("big-bucket")?.scope, "product");
  assert.equal(hints.get("sizzler-chicken")?.couponCode, "GRILL10");
  assert.equal(hints.get("sizzler-chicken")?.label, "10% OFF · GRILL10");
  assert.equal(hints.get("plain-biryani"), undefined);
});

test("resolveCardPrimaryBadge and resolveCardSecondaryBadge keep priority clean", () => {
  const familyCombo = {
    id: "fam",
    name: "MFC Spl. Family Pack Bucket Chicken Biryani",
    category: "biryani",
    featured: true,
    isChefCombo: true,
  };
  const primary = resolveCardPrimaryBadge(familyCombo, null);
  assert.deepEqual(primary, { kind: "combo", label: "Family Pack" });
  assert.deepEqual(resolveCardSecondaryBadge(familyCombo, primary), {
    kind: "popular",
    label: "Popular",
  });

  const autoOfferPrimary = resolveCardPrimaryBadge(familyCombo, "20% OFF");
  assert.deepEqual(autoOfferPrimary, { kind: "offer", label: "20% OFF" });
  assert.deepEqual(resolveCardSecondaryBadge(familyCombo, autoOfferPrimary), {
    kind: "combo",
    label: "Family Pack",
  });

  const special = {
    id: "spl",
    name: "MFC Spl. Chicken Biryani",
    category: "biryani",
    featured: true,
  };
  assert.deepEqual(resolveCardPrimaryBadge(special, null), {
    kind: "special",
    label: "MFC Special",
  });
});

test("menu page wires offers strip, spotlight sections, and floating bag bar", async () => {
  const menuPage = await fs.readFile(path.join(WEB_SRC, "app/menu/page.tsx"), "utf8");
  assert.match(menuPage, /offers=\{store\.offers \?\? \[\]\}/);
  assert.doesNotMatch(menuPage, /sr-only md:hidden/);

  const explorer = await fs.readFile(path.join(WEB_SRC, "components/MenuExplorer.tsx"), "utf8");
  assert.match(explorer, /<MenuOffersStrip/);
  assert.match(explorer, /<ComboSpotlightSection/);
  assert.match(explorer, /Popular Picks/);
  assert.match(explorer, /<MenuBagBar/);
});
