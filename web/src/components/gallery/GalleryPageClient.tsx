"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AlertCircle, ArrowLeft, Camera } from "lucide-react";
import type { GalleryImage } from "@/lib/types";
import {
  listAvailableGalleryGroups,
  normalizeGalleryImages,
  type GalleryGroup,
} from "@/lib/galleryCore";
import { GalleryLightbox } from "@/components/gallery/GalleryLightbox";

const GROUP_LABELS: Record<GalleryGroup, string> = {
  food: "Food",
  dining: "Dining Space",
  kitchen: "Kitchen",
  general: "General",
};

export function GalleryPageClient({
  images: rawImages,
  error = null,
}: {
  images: GalleryImage[];
  error?: string | null;
}) {
  const [selectedGroup, setSelectedGroup] = useState<GalleryGroup | "all">("all");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const allImages = useMemo(() => normalizeGalleryImages(rawImages), [rawImages]);
  const groups = useMemo(() => listAvailableGalleryGroups(allImages), [allImages]);

  const filtered = useMemo(
    () =>
      selectedGroup === "all"
        ? allImages
        : allImages.filter((img) => img.categoryGroup === selectedGroup),
    [allImages, selectedGroup]
  );

  return (
    <div className="min-h-[70vh] bg-[#FFF9F3] py-12 sm:py-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <Link
              href="/#gallery"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-saffron hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Home
            </Link>
            <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.18em] text-charcoal">
              Food Gallery
            </p>
            <span
              aria-hidden="true"
              className="mt-2 block h-[3px] w-10 rounded-full bg-saffron"
            />
            <h1 className="mt-3 font-serif text-4xl font-bold tracking-tight text-charcoal sm:text-5xl">
              Inside <span className="text-[#7A3510]">MFC</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-grey sm:text-base">
              Real food. Real place. Verified photographs of our restaurant kitchen, dishes, and dining atmosphere.
            </p>
          </div>

          {groups.length > 1 && (
            <div
              role="group"
              aria-label="Filter gallery by group"
              className="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedGroup("all");
                  setActiveIndex(null);
                }}
                aria-pressed={selectedGroup === "all"}
                className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                  selectedGroup === "all"
                    ? "bg-saffron text-white"
                    : "border border-border-warm bg-white text-charcoal hover:border-saffron/50"
                }`}
              >
                All ({allImages.length})
              </button>
              {groups.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => {
                    setSelectedGroup(group);
                    setActiveIndex(null);
                  }}
                  aria-pressed={selectedGroup === group}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                    selectedGroup === group
                      ? "bg-saffron text-white"
                      : "border border-border-warm bg-white text-charcoal hover:border-saffron/50"
                  }`}
                >
                  {GROUP_LABELS[group]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-10">
          {error ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center rounded-2xl border border-border-warm bg-white px-6 py-16 text-center"
            >
              <AlertCircle className="h-7 w-7 text-error" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-charcoal">{error}</p>
              <Link
                href="/menu"
                className="mt-5 inline-flex min-h-[42px] items-center rounded-full bg-saffron px-6 text-xs font-bold text-white hover:bg-saffron-deep"
              >
                Explore Menu
              </Link>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DFCBB8] bg-white/70 px-6 py-20 text-center">
              <Camera className="h-8 w-8 text-saffron/70" aria-hidden="true" />
              <h2 className="mt-3 font-serif text-2xl font-bold text-charcoal">
                No published photos yet
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-grey">
                MFC publishes only verified, authentic photographs. Check back soon or explore our restaurant menu in the meantime.
              </p>
              <Link
                href="/menu"
                className="mt-6 inline-flex min-h-[44px] items-center rounded-full bg-saffron px-6 text-sm font-bold text-white transition hover:bg-saffron-deep"
              >
                Browse Menu
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Open photo: ${img.altText}`}
                  className="group relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-2xl bg-[#3E4044] text-left shadow-[0_8px_22px_rgba(24,24,27,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  <Image
                    src={img.imageUrl}
                    alt={img.altText}
                    fill
                    loading="lazy"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <GalleryLightbox
        images={filtered}
        activeIndex={activeIndex}
        onChangeIndex={setActiveIndex}
        onClose={() => setActiveIndex(null)}
      />
    </div>
  );
}
