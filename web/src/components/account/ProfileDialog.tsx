"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface ProfileDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Accessible native <dialog> modal wrapper following Modern Web Guidance:
 * uses showModal(), native top-layer focus/Esc handling, and overscroll containment
 * without locking body overflow.
 */
export function ProfileDialog({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-lg",
  children,
}: ProfileDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    if (!inside) {
      dialog.close();
    }
  };

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClick={handleBackdropClick}
      className={`mfc-profile-dialog no-scrollbar m-auto w-[calc(100%-24px)] ${maxWidthClass} max-h-[90dvh] overflow-y-auto rounded-[24px] border border-[#EEDEC9] bg-[#FFFCF8] p-0 text-[#241309] shadow-[0_24px_64px_rgba(36,19,9,0.24)] backdrop:bg-[#241309]/45 backdrop:backdrop-blur-[2px]`}
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#EFE1D2] bg-[#FFFCF8]/95 px-5 py-4 backdrop-blur-sm sm:px-6">
        <div className="min-w-0">
          <h1 id={titleId} className="font-serif text-xl font-bold text-[#241309] sm:text-2xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#574E45]">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          aria-label={`Close ${title}`}
          onClick={() => dialogRef.current?.close()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#EFE1D2] bg-white text-[#574E45] transition hover:border-[#D98249] hover:text-[#241309] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </dialog>
  );
}
