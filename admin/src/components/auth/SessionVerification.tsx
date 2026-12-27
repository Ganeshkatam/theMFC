"use client";

import React from "react";
import { RefreshCw } from "lucide-react";

export function SessionVerification({
  timedOut = false,
  onRetry,
}: {
  timedOut?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#F7F5F2] px-6 py-12 text-[#20232B]">
      {/* Bottom-left food & burgundy corner accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 hidden select-none md:block"
      >
        <img
          src="/auth/completeplate.webp"
          alt=""
          width={620}
          height={440}
          className="h-auto w-[360px] object-contain object-left-bottom lg:w-[460px]"
        />
      </div>

      {/* Centered Loading Stack */}
      <div className="relative z-10 flex max-w-md flex-col items-center text-center">
        {/* MFC Logo + Tagline Lockup */}
        <img
          src="/images/mfc-admin-logo.webp"
          alt="MFC Admin — Manikanta Food Court"
          width={180}
          height={161}
          className="h-auto w-[136px] object-contain sm:w-[164px]"
        />

        {/* Heading & Subtitle */}
        <h1 className="mt-8 text-2xl font-bold tracking-tight text-[#241514] sm:text-[32px]">
          {timedOut ? "Session check timed out" : "Loading Admin Portal"}
        </h1>
        <p className="mt-1.5 text-sm text-[#666064] sm:text-base">
          {timedOut
            ? "Could not reach the server in time. Please try again."
            : "Preparing your MFC admin dashboard..."}
        </p>

        {/* Progress Bar or Timeout Retry */}
        {timedOut ? (
          onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#F05A0A] px-6 text-xs font-semibold text-white transition hover:bg-[#C94708]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry Verification
            </button>
          )
        ) : (
          <div className="mt-5 h-2 w-64 overflow-hidden rounded-full bg-[#F0E3D8] sm:w-80">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-[#F05A0A]" />
          </div>
        )}

        {/* Storefront Line Art */}
        <img
          src="/auth/home.webp"
          alt=""
          aria-hidden="true"
          width={360}
          height={190}
          className="mt-7 w-64 opacity-85 sm:w-80"
        />
      </div>
    </div>
  );
}
