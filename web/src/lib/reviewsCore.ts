export interface PublicReview {
  id: string;
  reviewerName: string;
  rating: number;
  comment: string | null;
  verifiedOrder: boolean;
  createdAt: string;
}

export interface ReviewSummary {
  averageRating: number | null;
  totalReviews: number;
  distribution: Record<string, number>;
  percentages?: Record<string, number>;
}

export interface ReviewsPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface PublicReviewsPayload {
  summary: ReviewSummary;
  reviews: PublicReview[];
  pagination?: ReviewsPagination;
}

export type ReviewsFetchResult =
  | { ok: true; data: PublicReviewsPayload }
  | { ok: false; error: string };

export type CustomerReviewsViewState =
  | "loading"
  | "error"
  | "empty"
  | "few"
  | "multiple";

export interface EligibleReviewOrder {
  orderId: string;
  branchName: string;
  fulfillment: string;
  totalInr: number;
  completedAt: string | null;
  createdAt: string;
}

export interface CustomerOwnReview {
  id: string;
  orderId: string;
  reviewerName: string;
  rating: number;
  comment: string | null;
  verifiedOrder: boolean;
  moderationStatus: "pending" | "approved" | "rejected" | "hidden";
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

export function resolveReviewsViewState({
  loading,
  error,
  payload,
}: {
  loading: boolean;
  error: string | null;
  payload: PublicReviewsPayload | null;
}): CustomerReviewsViewState {
  if (loading) return "loading";
  if (error || !payload) return "error";
  const count = Math.max(
    Number(payload.summary?.totalReviews ?? 0),
    Array.isArray(payload.reviews) ? payload.reviews.length : 0
  );
  if (count === 0) return "empty";
  if (count < 3) return "few";
  return "multiple";
}

export function getReviewerInitials(name: string): string {
  const parts = String(name || "")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "MG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getDistributionPercentage(
  summary: ReviewSummary,
  star: number
): number {
  const fromBackend =
    summary.percentages?.[String(star)] ?? summary.percentages?.[star];
  if (typeof fromBackend === "number" && Number.isFinite(fromBackend)) {
    return Math.max(0, Math.min(100, Math.round(fromBackend)));
  }
  const total = Number(summary.totalReviews || 0);
  if (total <= 0) return 0;
  const count = Number(summary.distribution?.[String(star)] ?? 0);
  return Math.max(0, Math.min(100, Math.round((count / total) * 100)));
}

export function formatRelativeReviewDate(iso: string, nowMs = Date.now()): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} ${diffMin === 1 ? "minute" : "minutes"} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ${diffHr === 1 ? "hour" : "hours"} ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} ${diffDay === 1 ? "day" : "days"} ago`;
  const diffWeek = Math.floor(diffDay / 7);
  if (diffWeek < 5) return `${diffWeek} ${diffWeek === 1 ? "week" : "weeks"} ago`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth} ${diffMonth === 1 ? "month" : "months"} ago`;
  const diffYear = Math.floor(diffDay / 365);
  return `${diffYear} ${diffYear === 1 ? "year" : "years"} ago`;
}

export function getModerationLabel(status: string): {
  label: string;
  toneClass: string;
} {
  switch (status) {
    case "approved":
      return { label: "Published", toneClass: "bg-emerald-50 text-emerald-800" };
    case "pending":
      return { label: "Pending approval", toneClass: "bg-amber-50 text-amber-800" };
    case "rejected":
      return { label: "Not published", toneClass: "bg-rose-50 text-rose-800" };
    case "hidden":
      return { label: "Hidden", toneClass: "bg-stone-100 text-stone-700" };
    default:
      return { label: "Submitted", toneClass: "bg-stone-100 text-stone-700" };
  }
}

export function isValidReviewDraft({
  rating,
  comment,
}: {
  rating: number;
  comment: string;
}): { ok: true } | { ok: false; error: string } {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, error: "Please select a star rating from 1 to 5." };
  }
  if (comment.trim().length > 600) {
    return { ok: false, error: "Review must be 600 characters or fewer." };
  }
  return { ok: true };
}
