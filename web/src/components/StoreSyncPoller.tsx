"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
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
import { loadWithTtlCache } from "@/lib/ttlCache";

const STORE_VERSION_CACHE_KEY = "store_version_check";

/**
 * Expiry-checked catalogue sync (no background polling interval).
 * Checks `/store/version` only on route transitions when the TTL cache entry has expired.
 */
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

  // Check store version only on navigation and only if the cached check has expired
  useEffect(() => {
    if (isCheckout) return;
    let cancelled = false;

    void (async () => {
      try {
        const result = await loadWithTtlCache<StoreVersionPayload>({
          key: STORE_VERSION_CACHE_KEY,
          ttlMs: WEB_CACHE_TTLS.storeVersionStaleMs,
          fetcher: () => fetchStoreVersion(cursorRef.current.lastItemVersion),
        });
        const data = result.value;
        if (cancelled || !data?.updatedAt) return;

        // Seed baseline entity versions on the very first full version response
        const currentSnapshot = cursorRef.current.lastSnapshot;
        if (!currentSnapshot?.versions && data.versions) {
          const nextItemVersion = maxIsoVersion(
            data.versions.menu,
            data.versions.overrides
          );
          const changedSinceSsr =
            Boolean(currentSnapshot?.updatedAt) &&
            currentSnapshot!.updatedAt !== data.updatedAt;
          if (!changedSinceSsr) {
            cursorRef.current.lastSnapshot = data;
            if (nextItemVersion) cursorRef.current.lastItemVersion = nextItemVersion;
            return;
          }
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

        if (result.fromCache) return;

        await processStoreSyncUpdate(cursorRef.current, data, {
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
      } catch {
        // Non-fatal: keep cached storefront data intact
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyPatch, clearPatches, isCheckout, pathname, queryClient, router]);

  return null;
}
