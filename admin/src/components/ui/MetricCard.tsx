"use client";

import React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { SurfaceCard } from "./SurfaceCard";

export function MetricCard({
  label,
  value,
  subtitle,
  deltaPercent,
  loading = false,
  tone = "default",
}: {
  label: string;
  value: string;
  subtitle: string;
  deltaPercent?: number | null;
  loading?: boolean;
  tone?: "default" | "warning" | "brand";
}) {
  const valueColor =
    tone === "brand"
      ? "text-brand"
      : tone === "warning"
      ? "text-warning"
      : "text-ink";

  return (
    <SurfaceCard className="flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">
          {label}
        </span>
        {deltaPercent !== undefined && deltaPercent !== null && !loading && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
              deltaPercent > 0
                ? "bg-[#EAF6EE] text-success"
                : deltaPercent < 0
                ? "bg-[#FCECED] text-error"
                : "bg-subtle text-muted"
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
          <div className="h-8 w-28 rounded-lg bg-subtle" />
          <div className="h-3 w-36 rounded-full bg-subtle" />
        </div>
      ) : (
        <div>
          <p className={`text-[30px] font-bold leading-tight tracking-tight tabular-nums ${valueColor}`}>
            {value}
          </p>
          <p className="mt-1 text-xs text-muted">{subtitle}</p>
        </div>
      )}
    </SurfaceCard>
  );
}
