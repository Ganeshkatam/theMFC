import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  formatRelativeReviewDate,
  getDistributionPercentage,
  getModerationLabel,
  getReviewerInitials,
  isValidReviewDraft,
  resolveReviewsViewState,
} from "../src/lib/reviewsCore.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.join(__dirname, "..");

test("resolveReviewsViewState separates loading, error, empty, few, and multiple states cleanly", () => {
  assert.equal(resolveReviewsViewState({ loading: true, error: null, payload: null }), "loading");
  assert.equal(resolveReviewsViewState({ loading: false, error: "Network fail", payload: null }), "error");
  assert.equal(resolveReviewsViewState({ loading: false, error: null, payload: null }), "error");

  const mkPayload = (count) => ({
    summary: { averageRating: count ? 4.5 : null, totalReviews: count, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: count } },
    reviews: Array.from({ length: count }, (_, i) => ({
      id: `rev_${i}`,
      reviewerName: "Guest A.",
      rating: 5,
      comment: "Good",
      verifiedOrder: true,
      createdAt: "2026-12-20T10:00:00Z",
    })),
  });

  assert.equal(resolveReviewsViewState({ loading: false, error: null, payload: mkPayload(0) }), "empty");
  assert.equal(resolveReviewsViewState({ loading: false, error: null, payload: mkPayload(1) }), "few");
  assert.equal(resolveReviewsViewState({ loading: false, error: null, payload: mkPayload(2) }), "few");
  assert.equal(resolveReviewsViewState({ loading: false, error: null, payload: mkPayload(3) }), "multiple");
});

test("review formatting helpers handle initials, percentages, dates, and moderation labels", () => {
  assert.equal(getReviewerInitials("Ravi Kumar"), "RK");
  assert.equal(getReviewerInitials("Priya"), "PR");
  assert.equal(getReviewerInitials(""), "MG");

  assert.equal(
    getDistributionPercentage({ averageRating: 4.5, totalReviews: 4, distribution: { 5: 3, 4: 1 } }, 5),
    75
  );
  assert.equal(
    getDistributionPercentage(
      { averageRating: 4.5, totalReviews: 4, distribution: { 5: 3 }, percentages: { 5: 72 } },
      5
    ),
    72
  );

  const now = Date.parse("2026-12-26T12:00:00Z");
  assert.equal(formatRelativeReviewDate("2026-12-26T11:59:30Z", now), "Just now");
  assert.equal(formatRelativeReviewDate("2026-12-12T12:00:00Z", now), "2 weeks ago");

  assert.equal(getModerationLabel("pending").label, "Pending approval");
  assert.equal(getModerationLabel("approved").label, "Published");
  assert.equal(getModerationLabel("rejected").label, "Not published");

  assert.equal(isValidReviewDraft({ rating: 0, comment: "" }).ok, false);
  assert.equal(isValidReviewDraft({ rating: 5, comment: "x".repeat(601) }).ok, false);
  assert.equal(isValidReviewDraft({ rating: 5, comment: "Great biryani" }).ok, true);
});

test("CustomerReviewsSection & BranchesSwitcherSection contain zero fabricated ratings or unsafe HTML", async () => {
  const section = await fs.readFile(path.join(WEB_ROOT, "src/components/home/CustomerReviewsSection.tsx"), "utf-8");
  const modal = await fs.readFile(path.join(WEB_ROOT, "src/components/home/ReviewSubmissionModal.tsx"), "utf-8");
  const branches = await fs.readFile(path.join(WEB_ROOT, "src/components/home/BranchesSwitcherSection.tsx"), "utf-8");

  assert.ok(!branches.includes("3.9K Google"));
  assert.ok(!branches.includes("Swiggy"));
  assert.ok(!section.includes("1,280+"));
  assert.ok(!section.includes("Ravi Kumar"));
  assert.ok(!section.includes("dangerouslySetInnerHTML"));
  assert.ok(!modal.includes("dangerouslySetInnerHTML"));
  assert.ok(section.includes("Your Experience Matters"));
  assert.ok(section.includes("We&apos;re looking forward to hearing about your experience at MFC."));
  assert.ok(section.includes("Customer reviews will appear here when they become available."));
  assert.ok(section.includes("Share Your Experience"));
  assert.ok(section.includes("Retry"));
  assert.ok(section.includes("motion-safe:animate-pulse"));
  assert.ok(modal.includes("Pending approval") || modal.includes("getModerationLabel"));
});
