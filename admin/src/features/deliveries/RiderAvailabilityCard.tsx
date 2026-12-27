"use client";

import React from "react";
import { BarChart3 } from "lucide-react";
import type { DeliveryMetrics } from "./deliveryTypes";

interface RiderAvailabilityCardProps {
  metrics: DeliveryMetrics;
  loading: boolean;
  subtitle: string;
  onFilterStatus?: (status: "online" | "offline") => void;
}

export function RiderAvailabilityCard({
  metrics,
  loading,
  subtitle,
  onFilterStatus,
}: RiderAvailabilityCardProps) {
  const total = metrics.totalRiders;
  const radius = 52;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;
  const onlineFraction = total > 0 ? metrics.onlineRiders / total : 0;
  const onlineDash = onlineFraction * circumference;

  return (
    <section className="flex h-full flex-col rounded-2xl border border-border bg-white p-5 shadow-[0_1px_6px_rgba(28,31,38,0.03)]">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
          <BarChart3 className="h-4 w-4" aria-hidden={true} />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-tight text-ink">
            Rider Availability
          </h2>
          <p className="truncate text-xs text-muted">{subtitle}</p>
        </div>
      </div>

      <div className="mt-5 flex flex-1 flex-col items-center justify-center gap-5 sm:flex-row sm:gap-6">
        <div className="relative flex h-[136px] w-[136px] shrink-0 items-center justify-center">
          <svg
            width="136"
            height="136"
            viewBox="0 0 136 136"
            className="-rotate-90"
            role="img"
            aria-label={
              total === 0
                ? "No riders registered"
                : `${metrics.onlineRiders} of ${total} riders online`
            }
          >
            <circle
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke="#E6E1DB"
              strokeWidth={strokeWidth}
            />
            {!loading && onlineDash > 0 && (
              <circle
                cx="68"
                cy="68"
                r={radius}
                fill="none"
                stroke="#1F7A44"
                strokeWidth={strokeWidth}
                strokeDasharray={`${onlineDash} ${circumference}`}
                strokeLinecap="butt"
              />
            )}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-extrabold leading-none tabular-nums text-ink">
              {loading ? "—" : total}
            </span>
            <span className="mt-1 text-xs font-medium text-muted">
              {total === 1 ? "Rider" : "Riders"}
            </span>
          </div>
        </div>

        <div className="w-full max-w-[200px] space-y-2.5 text-sm">
          <button
            type="button"
            disabled={!onFilterStatus}
            onClick={() => onFilterStatus?.("online")}
            className="flex w-full items-center justify-between rounded-xl border border-transparent px-2.5 py-1.5 text-left transition hover:border-border hover:bg-subtle/50 disabled:cursor-default"
          >
            <span className="flex items-center gap-2 font-medium text-ink">
              <span className="h-2.5 w-2.5 rounded-full bg-success" aria-hidden="true" />
              Online
            </span>
            <span className="font-bold tabular-nums text-ink">
              {loading ? "—" : metrics.onlineRiders}
            </span>
          </button>

          <button
            type="button"
            disabled={!onFilterStatus}
            onClick={() => onFilterStatus?.("offline")}
            className="flex w-full items-center justify-between rounded-xl border border-transparent px-2.5 py-1.5 text-left transition hover:border-border hover:bg-subtle/50 disabled:cursor-default"
          >
            <span className="flex items-center gap-2 font-medium text-muted">
              <span className="h-2.5 w-2.5 rounded-full bg-[#CFC8BF]" aria-hidden="true" />
              Offline
            </span>
            <span className="font-bold tabular-nums text-ink">
              {loading ? "—" : metrics.offlineRiders}
            </span>
          </button>

          {metrics.inactiveRiders > 0 && (
            <div className="flex items-center justify-between border-t border-border/70 px-2.5 pt-2 text-xs text-muted">
              <span>Suspended / Revoked</span>
              <span className="font-semibold tabular-nums text-error">
                {metrics.inactiveRiders}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
