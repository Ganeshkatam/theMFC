"use client";

import React from "react";
import { ErrorState } from "@/components/feedback/ErrorState";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 sm:px-6">
      <ErrorState
        title="Something went wrong"
        message="Something went wrong. Please try again."
        onRetry={reset}
      />
    </div>
  );
}
