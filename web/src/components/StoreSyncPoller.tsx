"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchStoreVersion, queryKeys } from "@/lib/query/storeQueries";

const POLL_INTERVAL_MS = 30_000;

export function StoreSyncPoller({
  initialUpdatedAt,
}: {
  initialUpdatedAt: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const lastUpdatedAtRef = useRef<string>(initialUpdatedAt);
  const isCheckout = pathname.startsWith("/checkout");

  // Keep baseline synchronized when SSR renders a newer version
  useEffect(() => {
    if (initialUpdatedAt && initialUpdatedAt !== lastUpdatedAtRef.current) {
      lastUpdatedAtRef.current = initialUpdatedAt;
    }
  }, [initialUpdatedAt]);

  const { data } = useQuery({
    queryKey: queryKeys.storeVersion,
    queryFn: fetchStoreVersion,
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
    if (data.updatedAt !== lastUpdatedAtRef.current) {
      lastUpdatedAtRef.current = data.updatedAt;
      void queryClient.invalidateQueries({ queryKey: queryKeys.store });
      void queryClient.invalidateQueries({ queryKey: queryKeys.branches });
      void queryClient.invalidateQueries({ queryKey: ["menu"] });
      router.refresh();
    }
  }, [data?.updatedAt, isCheckout, queryClient, router]);

  return null;
}
