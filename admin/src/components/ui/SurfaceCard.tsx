"use client";

import React from "react";
import { AlertCircle, Inbox, RefreshCw } from "lucide-react";

export function SurfaceCard({
  children,
  className = "",
  tone = "default",
}: {
  children: React.ReactNode;
  className?: string;
  tone?: "default" | "accent" | "subtle";
}) {
  const toneClass =
    tone === "accent"
      ? "relative overflow-hidden border-border bg-[linear-gradient(180deg,#FFF6EF_0%,#FFFFFF_62%)]"
      : tone === "subtle"
      ? "border-border/80 bg-[#FAF8F5]"
      : "border-border bg-card";
  return (
    <section
      className={`rounded-2xl border p-5 sm:p-6 shadow-[0_1px_2px_rgba(28,31,38,0.05),0_8px_24px_rgba(28,31,38,0.04)] ${toneClass} ${className}`}
    >
      {tone === "accent" && (
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-brand" />
      )}
      {children}
    </section>
  );
}

export function WidgetHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-border/75 pb-3.5">
      <div>
        <h2 className="text-[16px] font-bold tracking-[-0.015em] text-ink">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

const ORDER_STATUS_TONES: Record<string, string> = {
  SUBMITTED: "bg-[#FDF3E7] text-[#B36A16] border-[#F4DEC0]",
  ACCEPTED: "bg-[#EAF6EE] text-[#24834A] border-[#C9E7D4]",
  REJECTED: "bg-[#FCECED] text-[#B42332] border-[#F3C8CD]",
};

export function StatusBadge({ status }: { status: string }) {
  const tone =
    ORDER_STATUS_TONES[status] ||
    "bg-subtle text-ink border-border";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${tone}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function DashboardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="animate-pulse space-y-3 py-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`h-4 rounded-full bg-subtle ${
            idx === 0 ? "w-3/4" : idx === lines - 1 ? "w-1/2" : "w-full"
          }`}
        />
      ))}
    </div>
  );
}

export function DashboardEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-subtle/40 px-4 py-8 text-center">
      <Inbox className="h-6 w-6 text-muted" aria-hidden="true" />
      <p className="mt-2.5 text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-xs text-muted">{description}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function DashboardErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-[#F3C8CD] bg-[#FCECED]/60 px-4 py-6 text-center"
    >
      <AlertCircle className="h-5 w-5 text-error" aria-hidden="true" />
      <p className="mt-2 text-sm font-medium text-error">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}
