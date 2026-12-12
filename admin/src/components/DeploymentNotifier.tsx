"use client";

import React, { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "local";
const API_BASE = (
  process.env.NEXT_PUBLIC_MFC_API_URL || "http://localhost:4000"
).replace(/\/+$/, "");

const THROTTLE_MS = 60_000;
const INTERVAL_MS = 5 * 60_000;
const CHUNK_RELOAD_KEY = "mfc_admin_chunk_reload_at";
const CHUNK_COOLDOWN_MS = 30_000;

function triggerChunkRecoveryReload() {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
    if (Date.now() - last < CHUNK_COOLDOWN_MS) return;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // Ignore storage error
  }
  window.location.reload();
}

export function DeploymentNotifier() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const initialApiRelease = useRef<string | null>(null);
  const lastCheckedRef = useRef(0);

  useEffect(() => {
    const checkDeployments = async () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastCheckedRef.current < THROTTLE_MS) return;
      lastCheckedRef.current = now;

      try {
        const [appRes, apiRes] = await Promise.all([
          fetch("/version", { cache: "no-store" }),
          fetch(`${API_BASE}/version`, {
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
            setUpdateAvailable(true);
            return;
          }
        }

        if (apiRes.status === 426) {
          setUpdateAvailable(true);
          return;
        }

        if (apiRes.ok) {
          const apiData = (await apiRes.json()) as { releaseId?: string };
          if (apiData.releaseId) {
            if (initialApiRelease.current === null) {
              initialApiRelease.current = apiData.releaseId;
            } else if (initialApiRelease.current !== apiData.releaseId) {
              setUpdateAvailable(true);
            }
          }
        }
      } catch {
        // Ignore transient network checks
      }
    };

    void checkDeployments();
    const timer = window.setInterval(() => void checkDeployments(), INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkDeployments();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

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
    window.addEventListener("error", onError);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("error", onError);
    };
  }, []);

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 top-20 z-50 flex max-w-sm items-center gap-3 rounded-[12px] border border-gold/50 bg-white px-4 py-3 text-xs shadow-lg"
    >
      <div className="flex-1">
        <p className="font-semibold text-charcoal">New version available</p>
        <p className="mt-0.5 text-grey">Refresh between orders to update.</p>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-[8px] bg-maroon px-3 py-1.5 font-semibold text-white hover:bg-maroon-deep"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Refresh
      </button>
    </div>
  );
}
