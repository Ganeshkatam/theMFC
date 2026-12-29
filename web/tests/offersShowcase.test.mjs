import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  filterActiveEligibleOffers,
  filterOffersByDiscovery,
  formatOfferDiscountBadge,
  formatOfferValidity,
  getAvailableOfferFilters,
  resolveOfferConditions,
  resolveOfferHref,
  resolveOfferImage,
  resolveOfferTag,
  selectOfferShowcasePage,
  sortOffersForDiscovery,
} from "../src/lib/offersShowcaseCore.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.join(__dirname, "..");

const NOW = Date.parse("2026-12-25T12:00:00.000Z");

function makeOffer(id, overrides = {}) {
  return {
    id,
    title: `Offer ${id}`,
    badgeLabel: "SAVE",
    discountType: "percentage",
    discountValue: 10,
    scope: "cart",
    showBanner: true,
    ...overrides,
  };
}

test("filterActiveEligibleOffers drops expired, future, zero-value, duplicate, and non-banner offers", () => {
  const result = filterActiveEligibleOffers(
    [
      makeOffer("ok_1"),
      makeOffer("ok_1"), // duplicate
      makeOffer("expired", { endsAt: "2026-12-24T00:00:00.000Z" }),
      makeOffer("future", { startsAt: "2026-12-26T00:00:00.000Z" }),
      makeOffer("zero", { discountValue: 0 }),
      makeOffer("hidden", { showBanner: false }),
      makeOffer("ok_2", { endsAt: "2026-12-30T00:00:00.000Z" }),
    ],
    { bannerOnly: true, nowMs: NOW }
  );
  assert.deepEqual(
    result.map((o) => o.id),
    ["ok_1", "ok_2"]
  );
});

test("resolveOfferHref, formatOfferDiscountBadge, and resolveOfferConditions derive strictly from API fields", () => {
  assert.equal(
    resolveOfferHref(makeOffer("c1", { scope: "category", categoryIds: ["biryani"] })),
    "/menu?category=biryani"
  );
  assert.equal(
    resolveOfferHref(makeOffer("c_multi", { scope: "category", categoryIds: ["starters", "kababs", "kababs"] })),
    "/menu?categories=kababs,starters"
  );
  assert.equal(
    resolveOfferHref(makeOffer("p1", { scope: "product", productIds: ["b-pack", "a-pack", "a-pack", "bad/id"] })),
    "/menu?ids=a-pack,b-pack"
  );
  assert.equal(resolveOfferHref(makeOffer("p_empty", { scope: "product", productIds: [] })), "/menu");
  assert.equal(resolveOfferHref(makeOffer("c2", { scope: "cart" })), "/menu");

  assert.equal(
    formatOfferDiscountBadge(makeOffer("p", { badgeLabel: "", discountType: "percentage", discountValue: 15 })),
    "15% OFF"
  );
  assert.equal(
    formatOfferDiscountBadge(makeOffer("f", { badgeLabel: "", discountType: "fixed_amount", discountValue: 50 })),
    "₹50 OFF"
  );

  const cond = resolveOfferConditions(
    makeOffer("m", {
      minOrderInr: 499,
      maxDiscountInr: 120,
      customerEligibility: "new_customer",
      endsAt: "2026-12-31T00:00:00.000Z",
    })
  );
  assert.ok(cond.includes("Min. Order ₹499"));
  assert.ok(cond.includes("Max. ₹120 off"));
  assert.ok(cond.includes("New customers"));
  assert.ok(cond.some((c) => c.startsWith("Ends ")));
});

test("resolveOfferImage returns only linked DB imageUrl and null when missing", () => {
  const menu = [{ id: "dish-1", category: "biryani", imageUrl: "https://example.supabase.co/storage/v1/object/public/menu-images/a.webp" }];
  const cats = [{ id: "curries", imageUrl: "/images/categories/curries.webp" }];

  assert.equal(
    resolveOfferImage(makeOffer("p", { productIds: ["dish-1"] }), menu, cats)?.src,
    "https://example.supabase.co/storage/v1/object/public/menu-images/a.webp"
  );
  assert.equal(
    resolveOfferImage(makeOffer("c", { categoryIds: ["curries"] }), menu, cats)?.src,
    "/images/categories/curries.webp"
  );
  assert.equal(resolveOfferImage(makeOffer("cart", { scope: "cart" }), menu, cats), null);
  assert.equal(
    resolveOfferImage(
      makeOffer("unsafe", { productIds: ["bad"] }),
      [{ id: "bad", imageUrl: "javascript:alert(1)" }],
      cats
    ),
    null
  );
  assert.equal(
    resolveOfferImage(
      makeOffer("proto", { productIds: ["proto"] }),
      [{ id: "proto", imageUrl: "//evil.example/img.webp" }],
      cats
    ),
    null
  );
});

