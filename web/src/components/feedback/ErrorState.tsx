import React from "react";
import { AlertCircle } from "lucide-react";

export function ErrorState({
  title = "Something went wrong",
  message = "Something went wrong. Please try again.",
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="mfc-card-shadow rounded-[14px] border border-error/30 bg-surface p-8 text-center"
    >
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-error/10 text-error">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h2 className="font-serif text-xl font-semibold text-charcoal">
        {title}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-grey">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep"
        >
          Try Again
        </button>
      )}
    </div>
  );
}
