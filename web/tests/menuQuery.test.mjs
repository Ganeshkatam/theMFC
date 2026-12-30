import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildLegacyCategoryRedirectHref,
  buildMenuHref,
  hasActiveMenuFilters,
  parseMenuQuery,
  serializeMenuQuery,
  updateMenuQuery,
} from "../src/lib/menuQuery.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.resolve(__dirname, "..", "src");

test("parseMenuQuery normalizes values and rejects malformed parameters safely", () => {
  const def = parseMenuQuery({});
  assert.deepEqual(def, {
    category: "all",
    categories: [],
    ids: [],
    q: "",
    sort: "popular",
    diet: "all",
    availability: "available",
    offer: false,
    page: 1,
    limit: 20,
  });

  const parsed = parseMenuQuery({
    category: "Biryani",
    q: "  chicken ",
    sort: "price-desc",
    diet: "non-veg",
    availability: "all",
    minPrice: "100",
    maxPrice: "400",
    offer: "true",
    page: "3",
    limit: "12",
  });
  assert.deepEqual(parsed, {
    category: "biryani",
    categories: [],
    ids: [],
    q: "chicken",
    sort: "price_desc",
    diet: "non_veg",
    availability: "all",
    minPrice: 100,
    maxPrice: 400,
    offer: true,
    page: 3,
    limit: 12,
  });

  // Invalid inputs fall back to defaults without throwing
  const bad = parseMenuQuery({
    category: "../sweets",
    sort: "hacked",
    diet: "vegan_plus",
    page: "-2",
    limit: "500",
    minPrice: "300",
    maxPrice: "100",
  });
  assert.equal(bad.category, "all");
  assert.equal(bad.sort, "popular");
  assert.equal(bad.diet, "all");
  assert.equal(bad.page, 1);
  assert.equal(bad.limit, 20);
  assert.equal(bad.minPrice, 300);
  assert.equal(bad.maxPrice, undefined);
});

test("serializeMenuQuery and buildMenuHref omit defaults for canonical URLs", () => {
  assert.equal(buildMenuHref({}), "/menu");
  assert.equal(buildMenuHref({ category: "all", sort: "popular", page: 1 }), "/menu");
  assert.equal(buildMenuHref({ category: "biryani" }), "/menu?category=biryani");
  assert.equal(
    buildMenuHref({ category: "biryani", q: "chicken", offer: true, page: 2 }),
    "/menu?category=biryani&q=chicken&offer=true&page=2"
  );
  assert.equal(
    serializeMenuQuery({ category: "biryani" }, { includeDefaults: true }).get("availability"),
    "available"
  );
});

test("updateMenuQuery preserves sibling filters and resets pagination on filter/category/search changes", () => {
  const start = parseMenuQuery({
    category: "biryani",
    q: "dum",
    sort: "price_asc",
    diet: "non_veg",
    offer: "true",
    page: "4",
  });

  // Changing category keeps search, sort, diet, offer and resets page to 1
  const nextCat = updateMenuQuery(start, { category: "curries" });
  assert.equal(nextCat.category, "curries");
  assert.equal(nextCat.q, "dum");
  assert.equal(nextCat.sort, "price_asc");
  assert.equal(nextCat.diet, "non_veg");
  assert.equal(nextCat.offer, true);
  assert.equal(nextCat.page, 1);

  // Changing search keeps category and resets page to 1
  const nextSearch = updateMenuQuery(start, { q: "hyderabadi" });
  assert.equal(nextSearch.category, "biryani");
  assert.equal(nextSearch.q, "hyderabadi");
  assert.equal(nextSearch.page, 1);

  // Changing page preserves all filters
  const nextPage = updateMenuQuery(start, { page: 2 });
  assert.equal(nextPage.page, 2);
  assert.equal(nextPage.category, "biryani");

  assert.equal(hasActiveMenuFilters(parseMenuQuery({})), false);
  assert.equal(hasActiveMenuFilters(start), true);
});

test("buildLegacyCategoryRedirectHref preserves query params when redirecting /menu/<slug>", () => {
  assert.equal(buildLegacyCategoryRedirectHref("biryani"), "/menu?category=biryani");
  assert.equal(
    buildLegacyCategoryRedirectHref("starters", { q: "paneer", sort: "price_asc", diet: "veg" }),
    "/menu?category=starters&q=paneer&sort=price_asc&diet=veg"
  );
  // Higher-precedence ids/categories keep explicit precedence cleanly
  assert.equal(
    buildLegacyCategoryRedirectHref("biryani", { ids: "foo-item" }),
    "/menu?ids=foo-item"
  );
  assert.equal(
    buildLegacyCategoryRedirectHref("biryani", { categories: "curries,kababs" }),
    "/menu?categories=curries%2Ckababs"
  );
});

