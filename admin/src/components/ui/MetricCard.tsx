"use client";

import React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { SurfaceCard } from "./SurfaceCard";

export function MetricCard({
  label,
  value,
  subtitle,
  deltaPercent,
  icon,
  loading = false,
  tone = "default",
}: {
  label: string;
  value: string;
  subtitle: string;
  deltaPercent?: number | null;
  icon?: React.ReactNode;
  loading?: boolean;
  tone?: "default" | "warning" | "brand" | "success";
}) {
  const valueColor =
    tone === "brand"
      ? "text-ink"
      : tone === "warning"
      ? "text-warning"
      : tone === "success"
      ? "text-success"
      : "text-ink";

  const iconTone =
    tone === "brand"
      ? "bg-brand text-white shadow-xs"
      : tone === "warning"
      ? "bg-[#FDF3E7] text-warning border border-[#F4DEC0]"
      : tone === "success"
      ? "bg-[#EAF6EE] text-success border border-[#C9E7D4]"
      : "bg-subtle text-ink border border-border/80";

  return (
    <SurfaceCard
      tone={tone === "brand" ? "accent" : "default"}
      className="flex flex-col justify-between gap-4 transition-shadow hover:shadow-[0_2px_6px_rgba(28,31,38,0.06),0_12px_28px_rgba(28,31,38,0.06)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <span
              aria-hidden="true"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconTone}`}
            >
              {icon}
            </span>
          )}
          <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">
            {label}
          </span>
        </div>
        {deltaPercent !== undefined && deltaPercent !== null && !loading && (
          <span
            className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
              deltaPercent > 0
                ? "border-[#C9E7D4] bg-[#EAF6EE] text-success"
                : deltaPercent < 0
                ? "border-[#F3C8CD] bg-[#FCECED] text-error"
                : "border-border bg-subtle text-muted"
            }`}
          >
            {deltaPercent > 0 ? (
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            ) : deltaPercent < 0 ? (
              <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Minus className="h-3 w-3" aria-hidden="true" />
            )}
            {deltaPercent > 0 ? `+${deltaPercent}%` : `${deltaPercent}%`}
          </span>
        )}
      </div>

      {loading ? (
        <div className="animate-pulse space-y-2 py-1">
          <div className="h-9 w-28 rounded-lg bg-subtle" />
          <div className="h-3 w-36 rounded-full bg-subtle" />
        </div>
      ) : (
        <div>
          <p
            className={`leading-none tracking-[-0.03em] tabular-nums ${
              tone === "brand"
                ? "text-[34px] sm:text-[36px] font-extrabold"
                : "text-[28px] sm:text-[30px] font-bold"
            } ${valueColor}`}
          >
            {value}
          </p>
          <p className="mt-2.5 border-t border-border/60 pt-2 text-xs text-muted">
            {subtitle}
          </p>
        </div>
      )}
    </SurfaceCard>
  );
}
