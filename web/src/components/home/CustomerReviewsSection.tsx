"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MessageSquareHeart,
  Pencil,
  RefreshCw,
  Star,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { ReviewSubmissionModal } from "@/components/home/ReviewSubmissionModal";
import { getPublicApiBase } from "@/lib/env";
import { WEB_CACHE_TTLS } from "@/lib/cacheConfig";
import { getTtlCacheEntry, loadWithTtlCache } from "@/lib/ttlCache";
import {
  formatRelativeReviewDate,
  getDistributionPercentage,
  getReviewerInitials,
  resolveReviewsViewState,
  type PublicReview,
  type PublicReviewsPayload,
  type ReviewsFetchResult,
} from "@/lib/reviewsCore";

const HOMEPAGE_REVIEWS_CACHE_KEY = "reviews:12";

function StarDisplay({ rating }: { rating: number }) {
  const safe = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <div
      className="inline-flex items-center gap-0.5"
      aria-label={`${safe} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-4 w-4 ${
            n <= safe
              ? "fill-[#F59E0B] text-[#F59E0B]"
              : "text-[#E2D4C4]"
          }`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

function ReviewCard({ review }: { review: PublicReview }) {
  const initials = getReviewerInitials(review.reviewerName);
  const relativeDate = formatRelativeReviewDate(review.createdAt);

  return (
    <article className="flex h-full flex-col justify-between rounded-[20px] border border-[#EFE1D2] bg-[#FFFCF8] p-5 shadow-[0_8px_24px_rgba(36,19,9,0.05)] sm:p-6">
      <div>
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FCEBD8] text-sm font-bold text-[#9A4010]"
          >
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold text-[#241309]">
              {review.reviewerName}
            </p>
            {review.verifiedOrder && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#15803d]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Verified Customer
              </p>
            )}
          </div>
        </div>

        <div className="mt-3.5">
          <StarDisplay rating={review.rating} />
        </div>

        {review.comment && (
          <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#2C221B] break-words">
            {review.comment}
          </p>
        )}
      </div>

      {relativeDate && (
        <p className="mt-4 text-xs font-medium text-[#6B5A50]">
          {relativeDate}
        </p>
      )}
    </article>
  );
}

function ReviewsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading customer reviews"
      className="mx-auto max-w-[1280px]"
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[20px] border border-[#EFE1D2] bg-[#FFFCF8] p-6 motion-safe:animate-pulse">
          <div className="h-10 w-24 rounded-lg bg-[#EDE0D1]" />
          <div className="mt-2 h-3.5 w-32 rounded bg-[#EDE0D1]" />
          <div className="mt-5 space-y-2.5">
            {[1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="h-2.5 w-full rounded-full bg-[#EDE0D1]" />
            ))}
          </div>
        </div>
        {[1, 2, 3].map((card) => (
          <div
            key={card}
            className="hidden rounded-[20px] border border-[#EFE1D2] bg-[#FFFCF8] p-6 motion-safe:animate-pulse md:block"
          >
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-[#EDE0D1]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-28 rounded bg-[#EDE0D1]" />
                <div className="h-3 w-20 rounded bg-[#EDE0D1]" />
              </div>
            </div>
            <div className="mt-4 h-4 w-24 rounded bg-[#EDE0D1]" />
            <div className="mt-3 space-y-2">
              <div className="h-3 w-full rounded bg-[#EDE0D1]" />
              <div className="h-3 w-5/6 rounded bg-[#EDE0D1]" />
              <div className="h-3 w-2/3 rounded bg-[#EDE0D1]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CustomerReviewsSection({
  initialResult,
  deferred = false,
}: {
  initialResult?: ReviewsFetchResult;
  /** When true, loads reviews on demand when scrolled near view using a TTL cache. */
  deferred?: boolean;
}) {
  const router = useRouter();
  const { customer, loading: authLoading } = useCustomerAuth();
  const sectionRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const hasTriggeredRef = useRef(false);

  const [payload, setPayload] = useState<PublicReviewsPayload | null>(
    initialResult && initialResult.ok ? initialResult.data : null
  );
  const [error, setError] = useState<string | null>(
    initialResult && !initialResult.ok ? initialResult.error : null
  );
  const [loading, setLoading] = useState<boolean>(deferred && !initialResult);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const fetchReviews = useCallback(async ({ force = false }: { force?: boolean } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const result = await loadWithTtlCache<PublicReviewsPayload>({
        key: HOMEPAGE_REVIEWS_CACHE_KEY,
        ttlMs: WEB_CACHE_TTLS.reviewsTtlMs,
        force,
        fetcher: async () => {
          const res = await fetch(`${getPublicApiBase()}/reviews?limit=12`, {
            cache: "no-store",
            signal: AbortSignal.timeout(WEB_CACHE_TTLS.apiRequestTimeoutMs),
          });
          if (!res.ok) throw new Error("REVIEWS_FETCH_FAILED");
          return (await res.json()) as PublicReviewsPayload;
        },
      });
      setPayload(result.value);
      setActiveIndex(0);
    } catch {
      setError("We couldn't load customer reviews right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!deferred || initialResult) return;

    const cached = getTtlCacheEntry<PublicReviewsPayload>(HOMEPAGE_REVIEWS_CACHE_KEY);
    if (cached) {
      hasTriggeredRef.current = true;
      setPayload(cached.value);
      setLoading(false);
      return;
    }

    const trigger = () => {
      if (hasTriggeredRef.current) return;
      hasTriggeredRef.current = true;
      void fetchReviews();
    };

    // Load immediately when user navigated directly to reviews / writeReview flow
    if (
      window.location.hash === "#customer-reviews" ||
      new URLSearchParams(window.location.search).get("writeReview") === "1" ||
      typeof IntersectionObserver === "undefined" ||
      !sectionRef.current
    ) {
      trigger();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          trigger();
        }
      },
      { rootMargin: "300px 0px" }
    );
    observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, [deferred, fetchReviews, initialResult]);

  // Re-open the review modal automatically after returning from sign-in
  useEffect(() => {
    if (authLoading || !customer) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("writeReview") === "1") {
      setModalOpen(true);
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete("writeReview");
      window.history.replaceState({}, "", nextUrl.pathname + nextUrl.search + nextUrl.hash);
    }
  }, [authLoading, customer]);

  const handleShareClick = () => {
    if (!customer) {
      router.push("/login?next=" + encodeURIComponent("/?writeReview=1#customer-reviews"));
      return;
    }
    setModalOpen(true);
  };

  const viewState = resolveReviewsViewState({ loading, error, payload });
  const reviews = payload?.reviews ?? [];
  const summary = payload?.summary ?? {
    averageRating: null,
    totalReviews: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };

  const scrollToCard = (index: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const bounded = Math.max(0, Math.min(reviews.length - 1, index));
    const cards = rail.querySelectorAll<HTMLElement>("[data-review-card]");
    const target = cards[bounded];
    if (target) {
      rail.scrollTo({
        left: target.offsetLeft - rail.offsetLeft,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
      setActiveIndex(bounded);
    }
  };

  const handleRailKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollToCard(activeIndex + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollToCard(activeIndex - 1);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="customer-reviews"
      aria-labelledby="customer-reviews-heading"
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto none auto 520px" }}
      className="relative scroll-mt-[74px] overflow-x-clip bg-[#A73B0B] pt-12 pb-20 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28"
    >
      {/* Full-bleed user-supplied textured terracotta background with bottom cream wave */}
      <Image
        src="/images/reviews-bg.webp"
        alt=""
        fill
        sizes="100vw"
        aria-hidden="true"
        className="pointer-events-none select-none object-cover object-bottom"
      />

      <div className="relative z-10 mx-auto max-w-[1360px] px-5 sm:px-8 lg:px-12">
        {/* Eyebrow */}
        <div className="text-center">
          <div className="inline-flex items-center gap-3">
            <span className="h-[1.5px] w-10 bg-[#F7C699]/80 sm:w-12" aria-hidden="true" />
            <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#FFF3E6] sm:text-xs">
              Customer Reviews
            </span>
            <span className="h-[1.5px] w-10 bg-[#F7C699]/80 sm:w-12" aria-hidden="true" />
            {deferred && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void fetchReviews({ force: true })}
                aria-label="Refresh customer reviews"
                title="Refresh customer reviews"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/35 bg-white/10 text-[#FFF3E6] transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {viewState === "multiple" && (
            <>
              <h2
                id="customer-reviews-heading"
                className="mt-3 font-serif text-[clamp(2rem,1.25rem+2.5vw,3.1rem)] font-bold leading-[1.08] tracking-[-0.015em] text-white"
              >
                Loved by <span className="text-[#FFD6A5]">Our Guests</span>
              </h2>
              <p className="mx-auto mt-2.5 max-w-lg text-[15px] leading-relaxed text-[#FBE8D6]">
                Here&apos;s what our customers have to say about their MFC dining experience.
              </p>
            </>
          )}

          {viewState !== "multiple" && (
            <h2 id="customer-reviews-heading" className="sr-only">
              Customer Reviews
            </h2>
          )}
        </div>

        {/* State Content */}
        <div className="mt-8 sm:mt-10">
          {/* 1. LOADING STATE */}
          {viewState === "loading" && <ReviewsSkeleton />}

          {/* 2. API FAILURE STATE (never treated as zero reviews!) */}
          {viewState === "error" && (
            <div
              role="alert"
              className="mx-auto flex max-w-lg flex-col items-center rounded-[22px] border border-[#EED7C4] bg-[#FFFCF8] px-6 py-8 text-center"
            >
              <AlertCircle className="h-7 w-7 text-[#C6470E]" aria-hidden="true" />
              <p className="mt-3 text-[15px] font-semibold text-[#241309]">
                {error || "We couldn't load customer reviews right now."}
              </p>
              <p className="mt-1 text-xs text-[#5C4B40]">
                Please try again in a moment.
              </p>
              <button
                type="button"
                onClick={() => void fetchReviews({ force: true })}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#D94F04] bg-white px-5 text-sm font-bold text-[#D94F04] transition hover:bg-[#FCEBD8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94F04]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {/* 3. EMPTY STATE (zero reviews — NO ratings, NO stars, NO fake counts!) */}
          {viewState === "empty" && (
            <div className="mx-auto max-w-xl rounded-[24px] border border-[#EFE1D2] bg-[#FFFCF8] px-6 py-9 text-center shadow-[0_8px_24px_rgba(36,19,9,0.04)] sm:px-10 sm:py-11">
              <span
                aria-hidden="true"
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FCEBD8] text-[#D94F04]"
              >
                <MessageSquareHeart className="h-7 w-7" strokeWidth={1.8} />
              </span>

              <h3 className="mt-4 font-serif text-[clamp(1.65rem,1.2rem+1.6vw,2.25rem)] font-bold leading-tight text-[#241309]">
                Your Experience Matters
              </h3>

              <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-[#4E433A]">
                We&apos;re looking forward to hearing about your experience at MFC.
              </p>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={handleShareClick}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-7 text-sm font-bold text-white shadow-[0_8px_20px_rgba(184,59,11,0.24)] transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94F04]"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Share Your Experience
                </button>
              </div>

              <p className="mt-5 text-xs font-medium text-[#6B5A50]">
                Customer reviews will appear here when they become available.
              </p>
            </div>
          )}

          {/* 4. FEW REVIEWS (1–2 reviews — NO aggregate stats box, NO filler cards!) */}
          {viewState === "few" && (
            <div className="mx-auto max-w-3xl">
              <div
                className={
                  reviews.length === 1
                    ? "mx-auto max-w-md"
                    : "no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0"
                }
              >
                {reviews.map((review) => (
                  <div
                    key={review.id}
                    className={
                      reviews.length === 1
                        ? "w-full"
                        : "w-[86%] max-w-[340px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                    }
                  >
                    <ReviewCard review={review} />
                  </div>
                ))}
              </div>

              <div className="mt-7 flex justify-center">
                <button
                  type="button"
                  onClick={handleShareClick}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#F7DEC6] bg-[#FFFCF8] px-7 text-sm font-bold text-[#B83B0B] shadow-[0_8px_20px_rgba(36,19,9,0.16)] transition hover:bg-[#FFF2E4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Share Your Experience
                </button>
              </div>
            </div>
          )}

          {/* 5. MULTIPLE REVIEWS (3+ reviews — real backend stats + accessible carousel) */}
          {viewState === "multiple" && (
            <div>
              <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12 lg:gap-6">
                {/* Real Backend Aggregate Rating Summary */}
                <div className="rounded-[22px] border border-[#EFE1D2] bg-[#FFFCF8] p-6 shadow-[0_8px_24px_rgba(36,19,9,0.05)] lg:col-span-3">
                  <div className="flex items-center gap-2">
                    <span className="font-serif text-[46px] font-bold leading-none text-[#241309] tabular-nums">
                      {summary.averageRating !== null
                        ? summary.averageRating.toFixed(1)
                        : "—"}
                    </span>
                    <Star
                      className="h-8 w-8 fill-[#F59E0B] text-[#F59E0B]"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-[#4E433A]">
                    from {summary.totalReviews}{" "}
                    {summary.totalReviews === 1 ? "review" : "reviews"}
                  </p>

                  <div className="mt-5 space-y-2.5">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const pct = getDistributionPercentage(summary, star);
                      return (
                        <div key={star} className="flex items-center gap-2.5 text-xs">
                          <span className="inline-flex w-7 shrink-0 items-center gap-0.5 font-bold text-[#241309] tabular-nums">
                            {star}
                            <Star
                              className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]"
                              aria-hidden="true"
                            />
                          </span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFE3D7]">
                            <div
                              className="h-full rounded-full bg-[#D95B16]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-9 shrink-0 text-right font-medium text-[#4E433A] tabular-nums">
                            {pct}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Accessible Swipeable Review Carousel */}
                <div className="relative min-w-0 lg:col-span-9">
                  <div
                    ref={railRef}
                    tabIndex={0}
                    role="region"
                    aria-label="Customer review cards"
                    onKeyDown={handleRailKeyDown}
                    onScroll={() => {
                      const rail = railRef.current;
                      if (!rail) return;
                      const cards = Array.from(
                        rail.querySelectorAll<HTMLElement>("[data-review-card]")
                      );
                      let closest = 0;
                      let minDist = Infinity;
                      cards.forEach((card, idx) => {
                        const dist = Math.abs(
                          card.offsetLeft - rail.offsetLeft - rail.scrollLeft
                        );
                        if (dist < minDist) {
                          minDist = dist;
                          closest = idx;
                        }
                      });
                      setActiveIndex(closest);
                    }}
                    className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D94F04]"
                  >
                    {reviews.map((review) => (
                      <div
                        key={review.id}
                        data-review-card
                        className="w-[86%] max-w-[320px] shrink-0 snap-start sm:w-[46%] sm:max-w-none lg:w-[calc(33.333%-11px)]"
                      >
                        <ReviewCard review={review} />
                      </div>
                    ))}
                  </div>

                  {/* Carousel Controls */}
                  {reviews.length > 3 && (
                    <div className="mt-4 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => scrollToCard(activeIndex - 1)}
                        disabled={activeIndex === 0}
                        aria-label="Previous review"
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-[#FFFCF8] text-[#241309] shadow-xs transition hover:bg-[#FFF2E4] disabled:opacity-45"
                      >
                        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                      </button>

                      <div className="flex items-center gap-1.5" aria-hidden="true">
                        {reviews.slice(0, Math.min(reviews.length, 6)).map((r, idx) => (
                          <span
                            key={r.id}
                            className={`h-2 rounded-full transition-all ${
                              idx === activeIndex
                                ? "w-5 bg-[#FFF3E6]"
                                : "w-2 bg-white/45"
                            }`}
                          />
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => scrollToCard(activeIndex + 1)}
                        disabled={activeIndex >= reviews.length - 1}
                        aria-label="Next review"
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-[#FFFCF8] text-[#B83B0B] shadow-xs transition hover:bg-[#FFF2E4] disabled:opacity-45"
                      >
                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={handleShareClick}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#F7DEC6] bg-[#FFFCF8] px-7 text-sm font-bold text-[#B83B0B] shadow-[0_8px_20px_rgba(36,19,9,0.16)] transition hover:bg-[#FFF2E4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Share Your Experience
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ReviewSubmissionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onPublicRefreshNeeded={() => void fetchReviews({ force: true })}
      />
    </section>
  );
}
