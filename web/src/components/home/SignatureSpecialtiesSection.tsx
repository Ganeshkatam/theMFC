"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Leaf,
  UtensilsCrossed,
} from "lucide-react";
import type {
  MenuCategory,
  MenuItem,
  SignatureSpecialtiesConfig,
} from "@/lib/types";
import {
resolveSafeDishImage,
  resolveSpecialtyDisplayPrice,
  selectSignatureSpecialties,
} from "@/lib/signatureSpecialties";
import { isV1RestaurantCategory } from "@/lib/v1Scope";

function DietaryMark({ dietary }: { dietary: MenuItem["dietary"] }) {
  const isVeg = dietary === "veg";
  return (
    <span
      title={isVeg ? "Vegetarian" : "Non-Vegetarian"}
      aria-label={isVeg ? "Vegetarian" : "Non-Vegetarian"}
      className={`inline-flex h-5 w-5 items-center justify-center rounded-[4px] border-[1.5px] bg-white shadow-xs ${isVeg ? "border-[#15803D]" : "border-[#B91C1C]"
        }`}
    >
      <span
        className={`h-2.5 w-2.5 rounded-full ${isVeg ? "bg-[#15803D]" : "bg-[#B91C1C]"
          }`}
      />
    </span>
  );
}

function DishImage({
  src,
  alt,
  className,
  placeholderClassName,
}: {
  src: string | null;
  alt: string;
  className: string;
  placeholderClassName?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const effectiveSrc = src && failedSrc !== src ? src : null;

  if (!effectiveSrc) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-[#3A1E15] text-white/45 ${placeholderClassName ?? "h-full w-full"
          }`}
      >
        <UtensilsCrossed className="h-10 w-10" strokeWidth={1.4} aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      loading="lazy"
      onError={() => setFailedSrc(effectiveSrc)}
      className={className}
    />
  );
}

export function SignatureSpecialtiesSection({
  items,
  categories = [],
  config,
}: {
  items: MenuItem[];
  categories?: MenuCategory[];
  config?: SignatureSpecialtiesConfig;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activePage, setActivePage] = useState(0);
  const [hasScrolled, setHasScrolled] = useState(false);

  const selection = useMemo(
    () =>
      selectSignatureSpecialties({
        items,
        categories,
        config,
        isAllowedCategory: isV1RestaurantCategory,
      }),
    [items, categories, config]
  );

    if (selection.hidden) return null;

  const { featuredDish, specialtyDishes, categoryMap } = selection;
  const promos = config?.promotionalPricing ?? {};
  const featuredPrice = featuredDish
    ? resolveSpecialtyDisplayPrice(featuredDish, promos[featuredDish.id])
    : null;
  const featuredDescription = featuredDish
    ? featuredDish.description?.trim() ||
    featuredDish.note?.trim() ||
    categoryMap.get(featuredDish.category)?.subtitle ||
    categoryMap.get(featuredDish.category)?.label ||
    ""
    : "";

  const totalPages = Math.max(1, Math.ceil(specialtyDishes.length / 4));

  const scrollToPage = (pageIndex: number) => {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(totalPages - 1, pageIndex));
    setActivePage(clamped);
    setHasScrolled(clamped > 0);
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior: "smooth",
    });
  };

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const scrolledNow = el.scrollLeft > 4;
    if (scrolledNow !== hasScrolled) setHasScrolled(scrolledNow);
    const next = Math.max(
      0,
      Math.min(totalPages - 1, Math.round(el.scrollLeft / el.clientWidth))
    );
    if (next !== activePage) setActivePage(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (totalPages <= 1) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollToPage(activePage + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollToPage(activePage - 1);
    }
  };

  return (
    <section
      id="signatures"
      aria-label="Our Signature Specialties"
      className="relative overflow-hidden bg-[#42140D]"
    >
      {/* Top Split: Cream Editorial Panel + One Continuous Curved Featured-Dish Composition */}
      <div className="relative bg-[#FBF1E4]">
            <div className="relative grid w-full grid-cols-1 lg:min-h-[430px] lg:grid-cols-12 xl:min-h-[480px]">
              {/* A. Left Editorial Panel */}
              <div className="relative z-10 flex flex-col justify-center px-5 pb-12 pt-12 sm:px-8 lg:col-span-5 lg:py-14 lg:pl-12 lg:pr-8 xl:pl-16">
                <div className="flex items-center gap-3">
                  <span className="h-[1.5px] w-7 bg-[#C44314]/70" aria-hidden="true" />
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C44314] sm:text-xs">
                    MFC Signatures
                  </span>
                  <span className="h-[1.5px] w-7 bg-[#C44314]/70" aria-hidden="true" />
                </div>

                  <h2 className="mt-4 font-serif text-[40px] font-bold italic leading-[1.03] tracking-[-0.02em] text-[#2D160B] sm:text-[50px] xl:text-[58px]">
                    Our Signature
                    <br />
                    <span className="text-[#D9480F]">Specialties</span>
                  </h2>

                    <svg
              viewBox="0 0 220 14"
                    fill="none"
                    aria-hidden="true"
                  className="mt-2 h-3 w-48 text-[#D9480F]/80"
            >
                  <path
                    d="M2 10C64 3 148 2 218 8"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                </svg>

                  <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#433027] sm:text-[16px]">
                    The most loved dishes at MFC — crafted with our signature recipes, rich flavours and the finest ingredients.
                  </p>

                    <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
                      <Link
                        href="/menu"
                        className="inline-flex items-center gap-2 rounded-full bg-[#C44314] px-7 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#A6350D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C44314]"
                      >
                        <span>Explore Specials</span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </Link>

                      {/* Subtle Heritage Line Art */}
                      <img
                        src="/images/heritage-storefront.webp"
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        className="hidden h-24 w-auto object-contain opacity-70 mix-blend-multiply sm:block xl:h-28"
                      />
                    </div>
                  </div>

                    {/* B. Right Continuous Curved Featured-Dish Composition (No Card Frame) */}
                    <div className="relative min-h-[340px] w-full overflow-hidden bg-[#2E130B] sm:min-h-[380px] lg:col-span-7 lg:min-h-full">
                      {featuredDish ? (
                        <>
                          <DishImage
                            src={resolveSafeDishImage(featuredDish)}
                            alt={featuredDish.name}
                            className="absolute inset-0 h-full w-full object-cover object-center"
                          />

                          {/* Smooth dark gradient from right for crisp overlaid dish info */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-[linear-gradient(270deg,rgba(32,12,6,0.92)_0%,rgba(42,16,8,0.72)_34%,rgba(42,16,8,0.18)_62%,rgba(42,16,8,0.1)_100%)]"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#2E130B]/70 via-transparent to-transparent lg:hidden"
                          />
                        </>
                      ) : (
                        <div className="flex h-full min-h-[260px] flex-col items-center justify-center px-6 text-center text-white/75">
                          <UtensilsCrossed className="h-10 w-10 text-white/45" strokeWidth={1.4} aria-hidden="true" />
                          <p className="mt-3 text-sm font-medium">
                            Featured dish will appear here once selected in Admin.
                          </p>
                        </div>
                      )}

                      {/* Organic Curved Boundary Separating Left Cream Panel & Right Continuous Image */}
                      <svg
                        viewBox="0 0 130 500"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 -left-px z-10 hidden h-full w-24 lg:block xl:w-32"
                      >
                        <path
                          d="M0,0 L122,0 C12,118 8,360 116,500 L0,500 Z"
                          fill="#FBF1E4"
                        />
                        <path
                          d="M122,0 C12,118 8,360 116,500"
                          fill="none"
                          stroke="#D95B16"
                          strokeWidth="8"
                        />
                      </svg>

                                {/* Overlaid Featured Dish Info (Positioned Inside Composition) */}
                                {featuredDish && featuredPrice && (
                                  <div className="relative z-20 flex h-full min-h-[340px] flex-col items-start justify-end p-6 text-white sm:p-8 lg:items-end lg:justify-center lg:py-12 lg:pl-28 lg:pr-12 lg:text-right xl:pr-16">
                                    <div className="max-w-xs lg:max-w-[300px]">
                                      <div className="mb-4 inline-flex h-[84px] w-[84px] flex-col items-center justify-center rounded-full border-2 border-[#D99B62] bg-[#FFF5E8] p-2 text-center shadow-[0_8px_24px_rgba(0,0,0,0.3)] ring-4 ring-[#FFF5E8]/20">
                                        <span className="font-serif text-[11.5px] font-bold leading-tight text-[#2D160B]">
                                          MFC
                                          <br />
                                          Signature
                                        </span>
                                        <Leaf className="mt-0.5 h-3.5 w-3.5 text-[#C44314]" aria-hidden="true" />
                                      </div>

                                      <div className="flex items-center gap-2 lg:justify-end">
                                        <DietaryMark dietary={featuredDish.dietary} />
                                        <Link
                                          href={`/menu/${featuredDish.category}?q=${encodeURIComponent(featuredDish.name)}`}
                                          className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                                        >
                                          <h3 className="font-serif text-[26px] font-bold leading-tight text-white drop-shadow-xs sm:text-[32px]">
                                            {featuredDish.name}
                                          </h3>
                                        </Link>
                                      </div>

                                          {featuredDescription && (
                                            <p className="mt-1.5 line-clamp-2 text-sm text-white/88">
                                              {featuredDescription}
                                            </p>
                                          )}

                                          <span
                                            aria-hidden="true"
                                            className="my-4 block h-[1px] w-full bg-white/30"
                                          />

                                              <div className="flex flex-wrap items-center gap-2.5 tabular-nums lg:justify-end">
                                                {featuredPrice.formattedSellingPrice ? (
                                                  <>
                                                      {
                                                        featuredPrice.isStartingPrice && (
                                                          <span className="text-xs font-bold uppercase tracking-wider text-white/80">
                                                            From
                                                          </span>
                                                        )
                                                      }
                                                    <span className="font-serif text-[32px] font-bold leading-none text-white sm:text-[38px]">
                                                      {featuredPrice.formattedSellingPrice}
                                                    </span>
                                                  </>
                                                ) : (
                                                  <span className="rounded-full bg-[#FFF5E8] px-3 py-1 text-xs font-bold text-[#2D160B]">
                                                    {featuredDish.rateLabel || "In-store rate"}
                                                  </span>
                                                )}

                                                  {
                                                    featuredPrice.formattedOriginalPrice && (
                                                      <span className="text-sm font-medium text-white/75 line-through">
                                                        {featuredPrice.formattedOriginalPrice}
                                                      </span>
                                                    )
                                                  }
                                                  {
                                                    featuredPrice.offerLabel && (
                                                      <span className="rounded-full bg-[#FBE082] px-3 py-0.5 text-xs font-bold text-[#2D160B]">
                                                        {featuredPrice.offerLabel}
                                                      </span>
                                                    )
                                                  }
                  </div>
                </div>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                {/* Organic Burnt-Orange Wave Accent into Deep Maroon Band */}
                                <div
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-x-0 -bottom-px z-20 overflow-hidden leading-none"
                                >
                                  <svg
                                    viewBox="0 0 1440 46"
                                    preserveAspectRatio="none"
                                    className="block h-7 w-full sm:h-10"
                                  >
                                    <path
                                      d="M0,18 C240,42 480,2 780,20 C1080,38 1280,6 1440,18 L1440,46 L0,46 Z"
                                      fill="#D95B16"
                                    />
                                    <path
                                      d="M0,24 C240,46 480,8 780,26 C1080,44 1280,12 1440,24 L1440,46 L0,46 Z"
                                      fill="#42140D"
                                    />
                                  </svg>
                                </div>
                            </div>

                            {/* C. Bottom Specialty Carousel (Deep Maroon Background) */}
                            <div className="relative z-10 mx-auto w-full px-5 pb-12 pt-8 sm:px-8 sm:pb-14 sm:pt-10 lg:px-12 xl:px-16">
                                    {specialtyDishes.length === 0 ? (
                                      <div className="rounded-2xl border border-dashed border-white/25 bg-white/5 px-6 py-10 text-center text-white/85">
                                        <p className="font-serif text-xl font-bold">
                                          No additional signature dishes selected yet
                                        </p>
                                        <p className="mt-1.5 text-xs text-white/70">
                                          Add dishes in Admin → Signatures or browse the complete restaurant menu below.
                                        </p>
                                      </div>
                                    ) : (
                                      <div className="relative flex items-center gap-3">
                                        {/* Left chevron hidden until user slides right */}
                                        {totalPages > 1 && hasScrolled && (
                                          <button
                                            type="button"
                                            aria-label="Previous signature dishes"
                                            onClick={() => scrollToPage(activePage - 1)}
                                            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFF5E8] text-[#B83E14] shadow-md transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:flex"
                                          >
                                            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                                          </button>
                                        )}

                                        <div
                                          ref={trackRef}
                                          tabIndex={0}
                                          role="region"
                                          aria-roledescription="carousel"
                                          aria-label="Specialty dishes"
                                          onScroll={handleScroll}
                                          onKeyDown={handleKeyDown}
                                          className="no-scrollbar flex w-full snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:gap-5"
                                        >
                                        {specialtyDishes.map((item) => {
                                          const cat = categoryMap.get(item.category);
                                          const detailText =
                                            item.description?.trim() ||
                                            item.note?.trim() ||
                                            cat?.label ||
                                            "";
                                          const pricing = resolveSpecialtyDisplayPrice(item, promos[item.id]);

                                                        return (
                                                      <Link
                                                        key={item.id}
                                                        href={`/menu/${item.category}?q=${encodeURIComponent(item.name)}`}
                                                        className="group flex w-[250px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-white/25 bg-[#FFF6EB] shadow-[0_14px_30px_rgba(0,0,0,0.32)] transition hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBE082] sm:w-[calc((100%-20px)/2)] lg:w-[calc((100%-60px)/4)]"
                                                      >
                                                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#3A1E15]">
                                                          <DishImage
                                                            src={resolveSafeDishImage(item)}
                                                            alt={item.name}
                                                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                                          />
                                                          <span className="absolute left-2.5 top-2.5">
                                                            <DietaryMark dietary={item.dietary} />
                                                          </span>
                                                        </div>

                                                                  <div className="flex flex-1 flex-col justify-between p-4">
                                                                    <div>
                                                                      <h3 className="line-clamp-1 font-serif text-[18px] font-bold text-[#1F1510] transition-colors group-hover:text-[#C44314]">
                                                                        {item.name}
                                                                      </h3>
                                                                      {detailText && (
                                                                        <p className="mt-1 line-clamp-1 text-xs font-medium text-[#5C4940]">
                                                                          {detailText}
                                                                        </p>
                                                                      )}
                                                                      <span
                                                                        className="mt-2 block h-[2px] w-7 rounded-full bg-[#D9480F]"
                                                                        aria-hidden="true"
                                                                      />
                                                                    </div>

                                                                    <div className="mt-3 flex flex-wrap items-center gap-2 tabular-nums">
                                                                      {pricing.formattedSellingPrice ? (
                                                                        <>
                                                                          {pricing.isStartingPrice && (
                                                                            <span className="text-[11px] font-bold uppercase tracking-wide text-[#7A685E]">
                                                                              From
                                                                            </span>
                                                                          )}
                                                                          <span className="text-[20px] font-extrabold leading-none text-[#1F1510]">
                                                                            {pricing.formattedSellingPrice}
                                                                          </span>
                                                                            {pricing.formattedOriginalPrice && (
                                                                              <span className="text-xs font-semibold text-[#7A685E] line-through">
                                                                                {pricing.formattedOriginalPrice}
                                                                              </span>
                                                                            )}
                                                                            {pricing.offerLabel ? (
                                                                              <span className="ml-auto rounded-full bg-[#FBE082] px-2.5 py-0.5 text-[11px] font-bold text-[#2D160B]">
                                                                                {pricing.offerLabel}
                                                                              </span>
                                                                            ) : (
                                                                              !pricing.isStartingPrice &&
                                                                              item.unit && (
                                                                                <span className="text-xs font-medium text-[#7A685E]">
                                                                                  / {item.unit.replace(/^per\s+/i, "")}
                                                                                </span>
                                                                              )
                                                                            )}
                                                                          </>
                                                                          ) : (
                                                                          <span className="text-xs font-bold text-[#B83E14]">
                                                                            {item.rateLabel || "In-store rate"}
                                                                          </span>
                        )}
                                                                    </div>
                                                                  </div>
                                                      </Link>
                                                      );
              })}
                                                    </div>

                                                    {totalPages > 1 && activePage < totalPages - 1 && (
                                                      <button
                                                        type="button"
                                                        aria-label="Next signature dishes"
                                                        onClick={() => scrollToPage(activePage + 1)}
                                                        className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFF5E8] text-[#B83E14] shadow-md transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:flex"
                                                      >
                                                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                                                      </button>
                                                    )}
                                                  </div>
        )}

        {/* Bottom Pagination Dots + Outlined View Full Menu Pill */ }
                                              <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-sm font-bold text-white">
                                                {specialtyDishes.length > 0 && totalPages > 1 && (
                                                  <>
                                                    <div className="flex items-center gap-2">
                                                      {Array.from({ length: totalPages }).map((_, idx) => (
                                                        <button
                                                          key={idx}
                                                          type="button"
                                                          aria-label={`Go to signature slide ${idx + 1}`}
                                                          aria-current={idx === activePage ? "true" : undefined}
                                                          onClick={() => scrollToPage(idx)}
                                                          className={`h-2.5 w-2.5 rounded-full transition-all ${idx === activePage
                                                              ? "bg-[#D95B16]"
                                                              : "bg-white/60 hover:bg-white"
                                                            }`}
                                                        />
                                                      ))}
                                                    </div>
                                                    <span className="h-5 w-px bg-white/30" aria-hidden="true" />
                                                  </>
                                                )}
                                                <Link
                                                  href="/menu"
                                                  className="inline-flex items-center gap-2 rounded-full border border-white/55 px-6 py-2 text-sm font-bold text-white transition hover:border-white hover:bg-white/10"
                                                >
                                                  <span>View Full Menu</span>
                                                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                                </Link>
                                              </div>
      </div>
    </section>
                                    );
}
