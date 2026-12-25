"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";
import { Calendar, ChevronLeft, ChevronRight, Layers, Tag, X } from "lucide-react";
import type { GalleryGroup, NormalizedGalleryImage } from "@/lib/galleryCore";

const GROUP_LABELS: Record<GalleryGroup, string> = {
  food: "Food",
  dining: "Dining Space",
  kitchen: "Kitchen",
  general: "General",
};

function formatUpdatedDate(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

interface GalleryLightboxProps {
  images: NormalizedGalleryImage[];
  activeIndex: number | null;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
}

/**
 * Accessible native `<dialog>` lightbox viewer for Food Gallery images.
 * Uses `showModal()` for top-layer focus containment, `Esc` dismissal,
 * native focus return to invoker, `closedby="any"` light dismiss, and a
 * pointer-boundary fallback for browsers without `closedBy` support.
 */
export function GalleryLightbox({
  images,
  activeIndex,
  onChangeIndex,
  onClose,
}: GalleryLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const current =
    activeIndex !== null && activeIndex >= 0 && activeIndex < images.length
      ? images[activeIndex]
      : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (current) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [current]);

  // Fallback light-dismiss for browsers without `closedby` (e.g., Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  // Keyboard arrow navigation while open
  useEffect(() => {
    if (activeIndex === null || images.length < 2) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onChangeIndex((activeIndex - 1 + images.length) % images.length);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onChangeIndex((activeIndex + 1) % images.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, images.length, onChangeIndex]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = "";
    onClose();
  };

  const canNavigate = images.length > 1 && activeIndex !== null;
  const updatedLabel = current ? formatUpdatedDate(current.updatedAt) : null;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-label={current ? `Photo viewer: ${current.altText}` : "Photo viewer"}
      onClose={handleClose}
      className="m-auto max-h-[92vh] w-[min(96vw,1120px)] overflow-hidden rounded-2xl border border-[#EFE3D7] bg-white p-0 text-charcoal shadow-[0_24px_70px_rgba(24,24,27,0.22)] backdrop:bg-black/45 backdrop:backdrop-blur-xs"
    >
      {current && (
        <div className="flex max-h-[92vh] flex-col bg-white">
          {/* Top bar */}
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#EFE3D7] bg-white px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex shrink-0 items-center rounded-full bg-[#FFF2E4] px-2.5 py-0.5 text-[11px] font-bold text-saffron-deep">
                {GROUP_LABELS[current.categoryGroup]}
              </span>
              <h2 className="truncate text-sm font-semibold text-charcoal">
                {current.caption ? current.caption.split(" (")[0] : current.altText}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {images.length > 1 && activeIndex !== null && (
                <span className="text-xs font-medium text-grey tabular-nums">
                  {activeIndex + 1} / {images.length}
                </span>
              )}
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Close photo viewer"
                autoFocus
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6D5C5] bg-[#FFF8F1] text-charcoal transition hover:border-saffron hover:bg-saffron hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body: image on left, details panel on right (stacked compactly on mobile) */}
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12 md:overflow-hidden">
            {/* Image stage */}
            <div className="relative flex aspect-[4/3] w-full items-center justify-center bg-[#FAF6F1] p-3 sm:p-5 md:col-span-8 md:aspect-auto md:min-h-[460px]">
              <div className="relative h-full w-full">
                <Image
                  src={current.imageUrl}
                  alt={current.altText}
                  fill
                  sizes="(max-width: 768px) 96vw, 740px"
                  className="rounded-lg object-contain"
                  priority
                />
              </div>

              {canNavigate && activeIndex !== null && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeIndex((activeIndex - 1 + images.length) % images.length)
                    }
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#E6D5C5] bg-white/95 text-charcoal shadow-md transition hover:border-saffron hover:bg-saffron hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:h-11 sm:w-11"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeIndex((activeIndex + 1) % images.length)}
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#E6D5C5] bg-white/95 text-charcoal shadow-md transition hover:border-saffron hover:bg-saffron hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:h-11 sm:w-11"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {/* Details panel */}
            <aside
              aria-label="Photo details"
              className="flex flex-col justify-between border-t border-[#EFE3D7] bg-white p-4 sm:p-6 md:col-span-4 md:overflow-y-auto md:border-l md:border-t-0"
            >
              <div className="space-y-4">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-saffron">
                    Photo Details
                  </p>
                  <h3 className="mt-1.5 font-serif text-xl font-bold leading-snug text-charcoal sm:text-2xl">
                    {current.caption ? current.caption.split(" (")[0] : GROUP_LABELS[current.categoryGroup]}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5C4940]">
                    {current.altText}
                  </p>
                  {current.caption && current.caption !== current.altText && (
                    <p className="mt-2 rounded-xl border border-[#EFE3D7] bg-[#FFF9F3] px-3 py-2 text-xs leading-relaxed text-[#5C4940]">
                      {current.caption}
                    </p>
                  )}
                </div>

                {/* Metadata rows strictly from backend fields */}
                <dl className="divide-y divide-[#F2E7DC] rounded-xl border border-[#EFE3D7] bg-[#FFFDF9] px-3.5 text-xs">
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="inline-flex items-center gap-1.5 font-medium text-grey">
                      <Tag className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
                      Group
                    </dt>
                    <dd className="font-semibold text-charcoal">
                      {GROUP_LABELS[current.categoryGroup]}
                    </dd>
                  </div>

                  {activeIndex !== null && (
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="inline-flex items-center gap-1.5 font-medium text-grey">
                        <Layers className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
                        Position
                      </dt>
                      <dd className="font-semibold text-charcoal tabular-nums">
                        {activeIndex + 1} of {images.length}
                      </dd>
                    </div>
                  )}

                  {updatedLabel && (
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="inline-flex items-center gap-1.5 font-medium text-grey">
                        <Calendar className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
                        Updated
                      </dt>
                      <dd className="font-semibold text-charcoal">
                        {updatedLabel}
                      </dd>
                    </div>
                  )}
                </dl>

                {/* Thumbnail selector */}
                {images.length > 1 && (
                  <div>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-grey">
                      Browse Gallery
                    </p>
                    <div className="no-scrollbar flex gap-2 overflow-x-auto overscroll-x-contain pb-1 md:grid md:grid-cols-4 md:overflow-visible md:pb-0">
                      {images.map((img, idx) => {
                        const selected = idx === activeIndex;
                        return (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() => onChangeIndex(idx)}
                            aria-label={`View photo ${idx + 1}: ${img.altText}`}
                            aria-current={selected ? "true" : undefined}
                            className={`relative aspect-square w-14 shrink-0 overflow-hidden rounded-lg border-2 transition md:w-full ${
                              selected
                                ? "border-saffron ring-2 ring-saffron/25"
                                : "border-[#EFE3D7] opacity-75 hover:opacity-100"
                            }`}
                          >
                            <Image
                              src={img.imageUrl}
                              alt=""
                              fill
                              sizes="64px"
                              className="object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <p className="mt-5 hidden border-t border-[#F2E7DC] pt-3 text-[11px] text-grey md:block">
                Use ← / → arrow keys to browse · Esc to close
              </p>
            </aside>
          </div>
        </div>
      )}
    </dialog>
  );
}
