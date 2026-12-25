"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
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
      className="fixed left-1/2 top-3 z-[60] flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-saffron/40 bg-charcoal px-4 py-3 text-cream shadow-xl sm:top-4"
    >
      <div className="min-w-0">
        <p className="text-xs font-bold text-turmeric-soft">
          {isRequired ? "Update required" : "New update available"}
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-cream/85">
          Your cart and checkout details stay saved.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={handleUpdateNow}
          className="inline-flex items-center gap-1 rounded-full bg-saffron px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-saffron-deep"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Update
        </button>
        {!isRequired && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Update later"
            className="rounded-full p-1.5 text-cream/75 transition hover:bg-white/10 hover:text-cream"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
