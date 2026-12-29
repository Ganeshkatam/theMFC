import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  dietParamToDbValue,
  parseMenuApiQuery,
  resolveMenuOrderSql,
  sortMenuItems,
} from "../lib/menuQuery.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(__dirname, "..");

test("parseMenuApiQuery parses canonical defaults and full query contract", () => {
  const def = parseMenuApiQuery(new URLSearchParams());
  assert.equal(def.ok, true);
  assert.deepEqual(def.value, {
    category: "all",
    categories: [],
    ids: [],
    q: "",
    sort: "popular",
    diet: "all",
    availability: "available",
    minPrice: null,
    maxPrice: null,
    offer: false,
    page: 1,
    limit: 20,
    floor: null,
    hasExplicitPagination: false,
  });

  const full = parseMenuApiQuery(
    new URLSearchParams(
      "category=Biryani&q=chicken&sort=price_asc&diet=non_veg&availability=all&minPrice=120&maxPrice=450&offer=true&page=2&limit=15"
    )
  );
  assert.equal(full.ok, true);
  assert.deepEqual(full.value, {
    category: "biryani",
    categories: [],
    ids: [],
    q: "chicken",
    sort: "price_asc",
    diet: "non_veg",
    availability: "all",
    minPrice: 120,
    maxPrice: 450,
    offer: true,
    page: 2,
    limit: 15,
    floor: null,
    hasExplicitPagination: true,
  });
});

test("parseMenuApiQuery supports legacy aliases and rejects invalid inputs", () => {
  const legacy = parseMenuApiQuery(new URLSearchParams("dietary=non-veg&availableOnly=false&sort=price-desc"));
  assert.equal(legacy.ok, true);
  assert.equal(legacy.value.diet, "non_veg");
  assert.equal(legacy.value.availability, "all");
  assert.equal(legacy.value.sort, "price_desc");

  assert.equal(parseMenuApiQuery(new URLSearchParams("category=bad/slug!")).ok, false);
  assert.equal(parseMenuApiQuery(new URLSearchParams("sort=random")).ok, false);
  assert.equal(parseMenuApiQuery(new URLSearchParams("diet=keto")).ok, false);
  assert.equal(parseMenuApiQuery(new URLSearchParams("availability=maybe")).ok, false);
  assert.equal(parseMenuApiQuery(new URLSearchParams("minPrice=500&maxPrice=100")).ok, false);
  assert.equal(parseMenuApiQuery(new URLSearchParams("page=0")).ok, false);
  assert.equal(parseMenuApiQuery(new URLSearchParams("limit=200")).ok, false);
});

test("dietParamToDbValue, resolveMenuOrderSql, and sortMenuItems behave deterministically", () => {
  assert.equal(dietParamToDbValue("all"), null);
  assert.equal(dietParamToDbValue("veg"), "veg");
  assert.equal(dietParamToDbValue("non_veg"), "non-veg");

  for (const s of ["popular", "newest", "price_asc", "price_desc", "name_asc", "name_desc"]) {
    assert.match(resolveMenuOrderSql(s), /m\.id ASC/);
  }

  const items = [
    { id: "b", name: "Zesty Noodles", rate: 180, featured: false, available: true },
    { id: "a", name: "Aloo Fry", rate: 120, featured: true, available: true },
    { id: "c", name: "Mutton Biryani", rate: 320, featured: false, available: true },
  ];
  assert.deepEqual(sortMenuItems(items, "price_asc").map((i) => i.id), ["a", "b", "c"]);
  assert.deepEqual(sortMenuItems(items, "price_desc").map((i) => i.id), ["c", "b", "a"]);
  assert.deepEqual(sortMenuItems(items, "name_asc").map((i) => i.id), ["a", "c", "b"]);
  assert.deepEqual(sortMenuItems(items, "name_desc").map((i) => i.id), ["b", "c", "a"]);
  assert.deepEqual(sortMenuItems(items, "popular").map((i) => i.id), ["a", "c", "b"]);
});

test("server GET /menu validates category before caching and applies unified branch overrides", () => {
  const server = fs.readFileSync(path.join(API_ROOT, "server.mjs"), "utf8");
  const repo = fs.readFileSync(path.join(API_ROOT, "db/repository.mjs"), "utf8");
  assert.match(server, /parseMenuApiQuery\(url\.searchParams\)/);
  assert.match(server, /INVALID_CATEGORY/);
  assert.match(server, /resolveBranchScopedMenu\(store, ""\)/);
  assert.match(server, /buildUnifiedCustomerMenu\(/);
  assert.match(repo, /m\.category_id = ANY\(\$1::text\[\]\)/);
  assert.match(repo, /ILIKE/);
  assert.match(repo, /LIMIT .* OFFSET/);
});

test("parseMenuApiQuery validates categories & ids, enforces deterministic precedence (ids > categories > category), and isolates cache keys", () => {
  // Multi-category deduped & sorted
  const multiCat = parseMenuApiQuery(new URLSearchParams("categories=Starters,kababs,kababs&category=biryani"));
  assert.equal(multiCat.ok, true);
  assert.deepEqual(multiCat.value.categories, ["kababs", "starters"]);
  assert.equal(multiCat.value.category, "all");

  // ids takes precedence over categories & category
  const withIds = parseMenuApiQuery(
    new URLSearchParams("ids=b-pack,a-pack,a-pack&categories=kababs&category=biryani")
  );
  assert.equal(withIds.ok, true);
  assert.deepEqual(withIds.value.ids, ["a-pack", "b-pack"]);
  assert.deepEqual(withIds.value.categories, []);
  assert.equal(withIds.value.category, "all");

  // Invalid slugs & limits rejected with 400
  const badCat = parseMenuApiQuery(new URLSearchParams("categories=kababs,bad$id"));
  assert.equal(badCat.ok, false);
  assert.equal(badCat.code, "INVALID_CATEGORY");

  const badIds = parseMenuApiQuery(new URLSearchParams("ids=a-pack,../secret"));
  assert.equal(badIds.ok, false);
  assert.equal(badIds.code, "INVALID_PRODUCT_IDS");

  const tooManyCats = Array.from({ length: 21 }, (_, i) => `cat-${i}`).join(",");
  assert.equal(parseMenuApiQuery(new URLSearchParams(`categories=${tooManyCats}`)).ok, false);

  const tooManyIds = Array.from({ length: 26 }, (_, i) => `item-${i}`).join(",");
  assert.equal(parseMenuApiQuery(new URLSearchParams(`ids=${tooManyIds}`)).ok, false);

  const tooLongSlug = "a".repeat(81);
  assert.equal(parseMenuApiQuery(new URLSearchParams(`ids=${tooLongSlug}`)).ok, false);

  // Cache key includes categories & ids and preserves V1 category restriction
  const server = fs.readFileSync(path.join(API_ROOT, "server.mjs"), "utf8");
  assert.match(server, /cs:\s*qState\.categories/);
  assert.match(server, /ids:\s*qState\.ids/);
  assert.match(server, /isV1RestaurantCategory\(cid\)\s*&&\s*allowedCatSet\.has\(cid\)/);
});
