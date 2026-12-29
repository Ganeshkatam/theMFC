"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AlertCircle, ArrowRight, Camera, RefreshCw } from "lucide-react";
import type { GalleryImage } from "@/lib/types";
import { getPublicApiBase } from "@/lib/env";
import { WEB_CACHE_TTLS } from "@/lib/cacheConfig";
import { sanitizeMediaUrlsDeep } from "@/lib/mediaUrl";
import { getTtlCacheEntry, loadWithTtlCache } from "@/lib/ttlCache";
import {
  buildGalleryHomepageSlots,
  normalizeGalleryImages,
  type NormalizedGalleryImage,
} from "@/lib/galleryCore";
import { GalleryLightbox } from "@/components/gallery/GalleryLightbox";

const HOMEPAGE_GALLERY_CACHE_KEY = "gallery:5";

interface FoodGallerySectionProps {
  images?: GalleryImage[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** When true, loads gallery photos on demand when scrolled near view using a TTL cache. */
  deferred?: boolean;
}

function SlantedGalleryTile({
  image,
  sizes,
  aspectClass,
  onOpen,
  slanted = true,
}: {
  image: NormalizedGalleryImage;
  sizes: string;
  aspectClass: string;
  onOpen: () => void;
  slanted?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open photo: ${image.altText}`}
      className={`group relative block w-full cursor-pointer overflow-hidden rounded-[18px] bg-[#3E4044] text-left shadow-[0_8px_24px_rgba(24,24,27,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${aspectClass} ${
        slanted ? "lg:-skew-x-[6deg]" : ""
      }`}
    >
      <span
        className={`relative block h-full w-full ${
          slanted ? "lg:scale-x-[1.18] lg:skew-x-[6deg]" : ""
        }`}
      >
        <Image
          src={image.imageUrl}
          alt={image.altText}
          fill
          loading="lazy"
          sizes={sizes}
          className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
        />
      </span>
    </button>
  );
}

function GallerySkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading gallery photos"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12"
    >
      <div className="flex flex-col gap-3.5 lg:col-span-7">
        <div className="aspect-[16/10] animate-pulse rounded-[18px] bg-[#EFE3D7]" />
        <div className="aspect-[16/9] animate-pulse rounded-[18px] bg-[#EFE3D7]" />
      </div>
      <div className="flex flex-col gap-3.5 lg:col-span-5">
        <div className="aspect-[16/10] animate-pulse rounded-[18px] bg-[#EFE3D7]" />
        <div className="aspect-[16/10] animate-pulse rounded-[18px] bg-[#EFE3D7]" />
        <div className="aspect-[16/10] animate-pulse rounded-[18px] bg-[#EFE3D7]" />
      </div>
    </div>
  );
}

export function FoodGallerySection({
  images: propImages = [],
  loading: propLoading = false,
  error: propError = null,
  onRetry,
  deferred = false,
}: FoodGallerySectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [deferredImages, setDeferredImages] = useState<GalleryImage[]>(propImages);
  const [deferredLoading, setDeferredLoading] = useState<boolean>(deferred);
  const [deferredError, setDeferredError] = useState<string | null>(null);
  const hasTriggeredRef = useRef(false);

  const loadGallery = useCallback(async ({ force = false }: { force?: boolean } = {}) => {
    setDeferredLoading(true);
    setDeferredError(null);
    try {
      const result = await loadWithTtlCache<GalleryImage[]>({
        key: HOMEPAGE_GALLERY_CACHE_KEY,
        ttlMs: WEB_CACHE_TTLS.galleryTtlMs,
        force,
        fetcher: async () => {
          const res = await fetch(`${getPublicApiBase()}/gallery?limit=5`, {
            cache: "no-store",
            signal: AbortSignal.timeout(WEB_CACHE_TTLS.apiRequestTimeoutMs),
          });
          if (!res.ok) throw new Error("GALLERY_FETCH_FAILED");
          const data = sanitizeMediaUrlsDeep(
            (await res.json()) as { images?: GalleryImage[] }
          );
          return Array.isArray(data.images) ? data.images : [];
        },
      });
      setDeferredImages(result.value);
    } catch {
      setDeferredError("Unable to load gallery photographs right now.");
    } finally {
      setDeferredLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!deferred) return;
    // Serve immediately if unexpired cache entry already exists
    const cached = getTtlCacheEntry<GalleryImage[]>(HOMEPAGE_GALLERY_CACHE_KEY);
    if (cached) {
      hasTriggeredRef.current = true;
      setDeferredImages(cached.value);
      setDeferredLoading(false);
      return;
    }

    const trigger = () => {
      if (hasTriggeredRef.current) return;
      hasTriggeredRef.current = true;
      void loadGallery();
    };

    if (typeof IntersectionObserver === "undefined" || !sectionRef.current) {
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
  }, [deferred, loadGallery]);

  const rawImages = deferred ? deferredImages : propImages;
  const loading = deferred ? deferredLoading : propLoading;
  const error = deferred ? deferredError : propError;
  const retryHandler = deferred ? () => void loadGallery({ force: true }) : onRetry;

  const normalized = useMemo(() => normalizeGalleryImages(rawImages), [rawImages]);
  const { primary, secondary } = useMemo(
    () => buildGalleryHomepageSlots(normalized),
    [normalized]
  );

  // Flattened ordered list shown on the homepage so lightbox indices match
  const visibleImages = useMemo(() => [...primary, ...secondary], [primary, secondary]);

  const openById = (id: string) => {
    const idx = visibleImages.findIndex((img) => img.id === id);
    if (idx >= 0) setActiveIndex(idx);
  };

  return (
    <section
      ref={sectionRef}
      id="gallery"
      aria-label="Food Gallery — Inside MFC"
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto none auto 560px" }}
      className="relative overflow-x-clip bg-[#FFF9F3] py-10 sm:py-16 lg:py-20"
    >
      {/* Subtle top-left & bottom-right corner accents from approved mockup */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 -top-16 h-28 w-28 rounded-full bg-saffron/90 sm:h-32 sm:w-32 lg:-left-12 lg:-top-12 lg:h-36 lg:w-36"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -right-16 h-44 w-56 rounded-tl-[120px] bg-saffron/90 sm:h-52 sm:w-64"
      />

      <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-6 sm:gap-9 lg:grid-cols-12 lg:gap-12">
          {/* Left editorial panel */}
          <div className="lg:col-span-4 xl:col-span-3">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-charcoal">
              Food Gallery
            </p>
            <span
              aria-hidden="true"
              className="mt-2.5 block h-[3px] w-10 rounded-full bg-saffron"
            />

            <h2 className="mt-5 font-serif text-[44px] font-bold leading-[1.03] tracking-tight text-[#3A1F0F] sm:text-[54px] lg:text-[58px]">
              <span className="block text-charcoal">Inside</span>
              <span className="block text-[#7A3510]">MFC</span>
            </h2>

            <p className="mt-4 max-w-[260px] text-[15px] leading-relaxed text-grey">
              Real food. Real place.
              <br />
              The MFC experience in pictures.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Link
                href="/gallery"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-saffron bg-transparent px-5 py-2.5 text-sm font-bold text-saffron transition-colors hover:bg-saffron hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <span>View Gallery</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
              {deferred && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void loadGallery({ force: true })}
                  aria-label="Refresh gallery photos"
                  title="Refresh gallery photos"
                  className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-[#E5D4C3] bg-white text-charcoal transition-colors hover:border-saffron hover:text-saffron focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Right asymmetric photography area */}
          <div className="lg:col-span-8 xl:col-span-9">
            {loading ? (
              <GallerySkeleton />
            ) : error ? (
              <div
                role="alert"
                className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-border-warm bg-white/80 px-6 py-10 text-center"
              >
                <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-charcoal">{error}</p>
                {retryHandler && (
                  <button
                    type="button"
                    onClick={retryHandler}
                    className="mt-4 inline-flex min-h-[40px] items-center rounded-lg bg-saffron px-4 py-2 text-xs font-bold text-white hover:bg-saffron-deep"
                  >
                    Try Again
                  </button>
                )}
              </div>
            ) : visibleImages.length === 0 ? (
              <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#DFCBB8] bg-white/60 px-6 py-10 text-center">
                <Camera className="h-7 w-7 text-saffron/70" aria-hidden="true" />
                <p className="mt-3 font-serif text-xl font-semibold text-charcoal">
                  Gallery coming soon
                </p>
                <p className="mt-1 max-w-sm text-sm text-grey">
                  We publish only verified MFC photographs. Fresh pictures of our dishes and dining space will appear here once approved.
                </p>
              </div>
            ) : visibleImages.length === 1 ? (
              <div className="mx-auto max-w-3xl lg:px-4">
                <SlantedGalleryTile
                  image={primary[0]}
                  aspectClass="aspect-[16/10]"
                  sizes="(max-width: 1024px) 100vw, 66vw"
                  onOpen={() => openById(primary[0].id)}
                />
              </div>
            ) : visibleImages.length === 2 ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:px-4">
                {primary.map((img) => (
                  <SlantedGalleryTile
                    key={img.id}
                    image={img}
                    aspectClass="aspect-[4/3]"
                    sizes="(max-width: 1024px) 50vw, 33vw"
                    onOpen={() => openById(img.id)}
                  />
                ))}
              </div>
            ) : (
              <>
                {/* Mobile compact asymmetric mosaic: full-width lead photo + crisp 2-col grid (zero orphan rows) */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:hidden">
                  {visibleImages.map((img, i) => (
                    <div
                      key={img.id}
                      className={
                        i === 0 || (visibleImages.length % 2 === 0 && i === visibleImages.length - 1)
                          ? "col-span-2"
                          : "col-span-1"
                      }
                    >
                      <SlantedGalleryTile
                        image={img}
                        aspectClass={i === 0 ? "aspect-[16/10]" : "aspect-[4/3]"}
                        sizes={i === 0 ? "100vw" : "50vw"}
                        slanted={false}
                        onOpen={() => openById(img.id)}
                      />
                    </div>
                  ))}
                </div>

                {/* Tablet & Desktop: approved slanted 2-large left + 1-to-3 supporting right column */}
                <div className="hidden gap-4 md:grid md:grid-cols-12 lg:px-5">
                  <div className="flex flex-col gap-4 md:col-span-7">
                    {primary.map((img, i) => (
                      <SlantedGalleryTile
                        key={img.id}
                        image={img}
                        aspectClass={i === 0 ? "aspect-[16/10]" : "aspect-[16/9]"}
                        sizes="(max-width: 1280px) 42vw, 520px"
                        onOpen={() => openById(img.id)}
                      />
                    ))}
                  </div>

                  <div className="flex flex-col justify-between gap-4 md:col-span-5">
                    {secondary.map((img) => (
                      <SlantedGalleryTile
                        key={img.id}
                        image={img}
                        aspectClass={
                          secondary.length === 1
                            ? "aspect-[4/3] flex-1"
                            : secondary.length === 2
                              ? "aspect-[16/10] flex-1"
                              : "aspect-[16/9]"
                        }
                        sizes="(max-width: 1280px) 30vw, 380px"
                        onOpen={() => openById(img.id)}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <GalleryLightbox
        images={visibleImages}
        activeIndex={activeIndex}
        onChangeIndex={setActiveIndex}
        onClose={() => setActiveIndex(null)}
      />
    </section>
  );
}
