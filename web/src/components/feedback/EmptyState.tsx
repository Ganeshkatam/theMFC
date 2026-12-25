import React from "react";
import Link from "next/link";

export function EmptyState({
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}) {
  return (
    <div className="mfc-card-shadow rounded-[14px] border border-border-warm bg-surface p-8 text-center">
      <h2 className="font-serif text-xl font-semibold text-charcoal">
        {title}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-grey">{description}</p>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && !actionHref && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
