"use client";

import React, { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { getPublicApiBase } from "@/lib/env";

const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "local";

export function DeploymentNotifier({
  surface = "storefront",
}: {
  surface?: "storefront" | "admin";
}) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const initialApiRelease = useRef<string | null>(null);

  useEffect(() => {
    const apiBase = getPublicApiBase();

    const checkDeployments = async () => {
      try {
        const [appRes, apiRes] = await Promise.all([
          fetch("/version", { cache: "no-store" }),
          fetch(`${apiBase}/health`, { cache: "no-store" }),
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
    const timer = window.setInterval(checkDeployments, 60_000);
    const onFocus = () => void checkDeployments();
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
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
        <p className="font-semibold text-charcoal">
          {surface === "admin"
            ? "New Admin or API deployment live"
            : "A fresh menu & site update is ready"}
        </p>
        <p className="mt-0.5 text-grey">
          Refresh to load the latest version.
        </p>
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
