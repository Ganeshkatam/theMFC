"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { getPublicApiBase } from "@/lib/env";
import { isSecureOriginOrLocal, WEB_CACHE_TTLS } from "@/lib/cacheConfig";
import {
  BEFORE_UPDATE_EVENT,
  canReloadForChunkError,
  evaluateDeploymentUpdate,
  SCROLL_RESTORE_KEY,
  type UpdateStatus,
} from "@/lib/deploymentUpdateCore";

const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "local";
const CHUNK_RELOAD_KEY = "mfc_chunk_reload_at";

function flushBeforeUpdateAndSaveScroll() {
  try {
    window.dispatchEvent(new Event(BEFORE_UPDATE_EVENT));
  } catch {
    // Best-effort draft flush
  }
  try {
    window.sessionStorage.setItem(SCROLL_RESTORE_KEY, String(Math.round(window.scrollY)));
  } catch {
    // Ignore storage restrictions
  }
}

function triggerChunkRecoveryReload() {
  try {
    const last = window.sessionStorage.getItem(CHUNK_RELOAD_KEY);
    if (!canReloadForChunkError(last, Date.now(), WEB_CACHE_TTLS.chunkReloadCooldownMs)) {
      return;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // Proceed if storage unavailable
  }
  flushBeforeUpdateAndSaveScroll();
  window.location.reload();
}

export function DeploymentNotifier() {
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>("noop");
  const [dismissed, setDismissed] = useState(false);
  const pendingUpdateRef = useRef<UpdateStatus>("noop");
  const initialApiReleaseRef = useRef<string | null>(null);
  const lastCheckedRef = useRef(0);

  // Restore scroll position once after an update reload
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(SCROLL_RESTORE_KEY);
      if (saved !== null) {
        window.sessionStorage.removeItem(SCROLL_RESTORE_KEY);
        const y = Number(saved);
        if (Number.isFinite(y) && y > 0) {
          window.requestAnimationFrame(() => window.scrollTo(0, y));
        }
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  useEffect(() => {
    const apiBase = getPublicApiBase();
    const canCallApiVersion = isSecureOriginOrLocal(apiBase);

    const checkDeployments = async (force = false) => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (!force && now - lastCheckedRef.current < WEB_CACHE_TTLS.deploymentCheckThrottleMs) {
        return;
      }
      lastCheckedRef.current = now;

      try {
        const [appRes, apiRes] = await Promise.all([
          fetch("/version", {
            cache: "no-store",
            signal: AbortSignal.timeout(WEB_CACHE_TTLS.apiRequestTimeoutMs),
          }),
          canCallApiVersion
            ? fetch(`${apiBase}/version`, {
                cache: "no-store",
                headers: { "X-Client-Version": CLIENT_BUILD_ID },
                signal: AbortSignal.timeout(WEB_CACHE_TTLS.apiRequestTimeoutMs),
              })
            : Promise.resolve(null),
        ]);

        const appData = appRes.ok
          ? ((await appRes.json()) as { buildId?: string })
          : null;
        const apiData =
          apiRes && apiRes.ok
            ? ((await apiRes.json()) as { releaseId?: string })
            : null;

        const decision = evaluateDeploymentUpdate({
          clientBuildId: CLIENT_BUILD_ID,
          serverBuildId: appData?.buildId ?? null,
          apiStatus: apiRes?.status ?? null,
          apiReleaseId: apiData?.releaseId ?? null,
          initialApiReleaseId: initialApiReleaseRef.current,
        });

        initialApiReleaseRef.current = decision.nextInitialApiReleaseId;

        if (decision.status !== "noop") {
          const escalated =
            decision.status === "required" && pendingUpdateRef.current !== "required";
          pendingUpdateRef.current = decision.status;
          setUpdateStatus(decision.status);
          if (escalated) setDismissed(false);
        }
      } catch {
        // Ignore transient network failures
      }
    };

    void checkDeployments();

    const timer = window.setInterval(() => {
      void checkDeployments();
    }, WEB_CACHE_TTLS.deploymentVersionPollMs);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkDeployments();
      }
    };
    const onOnline = () => {
      void checkDeployments(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);

    // Smooth full-page update on next internal link click (never interrupts /checkout)
    const onLinkClick = (e: MouseEvent) => {
      if (pendingUpdateRef.current === "noop") return;
      if (window.location.pathname.startsWith("/checkout")) return;

      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("http")) return;

      e.preventDefault();
      flushBeforeUpdateAndSaveScroll();
      window.location.assign(href);
    };
    document.addEventListener("click", onLinkClick, true);

    // Missing-chunk safety net with loop breaker & draft flush
    const isChunkError = (msg: string) =>
      msg.includes("ChunkLoadError") ||
      msg.includes("Loading chunk") ||
      msg.includes("Failed to fetch dynamically imported module");

    const onError = (event: ErrorEvent) => {
      if (isChunkError(String(event.message || ""))) {
        triggerChunkRecoveryReload();
      }
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isChunkError(String(event.reason || ""))) {
        triggerChunkRecoveryReload();
      }
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("click", onLinkClick, true);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  const handleUpdateNow = useCallback(() => {
    flushBeforeUpdateAndSaveScroll();
    window.location.reload();
  }, []);

  if (updateStatus === "noop" || (dismissed && updateStatus !== "required")) {
    return null;
  }

  const isRequired = updateStatus === "required";

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 top-3 z-[60] w-[calc(100%-1.5rem)] max-w-4xl -translate-x-1/2 rounded-2xl border border-saffron bg-[#FFF6EC] px-4 py-3.5 text-charcoal shadow-[0_12px_32px_rgba(24,24,27,0.12)] sm:top-4 sm:px-6 sm:py-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <div className="flex items-center gap-3.5 sm:gap-5">
          {/* Rounded-square orange MFC mark */}
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-saffron text-white shadow-xs sm:h-14 sm:w-14"
          >
            <svg
              viewBox="0 0 24 10"
              fill="none"
              className="mb-0.5 h-2.5 w-6 text-white"
            >
              <path
                d="M7 9C5.5 7 8.5 4.5 7 1.5M12 9C10.5 7 13.5 4.5 12 1.5M17 9C15.5 7 18.5 4.5 17 1.5"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-[13px] font-extrabold leading-none tracking-tight sm:text-[15px]">
              MFC
            </span>
          </div>

          <span
            aria-hidden="true"
            className="hidden h-11 w-px shrink-0 bg-charcoal/20 sm:block"
          />

          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-snug tracking-tight text-charcoal sm:text-[19px]">
              {isRequired
                ? "A required update for MFC is available."
                : "A new version of MFC is available."}
            </p>
            <p className="mt-0.5 text-xs leading-snug text-grey sm:text-[14px]">
              {isRequired
                ? "Please update now to continue using the latest features and improvements."
                : "Update now to get the latest features and improvements."}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={handleUpdateNow}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl bg-saffron px-5 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:flex-none sm:px-6"
          >
            Update Now
          </button>
          {!isRequired && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-charcoal/80 bg-white px-5 py-2 text-sm font-bold text-charcoal transition hover:bg-[#FAF1E4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal sm:px-6"
            >
              Later
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
