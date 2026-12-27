"use client";

import React from "react";
import { Home, RefreshCw } from "lucide-react";

export function ServiceUnavailableView({
  title = "We\u2019re facing a temporary service issue.",
  description = "Our services are currently unavailable. Please try again in a few moments.",
  onRetry,
  homeHref = "/",
  fullScreen = false,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  homeHref?: string;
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
        fullScreen ? "min-h-dvh py-12" : "min-h-[68vh] py-16 sm:py-20"
      }`}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/empty/service-unavailable.webp"
          alt="Manikanta Food Court storefront with Temporarily Unavailable sign"
          width={960}
          height={500}
          decoding="async"
          className="h-auto w-full max-w-[330px] select-none object-contain sm:max-w-[420px]"
        />

        <h1 className="mt-4 text-balance font-serif text-[30px] font-bold leading-[1.15] tracking-[-0.015em] text-[#241309] sm:text-[42px]">
          {title}
        </h1>

        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#52525B] sm:text-[17px]">
          {description}
        </p>

        <div className="mt-8 flex w-full max-w-[320px] flex-col items-center justify-center gap-3.5 sm:max-w-none sm:flex-row sm:gap-4">
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-saffron px-8 text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(234,88,12,0.22)] transition hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:w-auto"
          >
            <RefreshCw className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
            <span>Try Again</span>
          </button>

          <a
            href={homeHref}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-saffron bg-white px-8 text-[15px] font-bold text-saffron transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:w-auto"
          >
            <Home className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
            <span>Go to Home</span>
          </a>
        </div>
      </div>
    </main>
  );
}
