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
  classifyStoreVersionChange,
  type StoreVersionPayload,
} from "@/lib/cataloguePatchCore";
import { useCataloguePatch } from "@/components/CataloguePatchContext";

const POLL_INTERVAL_MS = 30_000;

function maxIso(a?: string, b?: string): string | null {
  const am = a ? Date.parse(a) : NaN;
  const bm = b ? Date.parse(b) : NaN;
  if (Number.isFinite(am) && Number.isFinite(bm)) return bm >= am ? b! : a!;
  if (Number.isFinite(bm)) return b!;
  if (Number.isFinite(am)) return a!;
  return null;
}

export function StoreSyncPoller({
  initialUpdatedAt,
}: {
  initialUpdatedAt: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { applyPatch, clearPatches } = useCataloguePatch();
  const lastSnapshotRef = useRef<StoreVersionPayload | null>(
    initialUpdatedAt ? { updatedAt: initialUpdatedAt } : null
  );
  const lastItemVersionRef = useRef<string | null>(initialUpdatedAt || null);
  const isCheckout = pathname.startsWith("/checkout");

  // Keep baseline synchronized when SSR renders a newer version
  useEffect(() => {
    if (!initialUpdatedAt) return;
    if (!lastSnapshotRef.current || lastSnapshotRef.current.updatedAt !== initialUpdatedAt) {
      lastSnapshotRef.current = {
        updatedAt: initialUpdatedAt,
        versions: lastSnapshotRef.current?.versions,
      };
    }
  }, [initialUpdatedAt]);

  const { data } = useQuery({
    queryKey: queryKeys.storeVersion,
    queryFn: () => fetchStoreVersion(lastItemVersionRef.current),
    enabled: !isCheckout,
    initialData: initialUpdatedAt ? { updatedAt: initialUpdatedAt } : undefined,
    staleTime: 15_000,
    refetchInterval: isCheckout ? false : POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 1,
  });

  useEffect(() => {
    if (!data?.updatedAt || isCheckout) return;

    // Seed baseline entity versions on the very first full version response
    const currentSnapshot = lastSnapshotRef.current;
    if (!currentSnapshot?.versions && data.versions) {
      const nextItemVersion = maxIso(data.versions.menu, data.versions.overrides);
      const changedSinceSsr =
        Boolean(currentSnapshot?.updatedAt) &&
        currentSnapshot!.updatedAt !== data.updatedAt;
      if (!changedSinceSsr) {
        lastSnapshotRef.current = data;
        if (nextItemVersion) lastItemVersionRef.current = nextItemVersion;
        return;
      }
      // If SSR was already stale on first poll, fall through to diff classification
      const baselineUpdatedAt = currentSnapshot!.updatedAt;
      lastSnapshotRef.current = {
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

    const action = classifyStoreVersionChange(lastSnapshotRef.current, data);
    lastSnapshotRef.current = data;

    const latestItemVersion = maxIso(data.versions?.menu, data.versions?.overrides);
    if (latestItemVersion) {
      lastItemVersionRef.current = latestItemVersion;
    }

    if (action.type === "noop") return;

    if (action.type === "patch_items") {
      let cancelled = false;
      void fetchMenuItemsByIds(action.itemIds)
        .then((res) => {
          if (cancelled) return;
          applyPatch(res.items || [], res.removedIds || []);
          for (const item of res.items || []) {
            queryClient.setQueryData(queryKeys.menuItem(item.id), item);
          }
          for (const removedId of res.removedIds || []) {
            queryClient.removeQueries({ queryKey: queryKeys.menuItem(removedId) });
          }
        })
        .catch(() => {
          // Transient targeted fetch error: roll back snapshot so next poll retries
          if (!cancelled) {
            void queryClient.invalidateQueries({ queryKey: ["menu"] });
          }
        });
      return () => {
        cancelled = true;
      };
    }

    if (action.type === "menu_refresh") {
      void queryClient.invalidateQueries({ queryKey: ["menu"] });
      clearPatches();
      router.refresh();
      return;
    }

    if (action.type === "structural_refresh") {
      if (action.invalidateStore) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.store });
      }
      if (action.invalidateBranches) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.branches });
      }
      clearPatches();
      router.refresh();
    }
  }, [applyPatch, clearPatches, data, isCheckout, queryClient, router]);

  return null;
}
