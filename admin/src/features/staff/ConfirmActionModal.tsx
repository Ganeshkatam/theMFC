"use client";

import React, { useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmActionModalProps {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "danger" | "warning";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmActionModal({
  title,
  description,
  confirmLabel,
  tone = "danger",
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-action-title"
        aria-describedby="confirm-action-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 px-6 pt-5">
          <div className="flex items-start gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                tone === "warning"
                  ? "bg-[#FFF4E5] text-[#9A4D00]"
                  : "bg-[#FCECED] text-[#991B1B]"
              }`}
            >
              <AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="confirm-action-title" className="text-base font-bold text-ink">
                {title}
              </h2>
              <p id="confirm-action-desc" className="mt-1 text-xs leading-relaxed text-muted">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation"
            className="rounded-full p-1 text-muted hover:bg-subtle hover:text-ink disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-border bg-subtle/40 px-6 py-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`rounded-full px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-55 ${
              tone === "warning"
                ? "bg-[#C26A00] hover:brightness-95"
                : "bg-[#C22B3B] hover:brightness-95"
            }`}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
