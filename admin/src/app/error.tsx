"use client";

import React from "react";
import { ServiceUnavailableView } from "@/components/ServiceUnavailableView";

export default function AdminError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ServiceUnavailableView onRetry={reset} />;
}
