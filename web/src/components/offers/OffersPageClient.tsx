"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  Copy,
  Flame,
  Info,
  Layers,
  Percent,
  RefreshCw,
  Tag,
  TicketPercent,
  UserCheck,
  Users,
} from "lucide-react";
import { getPublicApiBase } from "@/lib/env";
import { useToast } from "@/components/feedback/ToastProvider";
import {
  filterActiveEligibleOffers,
  filterOffersByDiscovery,
  formatOfferDiscountBadge,
  formatOfferValidity,
  getAvailableOfferFilters,
  isOfferFilterKey,
  isOfferSortKey,
  OFFER_FILTER_LABELS,
  OFFER_SORT_LABELS,
  resolveOfferHref,
  resolveOfferImage,
  resolveOfferTag,
  sortOffersForDiscovery,
  type OfferFilterKey,
  type OfferLike,
  type OfferMediaCandidate,
  type OfferSortKey,
} from "@/lib/offersShowcaseCore";
import type { PublicOffer } from "@/lib/types";

export type OffersFetchResult =
  | { ok: true; offers: PublicOffer[] }
  | { ok: false; error: string };

interface CategoryLabel {
  id: string;
  label: string;
  imageUrl?: string | null;
}

const FILTER_ICONS: Record<OfferFilterKey, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  all: Tag,
  combo: Layers,
  flat: Percent,
  percentage: TicketPercent,
};

function tagStyle(tone: ReturnType<typeof resolveOfferTag>["tone"]) {
  switch (tone) {
    case "new_customer":
      return {
        classes: "bg-[#ECF7DF] text-[#2F6A19] border-[#D8EBBF]",
        Icon: UserCheck,
      };
    case "member":
      return {
        classes: "bg-[#EEF2FF] text-[#3730A3] border-[#DCE2FA]",
        Icon: Users,
      };
    case "combo":
      return {
        classes: "bg-[#FDF0D5] text-[#8A4A06] border-[#F3DBAC]",
        Icon: Layers,
      };
    case "limited":
      return {
        classes: "bg-[#FCEAE2] text-[#A8380F] border-[#F6D2C2]",
        Icon: Flame,
      };
    default:
      return {
        classes: "bg-[#FFF1E1] text-[#A8380F] border-[#F2D5B8]",
        Icon: TicketPercent,
      };
  }
}

function OffersSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading active offers"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
    >
      {[1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="rounded-[22px] border border-[#EFE1D2] bg-[#FFFCF8] p-6 motion-safe:animate-pulse"
        >
          <div className="h-6 w-28 rounded-full bg-[#EFE0D0]" />
          <div className="mt-4 h-7 w-40 rounded-lg bg-[#EFE0D0]" />
          <div className="mt-2 h-4 w-52 rounded bg-[#EFE0D0]" />
          <div className="mt-5 h-11 w-full rounded-xl bg-[#EFE0D0]" />
          <div className="mt-5 flex items-center justify-between border-t border-[#F0E4D8] pt-4">
            <div className="h-4 w-28 rounded bg-[#EFE0D0]" />
            <div className="h-9 w-24 rounded-full bg-[#EFE0D0]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function OffersPageClient({
  initialResult,
  categories,
  menuItems,
}: {
  initialResult: OffersFetchResult;
  categories: CategoryLabel[];
  menuItems: OfferMediaCandidate[];
}) {
  const toast = useToast();
  const [rawOffers, setRawOffers] = useState<PublicOffer[]>(
    initialResult.ok ? initialResult.offers : []
  );
  const [error, setError] = useState<string | null>(
    initialResult.ok ? null : initialResult.error
  );
  const [loading, setLoading] = useState(false);

  const [filter, setFilter] = useState<OfferFilterKey>("all");
  const [sort, setSort] = useState<OfferSortKey>("latest");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyErrorId, setCopyErrorId] = useState<string | null>(null);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.label);
    }
    return map;
  }, [categories]);

  // Read initial URL params & support browser back/forward navigation
  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const f = params.get("filter");
      const s = params.get("sort");
      setFilter(isOfferFilterKey(f) ? f : "all");
      setSort(isOfferSortKey(s) ? s : "latest");
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const updateUrlParams = useCallback((nextFilter: OfferFilterKey, nextSort: OfferSortKey) => {
    const url = new URL(window.location.href);
    if (nextFilter === "all") url.searchParams.delete("filter");
    else url.searchParams.set("filter", nextFilter);
    if (nextSort === "latest") url.searchParams.delete("sort");
    else url.searchParams.set("sort", nextSort);
    window.history.pushState({}, "", url.pathname + url.search + url.hash);
  }, []);

  const handleFilterChange = (next: OfferFilterKey) => {
    setFilter(next);
    updateUrlParams(next, sort);
  };

  const handleSortChange = (next: OfferSortKey) => {
    setSort(next);
    updateUrlParams(filter, next);
  };

  const reloadOffers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getPublicApiBase()}/offers`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setError("We couldn't load active offers right now.");
        return;
      }
      const data = (await res.json()) as { offers?: PublicOffer[] };
      setRawOffers(Array.isArray(data.offers) ? data.offers : []);
    } catch {
      setError("We couldn't load active offers right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  const activeOffers = useMemo(
    () =>
      filterActiveEligibleOffers(rawOffers, {
        bannerOnly: false,
      }) as PublicOffer[],
    [rawOffers]
  );

  const availableFilters = useMemo(
    () => getAvailableOfferFilters(activeOffers),
    [activeOffers]
  );

  const visibleOffers = useMemo(() => {
    const filtered = filterOffersByDiscovery(activeOffers, filter);
    return sortOffersForDiscovery(filtered, sort) as PublicOffer[];
  }, [activeOffers, filter, sort]);

  const handleCopyCoupon = async (offer: PublicOffer) => {
    const code = offer.couponCode?.trim();
    if (!code) return;
    setCopyErrorId(null);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(code);
      setCopiedId(offer.id);
      toast.success(`Coupon ${code} copied — apply it in cart or checkout.`);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === offer.id ? null : cur));
      }, 2200);
    } catch {
      setCopiedId(null);
      setCopyErrorId(offer.id);
    }
  };

  return (
    <div className="min-h-[75vh] bg-[#FDF7EE] text-[#241309]">
      {/* Dark Burnt-Orange Editorial Hero */}
      <section
        aria-labelledby="offers-hero-heading"
        className="relative bg-[linear-gradient(105deg,#2A0F04_0%,#5B1F06_52%,#9B3D0E_100%)]"
      >
        <div className="mx-auto max-w-[1360px] px-5 pt-6 pb-5 sm:px-8 sm:pt-7 sm:pb-6 lg:px-12 lg:pt-8 lg:pb-6">
          <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-12 md:items-center">
            <div className="md:col-span-7 md:-mt-3 lg:col-span-7 lg:-mt-4">
              <h1
                id="offers-hero-heading"
                className="font-serif text-[clamp(2rem,1.25rem+2.8vw,3.35rem)] font-bold leading-[1.08] tracking-[-0.02em] text-white"
              >
                Offers &amp; <span className="text-[#F59142]">Promotions</span>
              </h1>
              <p className="mt-2.5 max-w-lg text-[15px] leading-relaxed text-[#F3E2D2] sm:text-[16.5px]">
                Active deals, combos and limited-time savings from Manikanta Food Court.
                Discounts are verified automatically when you check out.
              </p>
            </div>

            {/* Single approved MFC food photograph — full uncropped asset */}
            <div className="hidden justify-end md:col-span-5 md:flex lg:col-span-5">
              <Image
                src="/images/auth/verify-biryani.webp"
                alt="Hyderabadi chicken dum biryani at Manikanta Food Court"
                width={450}
                height={301}
                priority
                sizes="(max-width: 767px) 0vw, 340px"
                className="h-auto w-full max-w-[290px] object-contain drop-shadow-[0_18px_32px_rgba(12,5,2,0.55)] lg:max-w-[320px]"
              />
            </div>
          </div>

          {/* Discovery Controls integrated inside the Hero bottom bar */}
          {!error && activeOffers.length > 0 && (
            <div className="relative z-20 mt-4 flex flex-col gap-3.5 border-t border-white/15 pt-4 md:flex-row md:items-center md:justify-between">
              <div
                role="group"
                aria-label="Filter offers"
                className="no-scrollbar flex items-center gap-2 overflow-x-auto overscroll-x-contain pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0"
              >
                {availableFilters.map((key) => {
                  const Icon = FILTER_ICONS[key];
                  const isActive = filter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleFilterChange(key)}
                      className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-4 sm:text-[13.5px] ${
                        isActive
                          ? "border-[#F59142] bg-[#E0530D] text-white shadow-[0_6px_16px_rgba(12,5,2,0.28)]"
                          : "border-white/25 bg-white/10 text-[#FFF8F0] backdrop-blur-xs hover:border-white/50 hover:bg-white/20"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                      <span>{OFFER_FILTER_LABELS[key]}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 self-start md:self-auto">
                <label
                  htmlFor="offers-sort"
                  className="shrink-0 text-xs font-bold uppercase tracking-[0.1em] text-[#F3E2D2]"
                >
                  Sort by
                </label>
                <CustomDropdown
                  id="offers-sort"
                  variant="pill"
                  align="right"
                  ariaLabel="Sort offers"
                  value={sort}
                  onChange={(val) => {
                    if (isOfferSortKey(val)) handleSortChange(val);
                  }}
                  options={(Object.keys(OFFER_SORT_LABELS) as OfferSortKey[]).map(
                    (key) => ({
                      value: key,
                      label: OFFER_SORT_LABELS[key],
                    })
                  )}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-[1360px] px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
        {/* Loading State */}
        {loading && <OffersSkeleton />}

        {/* API Failure State (distinct from zero offers!) */}
        {!loading && error && (
          <div
            role="alert"
            className="mx-auto flex max-w-lg flex-col items-center rounded-[24px] border border-[#EED7C4] bg-[#FFFCF8] px-6 py-10 text-center"
          >
            <AlertCircle className="h-8 w-8 text-[#C6470E]" aria-hidden="true" />
            <h2 className="mt-3 font-serif text-2xl font-bold text-[#241309]">
              Unable to load offers
            </h2>
            <p className="mt-1.5 text-sm text-[#4E433A]">
              {error} Please try again in a moment.
            </p>
            <button
              type="button"
              onClick={() => void reloadOffers()}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#C6470E] px-6 text-sm font-bold text-white transition hover:bg-[#A73B0B]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {/* Zero Active Offers Empty State */}
        {!loading && !error && activeOffers.length === 0 && (
          <div className="mx-auto flex max-w-xl flex-col items-center rounded-[24px] border border-[#EFE1D2] bg-[#FFFCF8] px-6 py-14 text-center shadow-[0_8px_24px_rgba(36,19,9,0.04)]">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FCEBD8] text-[#D94F04]">
              <TicketPercent className="h-7 w-7" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-serif text-2xl font-bold text-[#241309] sm:text-3xl">
              No active offers right now.
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#4E433A]">
              New promotions may become available later. In the meantime, explore our fresh restaurant menu.
            </p>
            <Link
              href="/menu"
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-7 text-sm font-bold text-white transition hover:brightness-105"
            >
              Explore Menu
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}

        {/* Filter-Specific Empty State */}
        {!loading && !error && activeOffers.length > 0 && visibleOffers.length === 0 && (
          <div className="mx-auto flex max-w-lg flex-col items-center rounded-[22px] border border-dashed border-[#DFCBB8] bg-[#FFFCF8] px-6 py-12 text-center">
            <TicketPercent className="h-7 w-7 text-[#D94F04]" aria-hidden="true" />
            <h2 className="mt-3 font-serif text-xl font-bold text-[#241309]">
              No matching offers
            </h2>
            <p className="mt-1.5 text-sm text-[#4E433A]">
              No active offers match the selected filter right now.
            </p>
            <button
              type="button"
              onClick={() => handleFilterChange("all")}
              className="mt-5 inline-flex min-h-[42px] items-center rounded-full border border-[#D94F04] bg-white px-5 text-sm font-bold text-[#C6470E] transition hover:bg-[#FCEBD8]"
            >
              Reset Filter
            </button>
          </div>
        )}

        {/* Offer Cards Grid */}
        {!loading && !error && visibleOffers.length > 0 && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleOffers.map((offer) => {
              const tag = resolveOfferTag(offer);
              const { classes: tagClasses, Icon: TagIcon } = tagStyle(tag.tone);
              const validity = formatOfferValidity(offer);
              const isCopied = copiedId === offer.id;
              const copyFailed = copyErrorId === offer.id;
              const matchedImage = resolveOfferImage(
                offer,
                menuItems,
                categories
              );

              const scopeLabel =
                offer.scope === "category" && Array.isArray(offer.categoryIds) && offer.categoryIds.length > 0
                  ? offer.categoryIds
                      .map((id) => categoryMap.get(id) || id)
                      .join(", ")
                  : offer.scope === "product" && Array.isArray(offer.productIds) && offer.productIds.length > 0
                    ? `Selected items (${offer.productIds.length})`
                    : null;

              const detailParts: string[] = [];
              if (offer.minOrderInr > 0) detailParts.push(`Min. order ₹${offer.minOrderInr}`);
              if (
                offer.discountType === "percentage" &&
                typeof offer.maxDiscountInr === "number" &&
                offer.maxDiscountInr > 0
              ) {
                detailParts.push(`Max. ₹${offer.maxDiscountInr} off`);
              }
              if (scopeLabel) detailParts.push(`On ${scopeLabel}`);

              return (
                <article
                  key={offer.id}
                  className="flex flex-col justify-between overflow-hidden rounded-[22px] border border-[#EEDCCB] bg-[#FFFCF8] p-5 shadow-[0_8px_24px_rgba(36,19,9,0.05)] transition hover:border-[#D99B62] sm:p-6"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${tagClasses}`}
                        >
                          <TagIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {tag.label}
                        </span>

                        <div className="mt-3.5 flex flex-wrap items-baseline gap-2">
                          <h2 className="font-serif text-[26px] font-bold leading-tight text-[#241309]">
                            {formatOfferDiscountBadge(offer)}
                          </h2>
                        </div>

                        <h3 className="mt-1 text-[16px] font-bold leading-snug text-[#241309]">
                          {offer.title}
                        </h3>

                        {offer.description && (
                          <p className="mt-1.5 text-[14px] leading-relaxed text-[#4E433A]">
                            {offer.description}
                          </p>
                        )}
                      </div>

                      {matchedImage && (
                        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[#EFE1D2] bg-[#FDF3E7]">
                          <img
                            src={matchedImage.src}
                            alt={matchedImage.alt}
                            loading="lazy"
                            className="h-full w-full object-cover object-center"
                          />
                        </div>
                      )}
                    </div>

                    {detailParts.length > 0 && (
                      <p className="mt-3 text-[12.5px] font-medium text-[#5C4B40]">
                        {detailParts.join(" · ")}
                      </p>
                    )}

                    {/* Coupon Code Copy Box (only if backend provides couponCode) */}
                    {offer.couponCode && (
                      <div className="mt-4">
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#D98249] bg-[#FFF4E8] px-3.5 py-2.5">
                          <span className="inline-flex min-w-0 items-center gap-2 font-mono text-[14px] font-bold tracking-wide text-[#9A360A]">
                            <TicketPercent className="h-4 w-4 shrink-0 text-[#D94F04]" aria-hidden="true" />
                            <span className="truncate">{offer.couponCode}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyCoupon(offer)}
                            aria-label={`Copy coupon code ${offer.couponCode}`}
                            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-bold text-[#241309] shadow-2xs transition hover:bg-[#FCEBD8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94F04]"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                                <span className="text-emerald-800">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 text-[#4E433A]" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <span role="status" aria-live="polite" className="sr-only">
                          {isCopied
                            ? `Coupon code ${offer.couponCode} copied. Apply it in cart or checkout.`
                            : copyFailed
                              ? `Unable to copy ${offer.couponCode}. Please select the code manually.`
                              : ""}
                        </span>
                        {copyFailed && (
                          <p className="mt-1 text-xs font-medium text-rose-700">
                            Couldn&apos;t access clipboard — please copy the code manually.
                          </p>
                        )}
                      </div>
                    )}

                    {!offer.couponCode && (
                      <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#F5EFE8] px-3 py-1 text-xs font-medium text-[#4E433A]">
                        Applied automatically at checkout when eligible
                      </p>
                    )}
                  </div>

                  {/* Card Footer: Validity + Actions */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE1D2] pt-4">
                    <div className="flex flex-col gap-0.5 text-xs text-[#5C4B40]">
                      {validity && (
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Calendar className="h-3.5 w-3.5 text-[#D94F04]" aria-hidden="true" />
                          {validity}
                        </span>
                      )}
                      {offer.customerEligibility === "new_customer" && (
                        <span className="font-medium text-[#2F6A19]">
                          Valid for new customers only
                        </span>
                      )}
                      {offer.customerEligibility === "authenticated" && (
                        <span className="font-medium text-[#3730A3]">
                          Sign in required to apply
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {offer.couponCode && (
                        <Link
                          href={`/cart?coupon=${encodeURIComponent(offer.couponCode)}#coupons`}
                          className="inline-flex min-h-[40px] items-center rounded-full border border-[#D98249] bg-white px-4 text-xs font-bold text-[#9A360A] transition hover:bg-[#FFF4E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94F04]"
                        >
                          Apply in Cart
                        </Link>
                      )}
                      <Link
                        href={resolveOfferHref(offer)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-4 text-xs font-bold text-white shadow-xs transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94F04]"
                      >
                        Order Now
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Restrained Terms & Conditions Strip */}
        <section
          aria-label="Offer Terms and Conditions"
          className="mt-10 flex flex-col gap-3 rounded-[18px] border border-[#EEDCCB] bg-[#FFFCF8] px-5 py-4 sm:flex-row sm:items-center sm:gap-5 sm:px-6"
        >
          <div className="flex shrink-0 items-center gap-2 text-[14px] font-bold text-[#241309] sm:border-r sm:border-[#E5D4C3] sm:pr-5">
            <Info className="h-4 w-4 text-[#D94F04]" aria-hidden="true" />
            <span>Offer Terms &amp; Conditions</span>
          </div>
          <ul className="flex flex-col gap-1.5 text-[13px] text-[#4E433A] lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-5 lg:gap-y-1">
            <li>• Active for a limited time while eligible.</li>
            <li>• Cannot be combined with other offers.</li>
            <li>• Final eligibility and savings are confirmed at checkout.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
