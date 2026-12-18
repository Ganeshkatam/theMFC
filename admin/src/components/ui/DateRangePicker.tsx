"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, ChevronDown } from "lucide-react";

interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onApply: (startDate: string, endDate: string) => void;
}

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatReadable(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getPresetRange(days: number): { start: string; end: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));
  return { start: toIsoDate(start), end: toIsoDate(end) };
}

function getThisMonthRange(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return { start: toIsoDate(start), end: toIsoDate(now) };
}

export function DateRangePicker({
  startDate,
  endDate,
  onApply,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
  }, [startDate, endDate, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const isDraftValid =
    Boolean(draftStart) && Boolean(draftEnd) && draftStart <= draftEnd;

  const hasValidSelection =
    Boolean(startDate) && Boolean(endDate) && startDate <= endDate;

  const label = hasValidSelection
    ? `${formatReadable(startDate)} – ${formatReadable(endDate)}`
    : "Select date range";

  const applyPreset = (start: string, end: string) => {
    setDraftStart(start);
    setDraftEnd(end);
    onApply(start, end);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
          open
            ? "border-brand bg-brand-soft/40 text-brand"
            : "border-border bg-card text-ink hover:bg-subtle"
        }`}
      >
        <Calendar className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
        <span>{label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Custom date range"
          className="absolute right-0 top-full z-40 mt-2 w-[300px] rounded-2xl border border-border bg-card p-4 shadow-lg"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Quick Presets
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                const r = getPresetRange(7);
                applyPreset(r.start, r.end);
              }}
              className="rounded-full border border-border bg-subtle px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-brand-soft hover:text-brand"
            >
              Last 7 days
            </button>
            <button
              type="button"
              onClick={() => {
                const r = getPresetRange(14);
                applyPreset(r.start, r.end);
              }}
              className="rounded-full border border-border bg-subtle px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-brand-soft hover:text-brand"
            >
              Last 14 days
            </button>
            <button
              type="button"
              onClick={() => {
                const r = getPresetRange(30);
                applyPreset(r.start, r.end);
              }}
              className="rounded-full border border-border bg-subtle px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-brand-soft hover:text-brand"
            >
              Last 30 days
            </button>
            <button
              type="button"
              onClick={() => {
                const r = getThisMonthRange();
                applyPreset(r.start, r.end);
              }}
              className="rounded-full border border-border bg-subtle px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-brand-soft hover:text-brand"
            >
              This month
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-3">
            <div>
              <label
                htmlFor="mfc-range-start"
                className="mb-1 block text-[11px] font-semibold text-ink"
              >
                Start date
              </label>
              <input
                id="mfc-range-start"
                type="date"
                value={draftStart}
                max={draftEnd || undefined}
                onChange={(e) => setDraftStart(e.target.value)}
                className="w-full rounded-xl border border-border bg-subtle/40 px-3 py-2 text-xs font-medium text-ink outline-none transition focus:border-brand focus:bg-card"
              />
            </div>

            <div>
              <label
                htmlFor="mfc-range-end"
                className="mb-1 block text-[11px] font-semibold text-ink"
              >
                End date
              </label>
              <input
                id="mfc-range-end"
                type="date"
                value={draftEnd}
                min={draftStart || undefined}
                onChange={(e) => setDraftEnd(e.target.value)}
                className="w-full rounded-xl border border-border bg-subtle/40 px-3 py-2 text-xs font-medium text-ink outline-none transition focus:border-brand focus:bg-card"
              />
            </div>
          </div>

          {draftStart && draftEnd && draftStart > draftEnd && (
            <p className="mt-2 text-[11px] font-medium text-error">
              Start date must be on or before end date.
            </p>
          )}

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!isDraftValid}
              onClick={() => {
                onApply(draftStart, draftEnd);
                setOpen(false);
              }}
              className="rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-hover disabled:opacity-50"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
