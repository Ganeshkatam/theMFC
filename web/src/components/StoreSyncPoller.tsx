"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchMenuItemsByIds,
  fetchStoreVersion,
  queryKeys,
} from "@/lib/query/storeQueries";
import {
  maxIsoVersion,
  processStoreSyncUpdate,
  type PollerCursorState,
  type StoreVersionPayload,
} from "@/lib/cataloguePatchCore";
import { useCataloguePatch } from "@/components/CataloguePatchContext";
import { WEB_CACHE_TTLS } from "@/lib/cacheConfig";

export function StoreSyncPoller({
  initialUpdatedAt,
}: {
  initialUpdatedAt: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { applyPatch, clearPatches } = useCataloguePatch();
  const cursorRef = useRef<PollerCursorState>({
    lastSnapshot: initialUpdatedAt ? { updatedAt: initialUpdatedAt } : null,
    lastItemVersion: initialUpdatedAt || null,
  });
  const isCheckout = pathname.startsWith("/checkout");

  // Keep baseline synchronized when SSR renders a newer version
  useEffect(() => {
    if (!initialUpdatedAt) return;
    if (
      !cursorRef.current.lastSnapshot ||
      cursorRef.current.lastSnapshot.updatedAt !== initialUpdatedAt
    ) {
      cursorRef.current.lastSnapshot = {
        updatedAt: initialUpdatedAt,
        versions: cursorRef.current.lastSnapshot?.versions,
      };
    }
  }, [initialUpdatedAt]);

  const { data } = useQuery({
    queryKey: queryKeys.storeVersion,
    queryFn: () => fetchStoreVersion(cursorRef.current.lastItemVersion),
    enabled: !isCheckout,
    initialData: initialUpdatedAt ? { updatedAt: initialUpdatedAt } : undefined,
    staleTime: WEB_CACHE_TTLS.storeVersionStaleMs,
    refetchInterval: isCheckout ? false : WEB_CACHE_TTLS.storeVersionPollMs,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 1,
  });

  useEffect(() => {
    if (!data?.updatedAt || isCheckout) return;

    // Seed baseline entity versions on the very first full version response
    const currentSnapshot = cursorRef.current.lastSnapshot;
    if (!currentSnapshot?.versions && data.versions) {
      const nextItemVersion = maxIsoVersion(data.versions.menu, data.versions.overrides);
      const changedSinceSsr =
        Boolean(currentSnapshot?.updatedAt) &&
        currentSnapshot!.updatedAt !== data.updatedAt;
      if (!changedSinceSsr) {
        cursorRef.current.lastSnapshot = data;
        if (nextItemVersion) cursorRef.current.lastItemVersion = nextItemVersion;
        return;
      }
      // If SSR was already stale on first poll, fall through to diff classification
      const baselineUpdatedAt = currentSnapshot!.updatedAt;
      cursorRef.current.lastSnapshot = {
        updatedAt: baselineUpdatedAt,
        versions: {
          brand: data.versions.brand,
          branches: data.versions.branches,
          offers: data.versions.offers,
          menu: baselineUpdatedAt,
          overrides: baselineUpdatedAt,
        },
      };
    }

    let cancelled = false;
    void processStoreSyncUpdate(cursorRef.current, data, {
      fetchItemsByIds: fetchMenuItemsByIds,
      applyPatch,
      setCachedItem: (item) => {
        queryClient.setQueryData(queryKeys.menuItem(item.id), item);
      },
      removeCachedItem: (id) => {
        queryClient.removeQueries({ queryKey: queryKeys.menuItem(id) });
      },
      invalidateMenuQueries: () => {
        void queryClient.invalidateQueries({ queryKey: ["menu"] });
      },
      invalidateStoreQueries: () => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.store });
      },
      invalidateBranchQueries: () => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.branches });
      },
      clearPatches,
      refreshRoute: () => router.refresh(),
      isCancelled: () => cancelled,
    });

    return () => {
      cancelled = true;
    };
  }, [applyPatch, clearPatches, data, isCheckout, queryClient, router]);

  return null;
}
