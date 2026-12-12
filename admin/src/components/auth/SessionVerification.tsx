"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { AdminAuthLayout } from "./AdminAuthLayout";

export function SessionVerification({
  timedOut = false,
  onRetry,
}: {
  timedOut?: boolean;
  onRetry?: () => void;
}) {
  return (
    <AdminAuthLayout>
      <div className="rounded-[28px] border border-[#E7E1DE]/80 bg-white px-7 py-12 text-center shadow-[0_20px_60px_rgba(36,21,20,0.06)] sm:px-11 sm:py-14">
        <img
          src="/auth/mfc-logo.svg"
          alt="MFC"
          width={56}
          height={56}
          className="mx-auto h-14 w-14"
        />

        <h2 className="mt-5 text-2xl font-bold tracking-tight text-[#241514]">
          {timedOut ? "Session check timed out" : "Verifying admin session"}
        </h2>
        <p className="mt-2 text-sm text-[#666064]">
          {timedOut
            ? "We couldn't reach the authentication service in time. Please try again."
            : "Checking your credentials with Manikanta Food Court…"}
        </p>

        {timedOut ? (
          onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-6 inline-flex h-[48px] items-center gap-2 rounded-full bg-[#851D35] px-6 text-sm font-semibold text-white transition hover:bg-[#70162B]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry Verification
            </button>
          )
        ) : (
          <div className="mx-auto mt-7 h-1.5 w-48 overflow-hidden rounded-full bg-[#F4F0EF]">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-[#851D35]" />
          </div>
        )}
      </div>
    </AdminAuthLayout>
  );
}
