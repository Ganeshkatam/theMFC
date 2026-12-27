"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { PageSkeleton } from "./PageSkeleton";

export function RouteTransitionLoader({
  variant = "storefront",
}: {
  variant?: "storefront" | "auth";
} = {}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navigating, setNavigating] = useState(false);
  const timeoutRef = useRef<number | null>(null);
  const lastPathSearchRef = useRef<string>("");

  const currentKey = `${pathname}?${searchParams.toString()}`;

  useEffect(() => {
    lastPathSearchRef.current = `${window.location.pathname}${window.location.search}`;
    setNavigating(false);
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, [currentKey]);

  useEffect(() => {
    const startLoading = () => {
      setNavigating(true);
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = window.setTimeout(() => {
        setNavigating(false);
        timeoutRef.current = null;
      }, 8000);
    };

    const onDocumentClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("tel:") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("javascript:")
      ) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        const samePath = dest.pathname === window.location.pathname;
        const sameSearch = dest.search === window.location.search;
        if (samePath && sameSearch) return;

        startLoading();
      } catch {
        // Ignore malformed URLs
      }
    };

    const onPopState = () => {
      const nextPathSearch = `${window.location.pathname}${window.location.search}`;
      if (nextPathSearch === lastPathSearchRef.current) {
        return;
      }
      lastPathSearchRef.current = nextPathSearch;
      startLoading();
    };

    document.addEventListener("click", onDocumentClick, { capture: true });
    window.addEventListener("popstate", onPopState);

    return () => {
      document.removeEventListener("click", onDocumentClick, { capture: true });
      window.removeEventListener("popstate", onPopState);
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  if (!navigating) return null;

  if (variant === "auth") {
    return (
      <PageSkeleton
        variant="auth"
        label="Loading your account screen..."
      />
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Navigating to page"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-orange-100/90"
    >
      <div className="h-full w-2/5 rounded-full bg-saffron motion-safe:animate-pulse motion-reduce:w-full" />
    </div>
  );
}
