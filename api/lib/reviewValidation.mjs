/**
 * Pure validation and formatting helpers for verified customer ratings & reviews.
 */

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
    const trimmed = String(body.comment).replace(/\r\n/g, "\n").trim();
    if (trimmed.length > 600) {
      return { ok: false, error: "Review comment must be 600 characters or fewer." };
    }
    comment = trimmed.length > 0 ? trimmed : null;
  }

  let reviewerName = null;
  if (body?.reviewerName !== undefined && body?.reviewerName !== null) {
    const trimmed = String(body.reviewerName).replace(/\s+/g, " ").trim();
    if (trimmed.length > 80) {
      return { ok: false, error: "Display name must be 80 characters or fewer." };
    }
    reviewerName = trimmed.length > 0 ? trimmed : null;
  }

  return { ok: true, rating: ratingRaw, comment, reviewerName };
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
