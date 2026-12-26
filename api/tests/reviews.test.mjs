import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  canCustomerEditReview,
  computeDistributionPercentages,
  formatPublicReviewerName,
  isOrderEligibleForReview,
  paginateList,
  summarizeRatings,
  validateModerationInput,
  validateReviewInput,
} from "../lib/reviewValidation.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.join(__dirname, "..");

test("formatPublicReviewerName abbreviates surnames and defaults empty names safely", () => {
  assert.equal(formatPublicReviewerName("Asha Rao"), "Asha R.");
  assert.equal(formatPublicReviewerName("  Vikas   Kumar  Sharma "), "Vikas S.");
  assert.equal(formatPublicReviewerName("Priya"), "Priya");
  assert.equal(formatPublicReviewerName(""), "MFC Guest");
  assert.equal(formatPublicReviewerName(null), "MFC Guest");
});

test("validateReviewInput enforces integer 1-5 rating, strips control chars, and bounds fields", () => {
  assert.equal(validateReviewInput({ rating: 0 }).ok, false);
  assert.equal(validateReviewInput({ rating: 6 }).ok, false);
  assert.equal(validateReviewInput({ rating: 4.5 }).ok, false);
  assert.equal(validateReviewInput({ rating: "abc" }).ok, false);
  assert.equal(validateReviewInput({ rating: 5, comment: "x".repeat(601) }).ok, false);
  assert.equal(validateReviewInput({ rating: 5, reviewerName: "n".repeat(81) }).ok, false);

  const ok = validateReviewInput({
    rating: 5,
    comment: "  Fresh hot\u0000 biryani!  ",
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

test("validateModerationInput enforces allowed statuses and note length", () => {
  assert.equal(validateModerationInput({ status: "deleted" }).ok, false);
  assert.equal(validateModerationInput({ status: "approved", note: "n".repeat(401) }).ok, false);
  assert.deepEqual(validateModerationInput({ status: "APPROVED", note: "  Verified fine  " }), {
    ok: true,
    status: "approved",
    note: "Verified fine",
  });
  assert.deepEqual(validateModerationInput({ status: "rejected" }), {
    ok: true,
    status: "rejected",
    note: null,
  });
});

test("canCustomerEditReview allows editing pending/approved only", () => {
  assert.equal(canCustomerEditReview(null), false);
  assert.equal(canCustomerEditReview({ moderationStatus: "pending" }), true);
  assert.equal(canCustomerEditReview({ moderationStatus: "approved" }), true);
  assert.equal(canCustomerEditReview({ moderationStatus: "rejected" }), false);
  assert.equal(canCustomerEditReview({ moderationStatus: "hidden" }), false);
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

test("summarizeRatings and computeDistributionPercentages compute exact values", () => {
  const empty = summarizeRatings([]);
  assert.deepEqual(empty, {
    averageRating: null,
    totalReviews: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });
  assert.deepEqual(computeDistributionPercentages(empty), { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });

  const summary = summarizeRatings([
    { rating: 5, count: 3 },
    { rating: 4, count: 1 },
    { rating: 3, count: 1 },
  ]);
  assert.equal(summary.totalReviews, 5);
  assert.equal(summary.averageRating, 4.4);
  assert.deepEqual(summary.distribution, { 1: 0, 2: 0, 3: 1, 4: 1, 5: 3 });
  assert.deepEqual(computeDistributionPercentages(summary), { 1: 0, 2: 0, 3: 20, 4: 20, 5: 60 });
});

test("paginateList enforces deterministic paging bounds", () => {
  const list = Array.from({ length: 10 }, (_, i) => `r${i + 1}`);
  const p1 = paginateList(list, { page: 1, limit: 4 });
  assert.deepEqual(p1.items, ["r1", "r2", "r3", "r4"]);
  assert.deepEqual(p1.pagination, { page: 1, limit: 4, total: 10, totalPages: 3, hasMore: true });

  const p3 = paginateList(list, { page: 3, limit: 4 });
  assert.deepEqual(p3.items, ["r9", "r10"]);
  assert.deepEqual(p3.pagination, { page: 3, limit: 4, total: 10, totalPages: 3, hasMore: false });

  const clamped = paginateList(list, { page: 99, limit: 4 });
  assert.equal(clamped.pagination.page, 3);
});

test("029 migration and repository preserve ownership, uniqueness, RLS, and moderation exclusion", async () => {
  const sql = await fs.readFile(path.join(API_ROOT, "db/migrations/029_customer_reviews_moderation.sql"), "utf-8");
  const repo = await fs.readFile(path.join(API_ROOT, "db/reviewRepository.mjs"), "utf-8");
  const server = await fs.readFile(path.join(API_ROOT, "server.mjs"), "utf-8");

  assert.ok(sql.includes("moderation_status IN ('pending', 'approved', 'rejected', 'hidden')"));
  assert.ok(sql.includes("customer_review_events"));
  assert.ok(sql.includes("ENABLE ROW LEVEL SECURITY"));
  assert.ok(repo.includes("moderation_status = 'approved' AND visible = TRUE"));
  assert.ok(repo.includes("ON CONFLICT (order_id) DO NOTHING"));
  assert.ok(repo.includes("existing.customer_id !== customerId"));
  assert.ok(repo.includes("FOR UPDATE"));
  assert.ok(server.includes("/customer/reviews/eligible"));
  assert.ok(server.includes("/admin/reviews"));
  assert.ok(server.includes("reviewSubmitLimiter"));
  assert.ok(server.includes("CUSTOMER_REVIEW_MODERATED"));
});
