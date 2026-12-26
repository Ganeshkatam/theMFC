/**
 * Pure validation, moderation, pagination, and formatting helpers for
 * verified customer ratings & reviews.
 */

export const REVIEW_MODERATION_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "hidden",
];

export const REVIEW_COMMENT_MAX_LENGTH = 600;
export const REVIEW_MODERATION_NOTE_MAX_LENGTH = 400;

export function formatPublicReviewerName(rawName) {
  const cleaned = String(rawName || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "MFC Guest";
  const parts = cleaned.split(" ").filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 40);
  }
  const first = parts[0].slice(0, 32);
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || "";
  return lastInitial ? `${first} ${lastInitial}.` : first;
}

export function validateReviewInput(body = {}) {
  const ratingRaw = Number(body?.rating);
  if (!Number.isInteger(ratingRaw) || ratingRaw < 1 || ratingRaw > 5) {
    return { ok: false, error: "Please select a rating between 1 and 5 stars." };
  }

  let comment = null;
  if (body?.comment !== undefined && body?.comment !== null) {
    const trimmed = String(body.comment)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replace(/\r\n/g, "\n")
      .trim();
    if (trimmed.length > REVIEW_COMMENT_MAX_LENGTH) {
      return { ok: false, error: "Review comment must be 600 characters or fewer." };
    }
    comment = trimmed.length > 0 ? trimmed : null;
  }

  let reviewerName = null;
  if (body?.reviewerName !== undefined && body?.reviewerName !== null) {
    const trimmed = String(body.reviewerName)
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (trimmed.length > 80) {
      return { ok: false, error: "Display name must be 80 characters or fewer." };
    }
    reviewerName = trimmed.length > 0 ? trimmed : null;
  }

  return { ok: true, rating: ratingRaw, comment, reviewerName };
}

export function validateModerationInput(body = {}) {
  const status = String(body?.status || "").trim().toLowerCase();
  if (!REVIEW_MODERATION_STATUSES.includes(status)) {
    return {
      ok: false,
      error: "Moderation status must be pending, approved, rejected, or hidden.",
    };
  }

  let note = null;
  if (body?.note !== undefined && body?.note !== null) {
    const trimmed = String(body.note)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .trim();
    if (trimmed.length > REVIEW_MODERATION_NOTE_MAX_LENGTH) {
      return { ok: false, error: "Moderation note must be 400 characters or fewer." };
    }
    note = trimmed.length > 0 ? trimmed : null;
  }

  return { ok: true, status, note };
}

export function canCustomerEditReview(review) {
  if (!review) return false;
  const status = String(review.moderationStatus || "approved").toLowerCase();
  return status === "pending" || status === "approved";
}

export function isOrderEligibleForReview(order, tracking = null) {
  if (!order) return false;
  if (order.status === "REJECTED") return false;
  if (tracking?.overallStatus === "COMPLETED") return true;
  if (tracking?.delivery?.status === "DELIVERED") return true;
  if (tracking?.pickup?.handedOverAt) return true;
  if (order.completedAt) return true;
  if (order.paymentStatus === "paid") return true;
  return false;
}

export function summarizeRatings(distributionRows = []) {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let totalReviews = 0;
  let weightedSum = 0;

  for (const row of distributionRows) {
    const star = Number(row.rating);
    const count = Number(row.count || 0);
    if (star >= 1 && star <= 5 && count > 0) {
      distribution[star] = count;
      totalReviews += count;
      weightedSum += star * count;
    }
  }

  const averageRating =
    totalReviews > 0 ? Math.round((weightedSum / totalReviews) * 10) / 10 : null;

  return {
    averageRating,
    totalReviews,
    distribution,
  };
}

export function computeDistributionPercentages(summary = {}) {
  const total = Number(summary.totalReviews || 0);
  const distribution = summary.distribution || {};
  const percentages = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  if (total <= 0) return percentages;
  for (const star of [1, 2, 3, 4, 5]) {
    const count = Number(distribution[star] ?? distribution[String(star)] ?? 0);
    percentages[star] = Math.round((count / total) * 100);
  }
  return percentages;
}

export function paginateList(items = [], { page = 1, limit = 12 } = {}) {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 12)));
  const total = Array.isArray(items) ? items.length : 0;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Math.floor(Number(page) || 1)));
  const start = (safePage - 1) * safeLimit;
  const slice = Array.isArray(items) ? items.slice(start, start + safeLimit) : [];
  return {
    items: slice,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
      hasMore: safePage < totalPages,
    },
  };
}
