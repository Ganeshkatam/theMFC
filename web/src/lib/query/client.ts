import { QueryClient } from "@tanstack/react-query";
import { WEB_CACHE_TTLS } from "@/lib/cacheConfig";

export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Explicit shared cache TTL defaults to avoid redundant refetches on remount/focus
        staleTime: WEB_CACHE_TTLS.queryStaleMs,
        gcTime: WEB_CACHE_TTLS.queryGcMs,
        refetchOnWindowFocus: false,
        refetchOnMount: false,
        refetchOnReconnect: false,
        retry: 2,
        retryDelay: (attemptIndex) =>
          Math.min(1000 * 2 ** attemptIndex, 8000),
      },
      mutations: {
        retry: 0,
      },
    },
  });
}
