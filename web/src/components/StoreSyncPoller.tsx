"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getPublicApiBase } from "@/lib/env";

const POLL_INTERVAL_MS = 15_000;
const MIN_CHECK_GAP_MS = 5_000;

export function StoreSyncPoller({
  initialUpdatedAt,
}: {
  initialUpdatedAt: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const lastUpdatedAtRef = useRef<string>(initialUpdatedAt);
  const lastCheckedRef = useRef<number>(0);

  // Keep baseline in sync when a server render delivers a newer timestamp
  useEffect(() => {
    if (initialUpdatedAt && initialUpdatedAt !== lastUpdatedAtRef.current) {
      lastUpdatedAtRef.current = initialUpdatedAt;
    }
  }, [initialUpdatedAt]);

  useEffect(() => {
    const apiBase = getPublicApiBase();
    if (!apiBase) return;

    let cancelled = false;

    const checkForUpdates = async () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible") return;
      if (window.location.pathname.startsWith("/checkout")) return;

      const now = Date.now();
      if (now - lastCheckedRef.current < MIN_CHECK_GAP_MS) return;
      lastCheckedRef.current = now;

      try {
        const res = await fetch(`${apiBase}/store/version`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { updatedAt?: string };
        if (!data.updatedAt || cancelled) return;

        if (data.updatedAt !== lastUpdatedAtRef.current) {
          lastUpdatedAtRef.current = data.updatedAt;
          router.refresh();
        }
      } catch {
        // Ignore transient network errors and retry on next poll
      }
    };

    const timer = window.setInterval(() => {
      void checkForUpdates();
    }, POLL_INTERVAL_MS);

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void checkForUpdates();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
    };
  }, [pathname, router]);

  return null;
}
