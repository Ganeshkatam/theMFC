import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  DEFERRED_V1_CATEGORY_IDS,
  V1_RESTAURANT_CATEGORY_IDS,
  filterV1RestaurantCategories,
  filterV1RestaurantMenu,
  filterV1StoreData,
  isV1RestaurantCategory,
} from "../src/lib/v1Scope.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");

const ALL_17_CATEGORIES = [
  ...DEFERRED_V1_CATEGORY_IDS,
  ...V1_RESTAURANT_CATEGORY_IDS,
].map((id) => ({ id, label: id, floor: "first", subtitle: id }));

const SAMPLE_MENU = [
  { id: "sw-1", name: "Kaju Katli", category: "sweets", floor: "ground", dietary: "veg", rate: 900, unit: "per kg", rateSource: "in-store-confirmed", available: true, featured: true },
  { id: "nk-1", name: "Butter Murukku", category: "namkeen", floor: "ground", dietary: "veg", rate: 400, unit: "per kg", rateSource: "in-store-confirmed", available: true, featured: true },
  { id: "bk-1", name: "Plum Cake", category: "bakery", floor: "ground", dietary: "veg", rate: 300, unit: "per box", rateSource: "in-store-confirmed", available: true, featured: true },
  { id: "ck-1", name: "Chocolate Cake", category: "cakes", floor: "ground", dietary: "veg", rate: 600, unit: "per kg", rateSource: "in-store-confirmed", available: true, featured: true },
  { id: "ps-1", name: "Pineapple Pastry", category: "pastries", floor: "ground", dietary: "veg", rate: 60, unit: "per piece", rateSource: "in-store-confirmed", available: true, featured: true },
  { id: "br-1", name: "Chicken Dum Biryani", category: "biryani", floor: "first", dietary: "non-veg", rate: 280, unit: "per plate", rateSource: "in-store-confirmed", available: true, featured: true },
  { id: "cr-1", name: "Paneer Butter Masala", category: "curries", floor: "first", dietary: "veg", rate: 240, unit: "per plate", rateSource: "in-store-confirmed", available: true, featured: false },
];

test("V1 restaurant allowlist accepts the 12 approved categories and excludes sweets/bakery/cakes/namkeen/pastries/catering", () => {
  assert.equal(V1_RESTAURANT_CATEGORY_IDS.length, 12);
  assert.equal(DEFERRED_V1_CATEGORY_IDS.length, 6);
  for (const id of V1_RESTAURANT_CATEGORY_IDS) {
    assert.equal(isV1RestaurantCategory(id), true, `Expected ${id} to be allowed`);
  }
  for (const id of DEFERRED_V1_CATEGORY_IDS) {
    assert.equal(isV1RestaurantCategory(id), false, `Expected ${id} to be deferred`);
    assert.equal(isV1RestaurantCategory(id.toUpperCase()), false);
  }
  assert.equal(isV1RestaurantCategory("catering"), false);
  assert.equal(isV1RestaurantCategory("unknown"), false);
});

test("filterV1StoreData strips all deferred categories and featured deferred products from 17-category API payload", () => {
  const filtered = filterV1StoreData({
    categories: ALL_17_CATEGORIES,
    menu: SAMPLE_MENU,
    branches: [],
    brand: {},
    floorShowcase: {},
    updatedAt: "2026-12-24T00:00:00Z",
  });

  assert.deepEqual(
    filtered.categories.map((c) => c.id),
    [...V1_RESTAURANT_CATEGORY_IDS]
  );
  assert.deepEqual(
    filtered.menu.map((m) => m.id),
    ["br-1", "cr-1"]
  );

  // Search simulation over filtered catalogue cannot surface deferred items
  const searchCake = filtered.menu.filter((m) =>
    m.name.toLowerCase().includes("cake") || m.category.toLowerCase().includes("cake")
  );
  assert.equal(searchCake.length, 0);

  // Featured simulation over filtered catalogue cannot surface deferred items
  const featured = filtered.menu.filter((m) => m.featured);
  assert.deepEqual(
    featured.map((m) => m.id),
    ["br-1"]
  );
});

