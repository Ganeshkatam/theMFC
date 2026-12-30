"use client";

import React from "react";
import "./globals.css";
import { ServiceUnavailableView } from "@/components/feedback/ServiceUnavailableView";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-white text-[#241309]">
        <ServiceUnavailableView fullScreen onRetry={reset} />
      </body>
    </html>
  );
}
