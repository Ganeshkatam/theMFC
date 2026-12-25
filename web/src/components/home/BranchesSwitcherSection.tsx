import React from "react";
import Link from "next/link";
import { ArrowRight, MapPin, MessageSquareQuote, ShoppingBag, Star, Store, Utensils } from "lucide-react";
import type { Branch } from "@/lib/types";

export interface PublicReview {
  id: string;
  reviewerName: string;
  rating: number;
  comment: string | null;
  verifiedOrder: boolean;
  createdAt: string;
}

export interface PublicReviewsPayload {
  summary: {
    averageRating: number | null;
    totalReviews: number;
    distribution: Record<string, number>;
  };
  reviews: PublicReview[];
}

function StarRow({ rating }: { rating: number }) {
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-3.5 w-3.5 ${
            n <= Math.round(rating)
              ? "fill-[#D95B16] text-[#D95B16]"
              : "text-[#E6CEB4]"
          }`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export function BranchesSwitcherSection({
  branches,
  reviewsData,
}: {
  branches: Branch[];
  reviewsData?: PublicReviewsPayload | null;
}) {
  if (!branches || branches.length === 0) return null;

  const summary = reviewsData?.summary ?? {
    averageRating: null,
    totalReviews: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };
  const reviews = reviewsData?.reviews ?? [];

  return (
    <section
      id="branches-panel"
      aria-label="Customer Reviews and Our Branches"
      className="relative scroll-mt-[74px] overflow-hidden bg-[radial-gradient(circle_at_50%_20%,#FFFDF9_0%,#FDF5EA_62%,#F8E9D6_100%)] py-11 sm:py-16 lg:py-20"
    >
      <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        {/* Part A: Real Verified Customer Ratings & Reviews */}
        <div className="mb-11 sm:mb-16">
          <div className="mx-auto max-w-2xl text-center">
            <div className="inline-flex items-center gap-2">
              <MessageSquareQuote className="h-4 w-4 text-[#D95B16]" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
                Verified Customer Feedback
              </span>
            </div>
            <h2 className="mt-2 font-serif text-3xl font-bold tracking-tight text-charcoal sm:text-4xl">
              Customer Ratings &amp; Reviews
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Live Aggregate Rating Card */}
            <div className="rounded-2xl border border-[#E6CEB4] bg-[#FFFBF5] p-6 shadow-[0_8px_24px_rgba(24,24,27,0.05)] lg:col-span-4">
              {summary.totalReviews > 0 && summary.averageRating !== null ? (
                <>
                  <div className="flex items-end gap-3">
                    <span className="font-serif text-5xl font-bold text-charcoal tabular-nums">
                      {summary.averageRating.toFixed(1)}
                    </span>
                    <div className="pb-1.5">
                      <StarRow rating={summary.averageRating} />
                      <p className="mt-1 text-xs font-medium text-[#5C4940]">
                        Based on {summary.totalReviews} verified{" "}
                        {summary.totalReviews === 1 ? "order" : "orders"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 space-y-2">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = Number(summary.distribution[String(star)] ?? 0);
                      const pct =
                        summary.totalReviews > 0
                          ? Math.round((count / summary.totalReviews) * 100)
                          : 0;
                      return (
                        <div key={star} className="flex items-center gap-2.5 text-xs">
                          <span className="w-7 font-semibold text-[#2A1810] tabular-nums">
                            {star}★
                          </span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFE3D7]">
                            <div
                              className="h-full rounded-full bg-[#D95B16]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-7 text-right text-[#5C4940] tabular-nums">
                            {count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="flex h-full flex-col justify-center">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#D95B16]">
                    Public Ratings
                  </p>
                  <p className="mt-2 font-serif text-2xl font-bold text-charcoal">
                    3.9K Google (4.0★) · 3K Swiggy (4.0★)
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#5C4940]">
                    Verified in-app order reviews appear here automatically once guests rate their delivered, picked-up, or paid orders.
                  </p>
                </div>
              )}
            </div>

            {/* Verified Review Cards or Honest Empty State */}
            <div className="lg:col-span-8">
              {reviews.length > 0 ? (
                <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0">
                  {reviews.slice(0, 4).map((rev) => (
                    <article
                      key={rev.id}
                      className="flex w-[84%] max-w-[320px] shrink-0 snap-start flex-col justify-between rounded-2xl border border-[#E6CEB4] bg-white p-5 shadow-[0_6px_20px_rgba(24,24,27,0.04)] sm:w-auto sm:max-w-none"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <StarRow rating={rev.rating} />
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800">
                            Verified Order
                          </span>
                        </div>
                        {rev.comment && (
                          <p className="mt-3 text-sm leading-relaxed text-[#2A1810]">
                            &ldquo;{rev.comment}&rdquo;
                          </p>
                        )}
                      </div>
                      <div className="mt-4 flex items-center justify-between text-xs text-[#5C4940]">
                        <span className="font-semibold text-[#2A1810]">
                          {rev.reviewerName}
                        </span>
                        <span>
                          {new Date(rev.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="flex h-full min-h-[168px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#DFC4A6] bg-[#FFFBF5]/70 px-6 py-8 text-center">
                  <StarRow rating={5} />
                  <p className="mt-3 font-serif text-xl font-bold text-[#2A1810]">
                    Be the first to rate your MFC order
                  </p>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#5C4940]">
                    Every review displayed here comes directly from a verified completed order — never fabricated quotes.
                  </p>
                  <Link
                    href="/menu"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#D95B16] px-5 py-2 text-xs font-bold text-white hover:bg-[#BF4B0E]"
                  >
                    Order Now
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Part B: V1 Participating Branches (2 outlets) */}
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex flex-col items-center">
            <Store
              className="h-6 w-6 text-[#D95B16]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="mt-1.5 flex items-center gap-3">
              <span
                className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14"
                aria-hidden="true"
              />
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
                Our Branches
              </span>
              <span
                className="h-[1px] w-10 bg-[#D99B62]/65 sm:w-14"
                aria-hidden="true"
              />
            </div>
          </div>

          <h2 className="mt-3.5 font-serif text-[34px] font-bold leading-[1.1] tracking-[-0.015em] text-charcoal sm:text-[44px] lg:text-[50px]">
            Our Outlets Across{" "}
            <span className="italic text-[#D95B16]">the City</span>
          </h2>

          <p className="mx-auto mt-3.5 max-w-xl text-[14.5px] leading-relaxed text-[#3D2E27] sm:text-[16px]">
            Visit either of our MFC restaurant outlets for freshly prepared
            biryanis, curries, grills and family dining.
          </p>
        </div>

        <div className="no-scrollbar mx-auto mt-8 flex max-w-5xl snap-x snap-mandatory gap-3.5 overflow-x-auto overscroll-x-contain pb-1 sm:mt-10 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:pb-0">
          {branches.map((branch) => {
            const hasDineIn = branch.floors.some((f) =>
              /restaurant|food court|dining/i.test(f)
            );
            const photoSrc = branch.imageUrl || "/images/experience-dining.webp";

            return (
              <Link
                key={branch.id}
                href={`/branches/${branch.slug}`}
                className="group flex w-[85%] max-w-[350px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-[#E6CEB4] bg-[#FFFBF5] shadow-[0_8px_24px_rgba(24,24,27,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D95B16]/55 hover:shadow-[0_12px_30px_rgba(24,24,27,0.09)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron md:w-auto md:max-w-none"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F2E4D5]">
                  <img
                    src={photoSrc}
                    alt={`${branch.name} outlet`}
                    loading="lazy"
                    className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                  />
                  {branch.liveStatus && (
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#2A1810] shadow-xs">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          branch.liveStatus.isOpen ? "bg-leaf" : "bg-[#D95B16]"
                        }`}
                      />
                      {branch.liveStatus.label}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 items-start justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <div className="flex items-start gap-2">
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#D95B16]"
                        aria-hidden="true"
                      />
                      <h3 className="font-serif text-lg font-bold leading-snug text-[#2A1810]">
                        {branch.shortName}
                      </h3>
                    </div>
                    <p className="mt-1 line-clamp-2 pl-6 text-xs leading-relaxed text-[#5C4940]">
                      {branch.address} — PIN {branch.pin}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col gap-1.5">
                    {hasDineIn && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FCE7D2]/85 px-2.5 py-1 text-[11px] font-semibold text-charcoal">
                        <Utensils
                          className="h-3 w-3 text-[#D95B16]"
                          aria-hidden="true"
                        />
                        Dine-In
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FCE7D2]/85 px-2.5 py-1 text-[11px] font-semibold text-charcoal">
                      <ShoppingBag
                        className="h-3 w-3 text-[#D95B16]"
                        aria-hidden="true"
                      />
                      Takeaway
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="mt-9 flex justify-center">
          <Link
            href="/branches"
            className="inline-flex items-center gap-2 rounded-full bg-[#D95B16] px-7 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BF4B0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            <span>View All Branches</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
