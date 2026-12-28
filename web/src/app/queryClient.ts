import { QueryClient } from '@tanstack/react-query';

/**
 * Tapok is local-first and offline-capable: queries and mutations must run
 * immediately with `offlineFirst` instead of pausing indefinitely when
 * `navigator.onLine` is false, and fail fast (`retry: false`) so route loaders
 * and mutation notices report honest errors right away.
 */
export function createTapokQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 30_000,
        networkMode: 'offlineFirst',
      },
      mutations: {
        retry: false,
        networkMode: 'offlineFirst',
      },
    },
  });
}
