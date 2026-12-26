import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin, Search, UtensilsCrossed } from "lucide-react";

export type EmptyStateVariant =
  | "default"
  | "orders"
  | "reservations"
  | "addresses"
  | "notifications"
  | "results";

const VARIANT_IMAGES: Record<Exclude<EmptyStateVariant, "default">, { src: string; width: number; height: number }> = {
  orders: { src: "/images/empty/no-orders.webp", width: 1246, height: 1222 },
  reservations: { src: "/images/empty/no-reservations.webp", width: 1254, height: 1290 },
  addresses: { src: "/images/empty/no-addresses.webp", width: 1542, height: 1210 },
  notifications: { src: "/images/empty/no-notifications.webp", width: 1196, height: 1148 },
  results: { src: "/images/empty/no-results.webp", width: 1588, height: 1018 },
};

const VARIANT_ICONS: Record<Exclude<EmptyStateVariant, "default" | "notifications">, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  orders: UtensilsCrossed,
  reservations: CalendarDays,
  addresses: MapPin,
  results: Search,
};

export function EmptyState({
  variant = "default",
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  actionVariant,
  compact = false,
  flat = false,
}: {
  variant?: EmptyStateVariant;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  actionVariant?: "primary" | "outline";
  compact?: boolean;
  flat?: boolean;
}) {
  const artwork = variant !== "default" ? VARIANT_IMAGES[variant] : null;
  const resolvedVariant: "primary" | "outline" =
    actionVariant ?? (variant === "orders" ? "primary" : "outline");
  const ActionIcon =
    variant !== "default" && variant !== "notifications"
      ? VARIANT_ICONS[variant]
      : null;

  const buttonClasses =
    resolvedVariant === "primary"
      ? "mt-5 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-6 py-2 text-sm font-bold text-white shadow-[0_6px_16px_rgba(194,65,12,0.24)] transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
      : "mt-5 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border-[1.5px] border-[#D98249] bg-[#FFFCF8] px-6 py-2 text-sm font-bold text-[#C2410C] transition hover:bg-[#FFF1E1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron";

  return (
    <div
      className={
        flat
          ? `px-4 ${compact ? "py-5" : "py-8"} text-center`
          : `rounded-2xl border border-[#EFE1D2] bg-[#FFFCF8] ${
              compact ? "px-5 py-6" : "px-6 py-9"
            } text-center shadow-[0_4px_18px_rgba(36,19,9,0.04)]`
      }
    >
      {artwork && (
        <div
          className={`mx-auto ${compact ? "mb-2 w-28 sm:w-32" : "mb-3 w-40 sm:w-44"}`}
        >
          <Image
            src={artwork.src}
            alt=""
            width={artwork.width}
            height={artwork.height}
            unoptimized
            aria-hidden="true"
            className="mx-auto h-auto w-full select-none object-contain"
          />
        </div>
      )}

      <h2
        className={`text-balance font-serif font-bold text-[#241309] ${
          compact ? "text-xl" : "text-2xl"
        }`}
      >
        {title}
      </h2>
      <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-[#574E45]">
        {description}
      </p>

      {actionLabel && actionHref && (
        <Link href={actionHref} className={buttonClasses}>
          {ActionIcon && <ActionIcon className="h-4 w-4 shrink-0" aria-hidden={true} />}
          <span>{actionLabel}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      )}
      {actionLabel && onAction && !actionHref && (
        <button type="button" onClick={onAction} className={buttonClasses}>
          {ActionIcon && <ActionIcon className="h-4 w-4 shrink-0" aria-hidden={true} />}
          <span>{actionLabel}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