test("Step 1 menu correctness guards stay wired across images, explorer, modal, and page", async () => {
  const imagesSrc = await fs.readFile(path.join(WEB_SRC, "lib/images.ts"), "utf8");
  assert.match(imagesSrc, /biryaniplate/, "getMenuItemImage must fall back biryaniplate.webp placeholders");

  const menuPageSrc = await fs.readFile(path.join(WEB_SRC, "app/menu/page.tsx"), "utf8");
  assert.match(menuPageSrc, /readStoreSafe\(\)/, "MenuPage should use readStoreSafe()");
  assert.doesNotMatch(menuPageSrc, /branchId/, "MenuPage SSR must not scope by branchId");
  assert.match(menuPageSrc, /canonical:\s*"\/menu"/, "MenuPage metadata must define canonical URL");

  const explorerSrc = await fs.readFile(path.join(WEB_SRC, "components/MenuExplorer.tsx"), "utf8");
  assert.match(explorerSrc, /variant\.id \?\? null/, "MenuExplorer must pass variant.id to addItem");
  assert.match(explorerSrc, /aria-controls="menu-results-panel"/, "Category tabs must reference tabpanel");
  assert.match(explorerSrc, /role="tabpanel"/, "Menu results must use role=tabpanel");
  assert.match(explorerSrc, /Previous \$\{category\.label\} dishes/, "Carousels must include previous button");
  assert.match(explorerSrc, /Next \$\{category\.label\} dishes/, "Carousels must include next button");
  assert.match(explorerSrc, /categoryLabelById/, "Search must match category display labels");
  assert.match(explorerSrc, /prefers-reduced-motion: reduce/, "Scroll helpers must respect reduced motion");
  assert.match(explorerSrc, /Sort:\{" "\}/, "Sort filter must render a removable active chip");

  const modalSrc = await fs.readFile(path.join(WEB_SRC, "components/ProductDetailModal.tsx"), "utf8");
  assert.match(modalSrc, /activeOffer/, "ProductDetailModal must display active offers");
  assert.match(modalSrc, /MAX_CART_ITEM_QTY = 50/, "ProductDetailModal must match CartContext max qty 50");
  assert.match(modalSrc, /activeVariantId/, "ProductDetailModal must pass variantId to addItem");
  assert.match(modalSrc, /optAvailable/, "ProductDetailModal must disable unavailable variants");
  assert.match(modalSrc, /previousFocusRef/, "ProductDetailModal must restore focus on close");
});

test("legacy category route permanently redirects and navigation links use canonical /menu?category=", async () => {
  const legacyPage = await fs.readFile(path.join(WEB_SRC, "app/menu/[category]/page.tsx"), "utf8");
  assert.match(legacyPage, /permanentRedirect\(/);
  assert.match(legacyPage, /buildLegacyCategoryRedirectHref/);
  assert.doesNotMatch(legacyPage, /<MenuExplorer/);

  for (const rel of [
    "components/MenuMegaDropdown.tsx",
    "components/MobileNavDrawer.tsx",
    "components/home/RestaurantCategoriesSection.tsx",
    "lib/offersShowcaseCore.ts",
  ]) {
    const src = await fs.readFile(path.join(WEB_SRC, rel), "utf8");
    assert.doesNotMatch(src, /\/menu\/\$\{|"\/menu\/biryani|"\/menu\/curries|"\/menu\/starters|"\/menu\/noodles|"\/menu\/fried-chicken/, `${rel} still links to legacy /menu/<slug>`);
  }

  const explorer = await fs.readFile(path.join(WEB_SRC, "components/MenuExplorer.tsx"), "utf8");
  assert.doesNotMatch(explorer, /<select\b/, "MenuExplorer must use CustomDropdown");
  assert.match(explorer, /useSearchParams/);
  assert.match(explorer, /CustomDropdown/);
  assert.doesNotMatch(explorer, /aria-label="Menu pagination"/, "MenuExplorer must use on-demand rendering instead of pagination");
  assert.match(explorer, /IntersectionObserver/);
  assert.match(explorer, /Load more dishes/);
});

test("parseMenuQuery & buildMenuHref enforce categories/ids caps, sanitization, and ids > categories > category precedence", () => {
  const multiCat = parseMenuQuery({ categories: "starters,kababs,kababs,bad$id", category: "biryani" });
  assert.deepEqual(multiCat.categories, ["kababs", "starters"]);
  assert.equal(multiCat.category, "all");
  assert.equal(hasActiveMenuFilters(multiCat), true);

  const withIds = parseMenuQuery({
    ids: "b-item,a-item,a-item,../evil",
    categories: "kababs,starters",
    category: "biryani",
  });
  assert.deepEqual(withIds.ids, ["a-item", "b-item"]);
  assert.deepEqual(withIds.categories, []);
  assert.equal(withIds.category, "all");
  assert.equal(hasActiveMenuFilters(withIds), true);

  const overCats = Array.from({ length: 24 }, (_, i) => `cat-${i}`).join(",");
  assert.equal(parseMenuQuery({ categories: overCats }).categories.length, 20);

  const overIds = Array.from({ length: 30 }, (_, i) => `item-${i}`).join(",");
  assert.equal(parseMenuQuery({ ids: overIds }).ids.length, 25);

  assert.equal(buildMenuHref({ ids: ["b", "a", "a"], category: "biryani" }), "/menu?ids=a%2Cb");
  assert.equal(buildMenuHref({ categories: ["starters", "kababs"] }), "/menu?categories=kababs%2Cstarters");
  const reset = updateMenuQuery(parseMenuQuery({ ids: "a-item", page: "3" }), { ids: ["b-item"] });
  assert.equal(reset.page, 1);
});
