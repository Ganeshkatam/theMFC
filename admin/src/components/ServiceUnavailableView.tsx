"use client";

import React from "react";
import { Home, RefreshCw } from "lucide-react";

export function ServiceUnavailableView({
  title = "We\u2019re facing a temporary service issue.",
  description = "Our services are currently unavailable. Please try again in a few moments.",
  onRetry,
  homeHref = "/",
  homeLabel = "Go to Dashboard",
  fullScreen = false,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  homeHref?: string;
  homeLabel?: string;
  fullScreen?: boolean;
}) {
  const handleRetry = () => {
    if (onRetry) {
      onRetry();
      return;
    }
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  return (
    <main
      role="alert"
      className={`flex w-full flex-col items-center justify-center bg-white px-6 text-center ${
        fullScreen ? "min-h-dvh py-12" : "min-h-[70vh] py-16 sm:py-20"
      }`}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/service-unavailable.webp"
          alt="Manikanta Food Court storefront with Temporarily Unavailable sign"
          width={960}
          height={500}
          decoding="async"
          className="h-auto w-full max-w-[330px] select-none object-contain sm:max-w-[420px]"
        />

        <h1 className="mt-4 text-balance text-[28px] font-bold leading-[1.16] tracking-tight text-[#241514] sm:text-[38px]">
          {title}
        </h1>

        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#666064] sm:text-[16.5px]">
          {description}
        </p>

        <div className="mt-8 flex w-full max-w-[320px] flex-col items-center justify-center gap-3.5 sm:max-w-none sm:flex-row sm:gap-4">
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-brand px-8 text-[15px] font-semibold text-white shadow-[0_8px_20px_rgba(240,90,10,0.22)] transition hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:w-auto"
          >
            <RefreshCw className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
            <span>Try Again</span>
          </button>

          <a
            href={homeHref}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-brand bg-white px-8 text-[15px] font-semibold text-brand transition hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:w-auto"
          >
            <Home className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
            <span>{homeLabel}</span>
          </a>
        </div>
      </div>
    </main>
  );
}
