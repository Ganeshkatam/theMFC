import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOfferBadgeLabel,
  computeDiscountAmount,
  evaluateOfferForCart,
  listEligibleCouponOffers,
  resolveBestProductOffer,
  sanitizeOfferForPublic,
  selectBestCartOffer,
  validateOfferDefinition,
} from "../lib/offersEngine.mjs";

const NOW = new Date("2026-12-25T10:00:00Z");

const SAMPLE_LINES = [
  { productId: "biryani-chicken", categoryId: "biryani", lineSubtotal: 300 },
  { productId: "curry-paneer", categoryId: "curries", lineSubtotal: 200 },
];

test("validateOfferDefinition accepts valid offers and rejects invalid rules", () => {
  const ok = validateOfferDefinition({
    title: "Flat 20% Off Biryani",
    discountType: "percentage",
    discountValue: 20,
    scope: "category",
    categoryIds: ["biryani"],
    minOrderInr: 250,
    maxDiscountInr: 100,
    couponCode: "biryani20",
    startsAt: "2026-12-20T00:00:00Z",
    endsAt: "2026-12-31T00:00:00Z",
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.couponCode, "BIRYANI20");

  // Reject > 100% percentage discount
  const overPct = validateOfferDefinition({
    title: "Bad Offer",
    discountType: "percentage",
    discountValue: 120,
    scope: "cart",
  });
  assert.equal(overPct.ok, false);

  // Reject excluded branch
  const badBranch = validateOfferDefinition({
    title: "Excluded Branch",
    discountType: "fixed_amount",
    discountValue: 50,
    scope: "cart",
    branchIds: ["legacy-branch"],
  });
  assert.equal(badBranch.ok, false);

  // Reject deferred category
  const badCat = validateOfferDefinition({
    title: "Sweet Offer",
    discountType: "fixed_amount",
    discountValue: 50,
    scope: "category",
    categoryIds: ["sweets"],
  });
  assert.equal(badCat.ok, false);

  // Reject expiry before start
  const badDates = validateOfferDefinition({
    title: "Inverted Dates",
    discountType: "fixed_amount",
    discountValue: 50,
    scope: "cart",
    startsAt: "2026-12-30T00:00:00Z",
    endsAt: "2026-12-25T00:00:00Z",
  });
  assert.equal(badDates.ok, false);

  // Reject product scope with empty productIds
  const emptyProd = validateOfferDefinition({
    title: "No Products",
    discountType: "fixed_amount",
    discountValue: 50,
    scope: "product",
    productIds: [],
  });
  assert.equal(emptyProd.ok, false);
});

test("computeDiscountAmount respects percentage, fixed amount, max cap, and subtotal floor", () => {
  assert.equal(
    computeDiscountAmount({
      offer: { discountType: "percentage", discountValue: 20, maxDiscountInr: 80 },
      eligibleBaseInr: 500,
      totalSubtotalInr: 500,
    }),
    80
  );
  assert.equal(
    computeDiscountAmount({
      offer: { discountType: "fixed_amount", discountValue: 600 },
      eligibleBaseInr: 300,
      totalSubtotalInr: 300,
    }),
    300
  );
  assert.equal(
    computeDiscountAmount({
      offer: { discountType: "percentage", discountValue: 15 },
      eligibleBaseInr: 200,
      totalSubtotalInr: 500,
    }),
    30
  );
});

test("evaluateOfferForCart enforces active status, expiry, min order, limits, and customer eligibility", () => {
  const baseOffer = {
    id: "ofr_1",
    title: "Festival Deal",
    discountType: "percentage",
    discountValue: 10,
    scope: "cart",
    minOrderInr: 400,
    maxDiscountInr: 100,
    totalUsageLimit: 10,
    perCustomerUsageLimit: 1,
    usedCount: 2,
    customerEligibility: "all",
    status: "active",
    startsAt: "2026-12-20T00:00:00Z",
    endsAt: "2026-12-30T00:00:00Z",
  };

  // Happy path
  const ok = evaluateOfferForCart({ offer: baseOffer, lines: SAMPLE_LINES, now: NOW });
  assert.equal(ok.eligible, true);
  assert.equal(ok.discountInr, 50);
  assert.equal(ok.payableTotalInr, 450);

  // Expired
  const exp = evaluateOfferForCart({
    offer: { ...baseOffer, endsAt: "2026-12-24T00:00:00Z" },
    lines: SAMPLE_LINES,
    now: NOW,
  });
  assert.equal(exp.eligible, false);
  assert.equal(exp.code, "OFFER_EXPIRED");

  // Inactive / paused
  const paused = evaluateOfferForCart({
    offer: { ...baseOffer, status: "paused" },
    lines: SAMPLE_LINES,
    now: NOW,
  });
  assert.equal(paused.eligible, false);
  assert.equal(paused.code, "OFFER_INACTIVE");

  // Global usage limit reached
  const full = evaluateOfferForCart({
    offer: { ...baseOffer, usedCount: 10 },
    lines: SAMPLE_LINES,
    now: NOW,
  });
  assert.equal(full.eligible, false);
  assert.equal(full.code, "OFFER_USAGE_LIMIT_REACHED");

  // Per-customer limit reached
  const custLimit = evaluateOfferForCart({
    offer: baseOffer,
    lines: SAMPLE_LINES,
    offerUsedByCustomerCount: 1,
    now: NOW,
  });
  assert.equal(custLimit.eligible, false);
  assert.equal(custLimit.code, "OFFER_CUSTOMER_LIMIT_REACHED");

  // Min order not met
  const lowOrder = evaluateOfferForCart({
    offer: baseOffer,
    lines: [{ productId: "x", categoryId: "biryani", lineSubtotal: 200 }],
    now: NOW,
  });
  assert.equal(lowOrder.eligible, false);
  assert.equal(lowOrder.code, "OFFER_MIN_ORDER_NOT_MET");

  // Authenticated only
  const authOnly = evaluateOfferForCart({
    offer: { ...baseOffer, customerEligibility: "authenticated" },
    lines: SAMPLE_LINES,
    customerId: null,
    now: NOW,
  });
  assert.equal(authOnly.eligible, false);
  assert.equal(authOnly.code, "OFFER_LOGIN_REQUIRED");

  // New customer only
  const newOnly = evaluateOfferForCart({
    offer: { ...baseOffer, customerEligibility: "new_customer" },
    lines: SAMPLE_LINES,
    priorCompletedOrderCount: 1,
    now: NOW,
  });
  assert.equal(newOnly.eligible, false);
  assert.equal(newOnly.code, "OFFER_NEW_CUSTOMER_ONLY");
});

test("resolveBestProductOffer picks highest single auto-applied offer without stacking or exposing coupon offers", () => {
  const offers = [
    {
      id: "ofr_cat",
      title: "Biryani 10%",
      discountType: "percentage",
      discountValue: 10,
      scope: "category",
      categoryIds: ["biryani"],
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
    {
      id: "ofr_prod",
      title: "Special ₹50 Off",
      discountType: "fixed_amount",
      discountValue: 50,
      scope: "product",
      productIds: ["biryani-chicken"],
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
    {
      id: "ofr_coupon",
      title: "Secret Coupon ₹200",
      couponCode: "SECRET",
      discountType: "fixed_amount",
      discountValue: 200,
      scope: "product",
      productIds: ["biryani-chicken"],
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
  ];

  const best = resolveBestProductOffer({
    item: { id: "biryani-chicken", category: "biryani", rate: 300 },
    offers,
    now: NOW,
  });
  assert.ok(best);
  assert.equal(best.offerId, "ofr_prod");
  assert.equal(best.originalPrice, 300);
  assert.equal(best.sellingPrice, 250);
  assert.equal(best.discountInr, 50);
  assert.equal(best.offerLabel, "Save ₹50");
});

test("selectBestCartOffer validates explicit coupons strictly and prevents stacking", () => {
  const offers = [
    {
      id: "ofr_auto",
      title: "Auto ₹30",
      discountType: "fixed_amount",
      discountValue: 30,
      scope: "cart",
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
    {
      id: "ofr_vip",
      title: "VIP ₹100",
      couponCode: "MFCVIP",
      discountType: "fixed_amount",
      discountValue: 100,
      scope: "cart",
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
  ];

  const bad = selectBestCartOffer({ couponCode: "NOPE", offers, lines: SAMPLE_LINES, now: NOW });
  assert.equal(bad.ok, false);
  assert.equal(bad.code, "COUPON_INVALID");

  const withCoupon = selectBestCartOffer({ couponCode: "mfcvip", offers, lines: SAMPLE_LINES, now: NOW });
  assert.equal(withCoupon.ok, true);
  assert.equal(withCoupon.applied.discountInr, 100);
  assert.equal(withCoupon.applied.payableTotalInr, 400);

  const auto = selectBestCartOffer({ couponCode: null, offers, lines: SAMPLE_LINES, now: NOW });
  assert.equal(auto.ok, true);
  assert.equal(auto.applied.discountInr, 30);

  const pub = sanitizeOfferForPublic({
    ...offers[1],
    usedCount: 99,
    totalUsageLimit: 100,
    perCustomerUsageLimit: 2,
    createdBy: "usr_secret",
  });
  assert.equal("usedCount" in pub, false);
  assert.equal("totalUsageLimit" in pub, false);
  assert.equal("createdBy" in pub, false);
  assert.equal(buildOfferBadgeLabel(offers[1]), "Save ₹100");
});

test("listEligibleCouponOffers strictly filters out ineligible coupons and orders by highest savings", () => {
  const offers = [
    {
      id: "ofr_min_high",
      title: "Family Combo Savings",
      couponCode: "FAMILY150",
      discountType: "fixed_amount",
      discountValue: 150,
      scope: "cart",
      minOrderInr: 579,
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
    {
      id: "ofr_cat",
      title: "Starters & Kababs Deal",
      couponCode: "GRILL10",
      discountType: "percentage",
      discountValue: 10,
      scope: "category",
      categoryIds: ["starters", "kababs"],
      minOrderInr: 349,
      maxDiscountInr: 100,
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
    {
      id: "ofr_welcome",
      title: "First Order Welcome",
      couponCode: "WELCOME100",
      discountType: "fixed_amount",
      discountValue: 100,
      scope: "cart",
      minOrderInr: 499,
      customerEligibility: "new_customer",
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
    {
      id: "ofr_biryani",
      title: "Biryani ₹40 Off",
      couponCode: "BIRYANI40",
      discountType: "fixed_amount",
      discountValue: 40,
      scope: "category",
      categoryIds: ["biryani"],
      minOrderInr: 250,
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
    {
      id: "ofr_auto",
      title: "Auto ₹25",
      couponCode: null,
      discountType: "fixed_amount",
      discountValue: 25,
      scope: "cart",
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
    {
      id: "ofr_branch",
      title: "Branch Restricted",
      couponCode: "BRANCH50",
      discountType: "fixed_amount",
      discountValue: 50,
      scope: "cart",
      branchIds: ["sangivalasa"],
      minOrderInr: 100,
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
  ];

  // Single ₹299 Biryani (returning customer, Thagarapuvalasa) -> ONLY BIRYANI40 qualifies!
  const lowCart = listEligibleCouponOffers({
    offers,
    lines: [{ productId: "mfc-spl", categoryId: "biryani", lineSubtotal: 299 }],
    branchIds: ["thagarapuvalasa"],
    customerId: "cust_1",
    priorCompletedOrderCount: 1,
    hasCustomerIdentity: true,
    now: NOW,
  });
  assert.deepEqual(lowCart.map((e) => e.offer.couponCode), ["BIRYANI40"]);
  assert.equal(lowCart[0].discountInr, 40);

  // Guest without identity on ₹600 cart -> WELCOME100 must NOT show
  const anonHigh = listEligibleCouponOffers({
    offers,
    lines: [{ productId: "mfc-spl", categoryId: "biryani", lineSubtotal: 600 }],
    branchIds: ["thagarapuvalasa"],
    customerId: null,
    hasCustomerIdentity: false,
    now: NOW,
  });
  assert.deepEqual(anonHigh.map((e) => e.offer.couponCode), ["FAMILY150", "BIRYANI40"]);

  // Verified new customer in Sangivalasa on ₹600 biryani + kabab cart -> sorted by savings
  const newHigh = listEligibleCouponOffers({
    offers,
    lines: [
      { productId: "mfc-spl", categoryId: "biryani", lineSubtotal: 400 },
      { productId: "kabab-1", categoryId: "kababs", lineSubtotal: 200 },
    ],
    branchIds: ["sangivalasa"],
    customerId: "cust_new",
    priorCompletedOrderCount: 0,
    hasCustomerIdentity: true,
    now: NOW,
  });
  assert.deepEqual(
    newHigh.map((e) => e.offer.couponCode),
    ["FAMILY150", "WELCOME100", "BRANCH50", "BIRYANI40", "GRILL10"]
  );

  // Branch-restricted offer fails closed when cart branchIds is empty
  const noBranch = evaluateOfferForCart({
    offer: offers[5],
    lines: SAMPLE_LINES,
    branchIds: [],
    now: NOW,
  });
  assert.equal(noBranch.eligible, false);
  assert.equal(noBranch.code, "OFFER_BRANCH_REQUIRED");
});

test("listActiveOffers and auto-offer selection exclude exhausted offers while preserving explicit coupon validation", async () => {
  const fs = await import("node:fs");
  const repoSrc = fs.readFileSync(
    new URL("../db/offersRepository.mjs", import.meta.url),
    "utf8"
  );

  // listActiveOffers SQL and hydrated filter must exclude exhausted usage limits
  const listStart = repoSrc.indexOf("export async function listActiveOffers");
  const listBlock = repoSrc.slice(listStart, listStart + 1200);
  assert.match(listBlock, /total_usage_limit IS NULL OR used_count < total_usage_limit/);
  assert.match(listBlock, /Number\(o\.usedCount \?\? 0\) >= Number\(o\.totalUsageLimit\)/);

  // Auto-offer branch inside validateAndReserveOfferTx excludes exhausted offers
  const reserveStart = repoSrc.indexOf("export async function validateAndReserveOfferTx");
  const autoBlock = repoSrc.slice(reserveStart, reserveStart + 1800);
  assert.match(autoBlock, /total_usage_limit IS NULL OR used_count < total_usage_limit/);

  // Explicit coupon lookup queries directly by coupon_code so exhausted codes still return OFFER_USAGE_LIMIT_REACHED
  assert.match(repoSrc, /SELECT \* FROM offers WHERE UPPER\(coupon_code\) = \$1 LIMIT 1/);
  assert.match(repoSrc, /SELECT \* FROM offers WHERE UPPER\(coupon_code\) = \$1 FOR UPDATE/);

  const exhaustedCheck = evaluateOfferForCart({
    offer: {
      id: "ofr_cap",
      title: "Capped Promo",
      couponCode: "CAP10",
      discountType: "fixed_amount",
      discountValue: 50,
      scope: "cart",
      totalUsageLimit: 5,
      usedCount: 5,
      status: "active",
      startsAt: "2026-12-01T00:00:00Z",
      endsAt: "2026-12-31T00:00:00Z",
    },
    lines: SAMPLE_LINES,
    now: NOW,
  });
  assert.equal(exhaustedCheck.eligible, false);
  assert.equal(exhaustedCheck.code, "OFFER_USAGE_LIMIT_REACHED");
});
