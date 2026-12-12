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
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#FCF8F5] px-6 text-[#241514]">
      <div className="flex flex-col items-center text-center">
        <div className="flex items-center gap-3">
          <img
            src="/auth/mfc-logo.svg"
            alt="MFC"
            width={48}
            height={48}
            className="h-12 w-12"
          />
          <div className="text-left">
            <p className="text-3xl font-bold leading-none tracking-tight text-[#851D35]">
              MFC
            </p>
            <p className="mt-1 text-[10px] font-semibold tracking-[0.1em] text-[#851D35]">
              ADMIN PORTAL
            </p>
          </div>
        </div>

        {timedOut ? (
          <div className="mt-6 max-w-xs space-y-3">
            <p className="text-sm font-medium text-[#666064]">
              Could not reach the server in time.
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#851D35] px-5 text-xs font-semibold text-white transition hover:bg-[#70162B]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            )}
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-3">
            <div className="h-1 w-40 overflow-hidden rounded-full bg-[#EBE5E3]">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-[#851D35]" />
            </div>
            <p className="text-xs font-medium text-[#666064]">
              Verifying session…
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
