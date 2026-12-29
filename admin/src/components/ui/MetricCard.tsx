"use client";

import React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { SurfaceCard } from "./SurfaceCard";
import { AdminAnimatedNumber } from "@/components/motion/AdminMotion";

export function MetricCard({
  label,
  value,
  subtitle,
  deltaPercent,
  icon,
  watermark,
  loading = false,
  tone = "default",
}: {
  label: string;
  value: string;
  subtitle: string;
  deltaPercent?: number | null;
  icon?: React.ReactNode;
  watermark?: React.ReactNode;
  loading?: boolean;
  tone?: "default" | "warning" | "brand" | "success";
}) {
  const isHero = tone === "brand";

  const valueColor = isHero
    ? "text-white"
    : tone === "warning"
    ? "text-warning"
    : tone === "success"
    ? "text-success"
    : "text-ink";

  const iconTone = isHero
    ? "bg-white text-brand shadow-xs"
    : tone === "warning"
    ? "bg-[#FDF3E7] text-warning border border-[#F2DEC5]"
    : tone === "success"
    ? "bg-[#EAF6EE] text-success border border-[#C9E7D4]"
    : "bg-[#FBF2E9] text-ink/85 border border-[#EDE0D2]";

  return (
    <SurfaceCard
      tone={isHero ? "accent" : "default"}
      className="flex flex-col justify-between gap-4 transition-shadow hover:shadow-[0_6px_22px_rgba(28,31,38,0.08)]"
    >
      {watermark && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-2 right-3 select-none ${
            isHero ? "text-white/20" : "text-[#DFC4A8]/55"
          }`}
        >
          {watermark}
        </span>
      )}

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && (
            <span
              aria-hidden="true"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconTone}`}
            >
              {icon}
            </span>
          )}
          <span
            className={`text-[11px] font-bold uppercase tracking-[0.09em] ${
              isHero ? "text-white/95" : "text-ink/80"
            }`}
          >
            {label}
          </span>
        </div>
        {deltaPercent !== undefined && deltaPercent !== null && !loading && (
          <span
            className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
              isHero
                ? "border-white/30 bg-white/20 text-white"
                : deltaPercent > 0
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
        <div className="relative animate-pulse space-y-2 py-1">
          <div className={`h-9 w-28 rounded-lg ${isHero ? "bg-white/25" : "bg-subtle"}`} />
          <div className={`h-3 w-36 rounded-full ${isHero ? "bg-white/20" : "bg-subtle"}`} />
        </div>
      ) : (
        <div className="relative">
          <p
            className={`leading-none tracking-[-0.03em] tabular-nums ${
              isHero
                ? "text-[36px] sm:text-[40px] font-extrabold"
                : "text-[30px] sm:text-[34px] font-extrabold"
            } ${valueColor}`}
          >
            <AdminAnimatedNumber value={value} />
          </p>
          <p
            className={`mt-3 text-xs ${
              isHero ? "text-white/90" : "text-muted"
            }`}
          >
            {subtitle}
          </p>
        </div>
      )}
    </SurfaceCard>
  );
}
