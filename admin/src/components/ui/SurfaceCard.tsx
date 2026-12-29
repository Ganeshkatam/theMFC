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
      ? "relative overflow-hidden border-[#E5530A] bg-[linear-gradient(135deg,#FF7E1A_0%,#F05A0A_56%,#D94607_100%)] text-white shadow-[0_10px_28px_rgba(240,90,10,0.28)]"
      : tone === "subtle"
      ? "border-border/80 bg-[#FAF6F1] shadow-[0_2px_10px_rgba(32,28,29,0.03)]"
      : "relative overflow-hidden border-border bg-card shadow-[0_2px_12px_rgba(32,28,29,0.04)]";
  return (
    <section
      data-gsap-stagger=""
      className={`rounded-[20px] border p-5 sm:p-6 ${toneClass} ${className}`}
    >
      {children}
    </section>
  );
}

export function WidgetHeader({
  title,
  subtitle,
  action,
  icon,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-3.5">
      <div className="flex items-start gap-2.5 min-w-0">
        {icon && (
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-[16px] font-bold tracking-[-0.015em] text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="min-w-0 max-w-full">{action}</div>}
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
  icon,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#DFD2C4] bg-[#FBF6F0] px-4 py-10 text-center">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-[radial-gradient(65%_120%_at_18%_100%,#F4E3D1_0%,transparent_72%),radial-gradient(65%_120%_at_84%_100%,#F4E3D1_0%,transparent_72%)] opacity-80"
      />
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 text-ink/75 shadow-xs">
        {icon || <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <p className="relative mt-3 text-sm font-bold text-ink">{title}</p>
      <p className="relative mt-1 max-w-sm text-xs text-muted">{description}</p>
      {action && <div className="relative mt-3">{action}</div>}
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
