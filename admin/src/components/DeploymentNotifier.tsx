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
      className="fixed inset-x-3 bottom-4 z-[60] rounded-2xl border border-brand/35 bg-card px-4 py-3.5 text-ink shadow-[0_14px_36px_rgba(28,31,38,0.16)] sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[400px]"
    >
      <div className="flex flex-col gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-brand-soft/70 p-1.5">
            <img
              src="/images/mfc-admin-logo.webp"
              alt=""
              aria-hidden="true"
              className="h-full w-full object-contain"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-[14px] font-bold leading-snug tracking-tight text-ink">
                {isRequired
                  ? "Required update for MFC Admin"
                  : "A fresh update of MFC Admin is ready"}
              </p>
              {isRequired && (
                <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand">
                  Required
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs leading-snug text-muted">
              {isRequired
                ? "Please refresh now to continue safely with the latest console version."
                : "Refresh between orders to get the latest fixes and improvements."}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          {!isRequired && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="inline-flex min-h-[36px] items-center justify-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-ink transition hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Later
            </button>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:flex-none"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Update Now
          </button>
        </div>
      </div>
    </div>
  );
}
