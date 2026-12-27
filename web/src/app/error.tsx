"use client";

import React from "react";
import { ServiceUnavailableView } from "@/components/feedback/ServiceUnavailableView";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ServiceUnavailableView onRetry={reset} />;
}
