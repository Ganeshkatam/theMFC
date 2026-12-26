"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Pencil, Star, X } from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import {
  getModerationLabel,
  isValidReviewDraft,
  type CustomerOwnReview,
  type EligibleReviewOrder,
} from "@/lib/reviewsCore";

const MAX_COMMENT = 600;

function InteractiveStars({
  value,
  onChange,
  labelId,
}: {
  value: number;
  onChange: (rating: number) => void;
  labelId: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      className="flex items-center gap-1.5"
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= value;
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
            onClick={() => onChange(star)}
            className="flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-[#FCEBD8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94F04]"
          >
            <Star
              className={`h-7 w-7 ${
                active
                  ? "fill-[#F59E0B] text-[#F59E0B]"
                  : "text-[#D9C7B5]"
              }`}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
}

export function ReviewSubmissionModal({
  open,
  onClose,
  onPublicRefreshNeeded,
}: {
  open: boolean;
  onClose: () => void;
  onPublicRefreshNeeded: () => void;
}) {
  const { authedFetch } = useCustomerAuth();
  const titleId = useId();
  const ratingLabelId = useId();
  const commentId = useId();
  const orderSelectId = useId();
  const inFlightRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [eligibleOrders, setEligibleOrders] = useState<EligibleReviewOrder[]>([]);
  const [ownReviews, setOwnReviews] = useState<CustomerOwnReview[]>([]);

  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    message: string;
    isPending: boolean;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [eligibleRes, ownRes] = await Promise.all([
        authedFetch("/customer/reviews/eligible"),
        authedFetch("/customer/reviews"),
      ]);
      if (!eligibleRes.ok || !ownRes.ok) {
        setLoadError("We couldn't load your orders right now. Please try again.");
        return;
      }
      const eligibleData = (await eligibleRes.json()) as {
        orders?: EligibleReviewOrder[];
      };
      const ownData = (await ownRes.json()) as {
        reviews?: CustomerOwnReview[];
      };
      const nextEligible = Array.isArray(eligibleData.orders)
        ? eligibleData.orders
        : [];
      setEligibleOrders(nextEligible);
      setOwnReviews(Array.isArray(ownData.reviews) ? ownData.reviews : []);
      setSelectedOrderId((prev) =>
        prev && nextEligible.some((o) => o.orderId === prev)
          ? prev
          : nextEligible[0]?.orderId || ""
      );
    } catch {
      setLoadError("Unable to connect right now. Please check your connection and retry.");
    } finally {
      setLoading(false);
    }
  }, [authedFetch]);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setConfirmation(null);
    setEditingReviewId(null);
    setRating(0);
    setComment("");
    void loadData();
  }, [open, loadData]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const startEdit = (review: CustomerOwnReview) => {
    setEditingReviewId(review.id);
    setRating(review.rating);
    setComment(review.comment || "");
    setFormError(null);
    setConfirmation(null);
    dialogRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEdit = () => {
    setEditingReviewId(null);
    setRating(0);
    setComment("");
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    setFormError(null);
    setConfirmation(null);

    const valid = isValidReviewDraft({ rating, comment });
    if (!valid.ok) {
      setFormError(valid.error);
      return;
    }

    if (!editingReviewId && !selectedOrderId) {
      setFormError("Please select an eligible completed order to review.");
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    try {
      const path = editingReviewId
        ? `/customer/reviews/${encodeURIComponent(editingReviewId)}`
        : `/orders/${encodeURIComponent(selectedOrderId)}/review`;
      const method = editingReviewId ? "PATCH" : "POST";

      const res = await authedFetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          comment: comment.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        review?: CustomerOwnReview;
      };

      if (!res.ok) {
        setFormError(data.error || "Unable to save your review. Please try again.");
        return;
      }

      const isPending = data.review?.moderationStatus === "pending";
      const message =
        data.message ||
        (isPending
          ? "Thank you! Your review has been submitted and will appear once approved."
          : "Thank you! Your review has been published.");

      setConfirmation({ message, isPending });
      setEditingReviewId(null);
      setRating(0);
      setComment("");
      await loadData();
      if (!isPending) {
        onPublicRefreshNeeded();
      }
    } catch {
      setFormError("Unable to connect right now. Please check your connection and retry.");
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const showForm = Boolean(editingReviewId) || eligibleOrders.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1D0F07]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[26px] border border-[#EFE1D2] bg-[#FFFCF8] p-5 shadow-[0_24px_60px_rgba(24,12,6,0.28)] sm:max-w-lg sm:rounded-[26px] sm:p-7"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#EFE1D2] pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D94F04]">
              Customer Feedback
            </p>
            <h2
              id={titleId}
              className="mt-1 font-serif text-2xl font-bold text-[#241309]"
            >
              {editingReviewId ? "Edit Your Review" : "Share Your Experience"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review dialog"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#4E433A] transition hover:bg-[#FCEBD8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94F04]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {loading && (
            <div className="flex flex-col items-center justify-center py-8 text-center text-sm text-[#4E433A]">
              <Loader2 className="h-6 w-6 motion-safe:animate-spin text-[#D94F04]" aria-hidden="true" />
              <p className="mt-2">Loading your eligible orders…</p>
            </div>
          )}

          {!loading && loadError && (
            <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-900">
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => void loadData()}
                className="mt-3 inline-flex min-h-[38px] items-center rounded-full border border-rose-300 bg-white px-4 text-xs font-bold text-rose-800 hover:bg-rose-100"
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !loadError && confirmation && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
              <p>{confirmation.message}</p>
            </div>
          )}

          {!loading && !loadError && showForm && (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {!editingReviewId && (
                <div>
                  <label
                    htmlFor={orderSelectId}
                    className="block text-xs font-bold uppercase tracking-[0.12em] text-[#4E433A]"
                  >
                    Select a Completed Order
                  </label>
                  <select
                    id={orderSelectId}
                    value={selectedOrderId}
                    onChange={(e) => setSelectedOrderId(e.target.value)}
                    className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D4C2B0] bg-white px-3.5 text-sm text-[#241309] outline-none focus:border-[#D94F04] focus:ring-2 focus:ring-[#D94F04]/15"
                  >
                    {eligibleOrders.map((order) => {
                      const dateLabel = new Date(
                        order.completedAt || order.createdAt
                      ).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      });
                      return (
                        <option key={order.orderId} value={order.orderId}>
                          {order.branchName} · ₹{order.totalInr} · {dateLabel}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div>
                <span
                  id={ratingLabelId}
                  className="block text-xs font-bold uppercase tracking-[0.12em] text-[#4E433A]"
                >
                  Your Rating
                </span>
                <div className="mt-1">
                  <InteractiveStars
                    value={rating}
                    onChange={setRating}
                    labelId={ratingLabelId}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={commentId}
                    className="text-xs font-bold uppercase tracking-[0.12em] text-[#4E433A]"
                  >
                    Your Review (Optional)
                  </label>
                  <span className="text-[11px] font-medium text-[#6B5A50] tabular-nums">
                    {comment.length}/{MAX_COMMENT}
                  </span>
                </div>
                <textarea
                  id={commentId}
                  rows={4}
                  maxLength={MAX_COMMENT}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Tell other guests about the food, taste, and service…"
                  className="mt-1.5 w-full resize-none rounded-xl border border-[#D4C2B0] bg-white px-3.5 py-2.5 text-sm text-[#241309] outline-none placeholder:text-[#8A796D] focus:border-[#D94F04] focus:ring-2 focus:ring-[#D94F04]/15"
                />
              </div>

              {formError && (
                <p role="alert" className="text-sm font-medium text-rose-700">
                  {formError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-6 text-sm font-bold text-white shadow-xs transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitting && (
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                  )}
                  {editingReviewId ? "Save Changes" : "Submit Review"}
                </button>
                {editingReviewId && (
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#D4C2B0] bg-white px-5 text-sm font-semibold text-[#241309] hover:border-[#D94F04]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}

          {!loading && !loadError && !showForm && (
            <div className="rounded-2xl border border-[#EFE1D2] bg-[#FDF7EE] px-5 py-6 text-center">
              <p className="font-serif text-lg font-bold text-[#241309]">
                No completed orders waiting for a review
              </p>
              <p className="mt-1.5 text-sm text-[#4E433A]">
                Once your order is delivered, picked up, or paid, you&apos;ll be able to share your feedback here.
              </p>
              <Link
                href="/menu"
                onClick={onClose}
                className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#D94F04] px-6 text-sm font-bold text-white hover:bg-[#BF4B0E]"
              >
                Explore Menu
              </Link>
            </div>
          )}

          {/* Customer's own submitted reviews */}
          {!loading && !loadError && ownReviews.length > 0 && (
            <div className="border-t border-[#EFE1D2] pt-5">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#5C4B40]">
                Your Submitted Reviews
              </h3>
              <ul className="mt-3 space-y-3">
                {ownReviews.map((review) => {
                  const badge = getModerationLabel(review.moderationStatus);
                  return (
                    <li
                      key={review.id}
                      className="rounded-xl border border-[#EFE1D2] bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`h-3.5 w-3.5 ${
                                n <= review.rating
                                  ? "fill-[#F59E0B] text-[#F59E0B]"
                                  : "text-[#E6CEB4]"
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.toneClass}`}>
                          {badge.label}
                        </span>
                      </div>
                      {review.comment && (
                        <p className="mt-2 text-sm text-[#241309]">{review.comment}</p>
                      )}
                      {review.canEdit && (
                        <div className="mt-2.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => startEdit(review)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#D94F04] hover:underline"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit review
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