test("deferred storefront routes are removed and homepage/nav/cart omit deferred sections", async () => {
  for (const route of ["sweets", "bakery", "namkeen", "catering"]) {
    await assert.rejects(
      fs.access(path.join(WEB_ROOT, "src/app", route)),
      `/${route} directory must be deleted`
    );
  }

  for (const dead of [
    "src/components/home/TwoFloorSection.tsx",
    "src/components/home/CateringCakesBand.tsx",
    "src/components/home/CustomCakesSection.tsx",
  ]) {
    await assert.rejects(
      fs.access(path.join(WEB_ROOT, dead)),
      `${dead} must be deleted`
    );
  }

  const homeSrc = await fs.readFile(path.join(WEB_ROOT, "src/app/page.tsx"), "utf-8");
  assert.equal(homeSrc.includes("TwoFloorSection"), false);
  assert.equal(homeSrc.includes("CateringCakesBand"), false);
  assert.equal(homeSrc.includes("CustomCakesSection"), false);
  assert.equal(homeSrc.includes("RestaurantCategoriesSection"), true);
  assert.equal(homeSrc.includes("SignatureSpecialtiesSection"), false);
  assert.equal(homeSrc.includes("ChefCombosSection"), true);
  assert.equal(homeSrc.includes("FoodGallerySection"), true);
  assert.equal(homeSrc.includes("FinalCtaSection"), false);

  const megaSrc = await fs.readFile(path.join(WEB_ROOT, "src/components/MenuMegaDropdown.tsx"), "utf-8");
  for (const forbidden of ['title: "Sweets"', 'title: "Namkeen"', 'title: "Bakery"', 'title: "Cakes & Pastries"', "/menu/sweets", "/menu/bakery", "/menu/cakes", "/menu/namkeen", "/menu/biryani", "/menu/curries"]) {
    assert.equal(megaSrc.includes(forbidden), false, `MenuMegaDropdown still contains ${forbidden}`);
  }

  const queriesSrc = await fs.readFile(path.join(WEB_ROOT, "src/features/catalog/queries.ts"), "utf-8");
  assert.ok(queriesSrc.includes("isV1RestaurantCategory"));
  assert.ok(queriesSrc.includes("filterV1RestaurantMenu"));
  assert.ok(queriesSrc.includes("filterV1RestaurantCategories"));

  const headerSrc = await fs.readFile(path.join(WEB_ROOT, "src/components/SiteHeader.tsx"), "utf-8");
  assert.equal(headerSrc.includes("/catering"), false);
  assert.equal(headerSrc.includes("Sweets &amp; Bakery"), false);

  const footerSrc = await fs.readFile(path.join(WEB_ROOT, "src/components/SiteFooter.tsx"), "utf-8");
  assert.equal(footerSrc.includes("/catering"), false);
  assert.equal(footerSrc.includes("/bakery"), false);
  assert.equal(footerSrc.includes("Custom Cakes"), false);
  assert.equal(/\bdrinks?\b|\bbeverages?\b|\bsweets?\b/i.test(footerSrc), false);

  const cartDrawerSrc = await fs.readFile(path.join(WEB_ROOT, "src/components/CartDrawer.tsx"), "utf-8");
  assert.equal(cartDrawerSrc.includes("Custom Cake Request"), false);
  assert.equal(/\bdrinks?\b|\bbeverages?\b|\bsweets?\b/i.test(cartDrawerSrc), false);

  const cartPageSrc = await fs.readFile(path.join(WEB_ROOT, "src/features/cart/CartPageClient.tsx"), "utf-8");
  assert.equal(cartPageSrc.includes("Custom Cake Request"), false);
  assert.equal(/\bdrinks?\b|\bbeverages?\b|\bsweets?\b/i.test(cartPageSrc), false);

  assert.equal(filterV1RestaurantCategories(ALL_17_CATEGORIES).length, 12);
  assert.equal(filterV1RestaurantMenu(SAMPLE_MENU).length, 2);
});
