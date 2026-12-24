import assert from "node:assert/strict";
import test from "node:test";
import {
  formatPublicReviewerName,
  isOrderEligibleForReview,
  summarizeRatings,
  validateReviewInput,
} from "../lib/reviewValidation.mjs";

test("formatPublicReviewerName abbreviates surnames and defaults empty names safely", () => {
  assert.equal(formatPublicReviewerName("Asha Rao"), "Asha R.");
  assert.equal(formatPublicReviewerName("  Vikas   Kumar  Sharma "), "Vikas S.");
  assert.equal(formatPublicReviewerName("Priya"), "Priya");
  assert.equal(formatPublicReviewerName(""), "MFC Guest");
  assert.equal(formatPublicReviewerName(null), "MFC Guest");
});

test("validateReviewInput enforces integer 1-5 rating and bounded optional fields", () => {
  assert.equal(validateReviewInput({ rating: 0 }).ok, false);
  assert.equal(validateReviewInput({ rating: 6 }).ok, false);
  assert.equal(validateReviewInput({ rating: 4.5 }).ok, false);
  assert.equal(validateReviewInput({ rating: "abc" }).ok, false);
  assert.equal(validateReviewInput({ rating: 5, comment: "x".repeat(601) }).ok, false);
  assert.equal(validateReviewInput({ rating: 5, reviewerName: "n".repeat(81) }).ok, false);

  const ok = validateReviewInput({
    rating: 5,
    comment: "  Fresh hot biryani!  ",
    reviewerName: "  Ravi Kumar ",
  });
  assert.deepEqual(ok, {
    ok: true,
    rating: 5,
    comment: "Fresh hot biryani!",
    reviewerName: "Ravi Kumar",
  });

  const minimal = validateReviewInput({ rating: 4, comment: "   " });
  assert.deepEqual(minimal, {
    ok: true,
    rating: 4,
    comment: null,
    reviewerName: null,
  });
});

test("isOrderEligibleForReview rejects rejected/unfulfilled orders and accepts delivered/handed-over/paid orders", () => {
  assert.equal(isOrderEligibleForReview(null), false);
  assert.equal(isOrderEligibleForReview({ status: "SUBMITTED", paymentStatus: "unpaid" }), false);
  assert.equal(isOrderEligibleForReview({ status: "ACCEPTED", paymentStatus: "unpaid" }), false);
  assert.equal(isOrderEligibleForReview({ status: "REJECTED", paymentStatus: "paid" }), false);
  assert.equal(
    isOrderEligibleForReview({ status: "ACCEPTED", paymentStatus: "unpaid" }, { delivery: { status: "DELIVERED" } }),
    true
  );
  assert.equal(
    isOrderEligibleForReview({ status: "ACCEPTED", paymentStatus: "unpaid" }, { pickup: { handedOverAt: "2026-12-24T10:00:00Z" } }),
    true
  );
  assert.equal(
    isOrderEligibleForReview({ status: "ACCEPTED", paymentStatus: "unpaid" }, { overallStatus: "COMPLETED" }),
    true
  );
  assert.equal(isOrderEligibleForReview({ status: "ACCEPTED", paymentStatus: "paid" }), true);
});

test("summarizeRatings computes exact distribution and rounded average", () => {
  assert.deepEqual(summarizeRatings([]), {
    averageRating: null,
    totalReviews: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });

  const summary = summarizeRatings([
    { rating: 5, count: 3 },
    { rating: 4, count: 1 },
    { rating: 3, count: 1 },
  ]);
  assert.equal(summary.totalReviews, 5);
  assert.equal(summary.averageRating, 4.4);
  assert.deepEqual(summary.distribution, { 1: 0, 2: 0, 3: 1, 4: 1, 5: 3 });
});
