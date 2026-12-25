"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { NormalizedGalleryImage } from "@/lib/galleryCore";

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

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-label={current ? `Photo viewer: ${current.altText}` : "Photo viewer"}
      onClose={handleClose}
      className="m-auto max-h-[92vh] w-[min(96vw,1080px)] overflow-visible rounded-2xl border border-white/15 bg-[#18181B] p-0 text-white shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-xs"
    >
      {current && (
        <div className="relative flex flex-col">
          {/* Top bar */}
          <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-5">
            <h1 className="truncate text-sm font-semibold text-white">
              {current.altText}
            </h1>
            <div className="flex shrink-0 items-center gap-3">
              {images.length > 1 && activeIndex !== null && (
                <span className="text-xs font-medium text-white/70 tabular-nums">
                  {activeIndex + 1} / {images.length}
                </span>
              )}
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Close photo viewer"
                autoFocus
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-saffron focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Image area */}
          <div className="relative flex h-[62vh] min-h-[280px] w-full items-center justify-center bg-[#121214] sm:h-[70vh]">
            <Image
              src={current.imageUrl}
              alt={current.altText}
              fill
              sizes="(max-width: 768px) 96vw, 1080px"
              className="object-contain"
              priority
            />

            {canNavigate && activeIndex !== null && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onChangeIndex((activeIndex - 1 + images.length) % images.length)
                  }
                  aria-label="Previous photo"
                  className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-saffron focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeIndex((activeIndex + 1) % images.length)}
                  aria-label="Next photo"
                  className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-saffron focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>

          {/* Caption bar */}
          {current.caption && (
            <div className="border-t border-white/10 px-4 py-3 text-xs leading-relaxed text-white/85 sm:px-5 sm:text-sm">
              {current.caption}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
