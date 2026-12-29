"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Progressive on-demand rendering hook — replaces Prev/Next paging across Admin lists.
 * Reveals items incrementally as the sentinel scrolls into view using IntersectionObserver.
 * Falls back to rendering all items if IntersectionObserver is unavailable.
 */
export function useProgressiveItems<T>({
  items,
  batchSize = 60,
  resetKey,
}: {
  items: readonly T[];
  batchSize?: number;
  resetKey: string;
}) {
  const safeBatch = Math.max(1, Math.floor(batchSize));
  const [visibleCount, setVisibleCount] = useState(safeBatch);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisibleCount(safeBatch);
  }, [resetKey, safeBatch]);

  const hasMore = visibleCount < items.length;

  useEffect(() => {
    if (!hasMore) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisibleCount(items.length);
      return;
    }
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(items.length, prev + safeBatch));
        }
      },
      { rootMargin: "1000px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, items.length, safeBatch]);

  const visibleItems = useMemo(
    () => items.slice(0, visibleCount),
    [items, visibleCount]
  );

  return {
    visibleItems,
    hasMore,
    sentinelRef,
    shownCount: visibleItems.length,
    totalCount: items.length,
  };
}

/**
 * Triggers a network callback (`onLoadMore`) on demand when a scroll sentinel
 * approaches the viewport. Prevents duplicate requests while a load is active.
 */
export function useScrollLoadMore({
  hasMore,
  loading,
  onLoadMore,
  rootMargin = "1000px 0px",
}: {
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  rootMargin?: string;
}) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  useEffect(() => {
    if (!hasMore || loading) return;
    if (typeof IntersectionObserver === "undefined") return;
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          onLoadMoreRef.current();
        }
      },
      { rootMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, rootMargin]);

  return sentinelRef;
}
