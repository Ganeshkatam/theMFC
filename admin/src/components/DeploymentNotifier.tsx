"use client";

import React, { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

type UpdateStatus = "noop" | "available" | "required";

const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "local";
const API_BASE = (
  process.env.NEXT_PUBLIC_MFC_API_URL || "http://localhost:4000"
).replace(/\/+$/, "");

const THROTTLE_MS = 60_000;
const INTERVAL_MS = 5 * 60_000;
const CHUNK_RELOAD_KEY = "mfc_admin_chunk_reload_at";
const CHUNK_COOLDOWN_MS = 30_000;

function isChunkError(msg: string): boolean {
  return (
    msg.includes("ChunkLoadError") ||
    msg.includes("Loading chunk") ||
    msg.includes("Failed to fetch dynamically imported module")
  );
}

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
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>("noop");
  const [dismissed, setDismissed] = useState(false);
  const pendingStatusRef = useRef<UpdateStatus>("noop");
  const initialApiRelease = useRef<string | null>(null);
  const lastCheckedRef = useRef(0);

  useEffect(() => {
    const markUpdate = (next: Exclude<UpdateStatus, "noop">) => {
      const escalated = next === "required" && pendingStatusRef.current !== "required";
      pendingStatusRef.current = next;
      setUpdateStatus(next);
      if (escalated) setDismissed(false);
    };

    const checkDeployments = async (force = false) => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (!force && now - lastCheckedRef.current < THROTTLE_MS) return;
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
            markUpdate("available");
          }
        }

        if (apiRes.status === 426) {
          markUpdate("required");
          return;
        }

        if (apiRes.ok) {
          const apiData = (await apiRes.json()) as { releaseId?: string };
          if (apiData.releaseId) {
            if (initialApiRelease.current === null) {
              initialApiRelease.current = apiData.releaseId;
            } else if (initialApiRelease.current !== apiData.releaseId) {
              markUpdate("available");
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
    const onFocus = () => {
      void checkDeployments();
    };
    const onOnline = () => {
      void checkDeployments(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);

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
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  if (updateStatus === "noop" || (dismissed && updateStatus !== "required")) {
    return null;
  }

  const isRequired = updateStatus === "required";

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 top-3 z-[60] w-[calc(100%-1.5rem)] max-w-4xl -translate-x-1/2 rounded-2xl border border-brand/35 bg-card px-5 py-4 text-ink shadow-[0_16px_40px_rgba(28,31,38,0.14)] sm:top-5 sm:px-6 sm:py-5"
    >
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-brand-soft/70 p-2 sm:h-14 sm:w-14">
            <img
              src="/images/mfc-admin-logo.webp"
              alt=""
              aria-hidden="true"
              className="h-full w-full object-contain"
            />
          </div>

          <span
            aria-hidden="true"
            className="hidden h-11 w-px shrink-0 bg-border sm:block"
          />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[15px] font-bold leading-snug tracking-tight text-ink sm:text-[18px]">
                {isRequired
                  ? "Required update for MFC Admin"
                  : "A fresh update of MFC Admin is ready"}
              </p>
              {isRequired && (
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-brand">
                  Required
                </span>
              )}
            </div>
            <p className="mt-1 text-xs leading-snug text-muted sm:text-[14px]">
              {isRequired
                ? "Please refresh now to continue safely with the latest console version."
                : "Refresh between orders to get the latest fixes and improvements."}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:flex-none sm:px-6"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Update Now
          </button>
          {!isRequired && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-border bg-card px-5 py-2 text-sm font-semibold text-ink transition hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-6"
            >
              Later
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