test("selectOfferShowcasePage paginates supporting offers around the featured offer", () => {
  assert.deepEqual(selectOfferShowcasePage([]), {
    featured: null,
    supporting: [],
    pageIndex: 0,
    totalPages: 0,
  });

  const five = ["o1", "o2", "o3", "o4", "o5"].map((id) => makeOffer(id));
  const p0 = selectOfferShowcasePage(five, 0, 2);
  assert.equal(p0.featured?.id, "o1");
  assert.deepEqual(p0.supporting.map((o) => o.id), ["o2", "o3"]);
  assert.equal(p0.totalPages, 2);

  const p1 = selectOfferShowcasePage(five, 1, 2);
  assert.equal(p1.featured?.id, "o1");
  assert.deepEqual(p1.supporting.map((o) => o.id), ["o4", "o5"]);
});

test("ActiveOffersBanner has zero sample mockup numbers, fake food photos, or wrong ordering", async () => {
  const bannerSrc = await fs.readFile(
    path.join(WEB_ROOT, "src", "components", "home", "ActiveOffersBanner.tsx"),
    "utf-8"
  );
  const pageSrc = await fs.readFile(
    path.join(WEB_ROOT, "src", "app", "page.tsx"),
    "utf-8"
  );

  // Zero hardcoded mockup sample values
  assert.equal(/Flat 20% OFF|399|599|15% OFF|₹100 OFF|Weekend Treat|Combo Special/.test(bannerSrc), false);
  assert.equal(/\/images\/hero-spread|\/images\/biryani\.webp/.test(bannerSrc), false);
  assert.ok(bannerSrc.includes('href="/offers"'));

  // Placed strictly between MenuLedgerSection and ChefCombosSection
  const idxPopular = pageSrc.indexOf("<MenuLedgerSection");
  const idxOffers = pageSrc.indexOf("<ActiveOffersBanner");
  const idxCombos = pageSrc.indexOf("<ChefCombosSection");
  assert.ok(idxPopular > 0 && idxOffers > idxPopular && idxCombos > idxOffers);
});

test("offers discovery helpers filter, sort, omit empty filter tabs, and format tags cleanly", async () => {
  const sample = [
    makeOffer("o_pct", {
      title: "Biryani Feast",
      discountType: "percentage",
      discountValue: 15,
      maxDiscountInr: 150,
      minOrderInr: 399,
      startsAt: "2026-12-20T00:00:00.000Z",
      endsAt: "2027-01-10T00:00:00.000Z",
    }),
    makeOffer("o_flat", {
      title: "Family Combo Savings",
      discountType: "fixed_amount",
      discountValue: 120,
      minOrderInr: 579,
      startsAt: "2026-12-25T00:00:00.000Z",
      endsAt: "2027-02-15T00:00:00.000Z",
    }),
  ];

  // Only non-empty filter categories are exposed
  assert.deepEqual(getAvailableOfferFilters(sample), ["all", "combo", "flat", "percentage"]);
  assert.deepEqual(getAvailableOfferFilters([sample[0]]), ["all", "percentage"]);

  assert.deepEqual(filterOffersByDiscovery(sample, "flat").map((o) => o.id), ["o_flat"]);
  assert.deepEqual(filterOffersByDiscovery(sample, "percentage").map((o) => o.id), ["o_pct"]);

  assert.deepEqual(sortOffersForDiscovery(sample, "latest").map((o) => o.id), ["o_flat", "o_pct"]);
  assert.deepEqual(sortOffersForDiscovery(sample, "ending_soon").map((o) => o.id), ["o_pct", "o_flat"]);
  assert.deepEqual(sortOffersForDiscovery(sample, "highest_discount").map((o) => o.id), ["o_pct", "o_flat"]);
  assert.deepEqual(sortOffersForDiscovery(sample, "lowest_min").map((o) => o.id), ["o_pct", "o_flat"]);

  assert.equal(formatOfferValidity(sample[0]), "Valid till 10 Jan 2027");
  assert.equal(formatOfferValidity(makeOffer("no_end")), null);
  assert.equal(resolveOfferTag(sample[1]).label, "Combo Offer");
  assert.equal(
    resolveOfferTag(makeOffer("new_u", { customerEligibility: "new_customer" })).label,
    "New Customer Offer"
  );

  // Confirm OffersPageClient has zero hardcoded fake codes/numbers and handles copy/error/empty states
  const clientSrc = await fs.readFile(
    path.join(WEB_ROOT, "src", "components", "offers", "OffersPageClient.tsx"),
    "utf-8"
  );
  assert.equal(/MFC100|FAMILY20|WELCOME10|15 Jan 2027|31 Jan 2027/.test(clientSrc), false);
  assert.ok(clientSrc.includes("No active offers right now."));
  assert.ok(clientSrc.includes("Reset Filter"));
  assert.ok(clientSrc.includes("Retry"));
  assert.ok(clientSrc.includes("clipboard"));
  assert.ok(clientSrc.includes("Cannot be combined with other offers."));
});
