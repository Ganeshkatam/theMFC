"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { getPublicApiBase } from "@/lib/env";

const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "local";
const THROTTLE_MS = 60_000;
const INTERVAL_MS = 5 * 60_000;
const CHUNK_RELOAD_KEY = "mfc_chunk_reload_at";
const CHUNK_COOLDOWN_MS = 30_000;

function triggerChunkRecoveryReload() {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
    if (Date.now() - last < CHUNK_COOLDOWN_MS) return;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // Proceed if storage unavailable
  }
  window.location.reload();
}

export function DeploymentNotifier() {
  const pathname = usePathname();
  const pendingUpdateRef = useRef(false);
  const initialApiReleaseRef = useRef<string | null>(null);
  const lastCheckedRef = useRef(0);

  useEffect(() => {
    const apiBase = getPublicApiBase();

    const checkDeployments = async () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastCheckedRef.current < THROTTLE_MS) return;
      lastCheckedRef.current = now;

      try {
        const [appRes, apiRes] = await Promise.all([
          fetch("/version", { cache: "no-store" }),
          fetch(`${apiBase}/version`, {
            cache: "no-store",
            headers: { "X-Client-Version": CLIENT_BUILD_ID },
          }),
        ]);

        if (appRes.ok) {
          const appData = (await appRes.json()) as { buildId?: string };
          if (
            appData.buildId &&
            CLIENT_BUILD_ID &&
            appData.buildId !== CLIENT_BUILD_ID &&
            !CLIENT_BUILD_ID.startsWith("local")
          ) {
            pendingUpdateRef.current = true;
            return;
          }
        }

        if (apiRes.status === 426) {
          pendingUpdateRef.current = true;
          return;
        }

        if (apiRes.ok) {
          const apiData = (await apiRes.json()) as { releaseId?: string };
          if (apiData.releaseId) {
            if (initialApiReleaseRef.current === null) {
              initialApiReleaseRef.current = apiData.releaseId;
            } else if (initialApiReleaseRef.current !== apiData.releaseId) {
              pendingUpdateRef.current = true;
            }
          }
        }
      } catch {
        // Ignore transient network failures
      }
    };

    void checkDeployments();

    const timer = window.setInterval(() => {
      void checkDeployments();
    }, INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkDeployments();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    // Silent full-page navigation on next internal link click (never mid-checkout)
    const onLinkClick = (e: MouseEvent) => {
      if (!pendingUpdateRef.current) return;
      if (window.location.pathname.startsWith("/checkout")) return;

      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("http")) return;

      e.preventDefault();
      window.location.assign(href);
    };
    document.addEventListener("click", onLinkClick, true);

    // Missing-chunk safety net with 30s loop breaker
    const onError = (event: ErrorEvent) => {
      const msg = String(event.message || "");
      if (
        msg.includes("ChunkLoadError") ||
        msg.includes("Loading chunk") ||
        msg.includes("Failed to fetch dynamically imported module")
      ) {
        triggerChunkRecoveryReload();
      }
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const msg = String(event.reason || "");
      if (
        msg.includes("ChunkLoadError") ||
        msg.includes("Loading chunk") ||
        msg.includes("Failed to fetch dynamically imported module")
      ) {
        triggerChunkRecoveryReload();
      }
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("click", onLinkClick, true);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [pathname]);

  return null;
}
