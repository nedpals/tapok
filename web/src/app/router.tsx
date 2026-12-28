import type { QueryClient } from '@tanstack/react-query';
import { createRouter, type RouterHistory } from '@tanstack/react-router';
import type { ReaderEngine } from '@/features/reader';
import { routeTree } from './routes/routeTree.gen';

export type { EventsSearchParams } from './routes/index';
export type { FeedsSearchParams } from './routes/feeds';

export interface TapokRouterOptions {
  queryClient: QueryClient;
  engine: ReaderEngine;
  history?: RouterHistory;
}

export function createTapokRouter({
  queryClient,
  engine,
  history,
}: TapokRouterOptions) {
  const supportsViewTransitions =
    typeof document !== 'undefined' &&
    typeof (document as Document & { startViewTransition?: unknown })
      .startViewTransition === 'function';

  return createRouter({
    routeTree,
    history,
    context: {
      queryClient,
      engine,
    },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 200,
    defaultViewTransition: supportsViewTransitions
      ? {
          types: ({ fromLocation, toLocation }) => {
            if (!fromLocation || fromLocation.pathname === toLocation.pathname) {
              return false;
            }
            const isSubPage = (pathname: string) =>
              pathname === '/event' ||
              pathname === '/settings' ||
              pathname === '/subscriptions';
            const fromSub = isSubPage(fromLocation.pathname);
            const toSub = isSubPage(toLocation.pathname);
            if (!fromSub && toSub) return ['drill-in'];
            if (fromSub && !toSub) return ['drill-back'];
            return ['tab-switch'];
          },
        }
      : false,
  });
}

export type TapokRouter = ReturnType<typeof createTapokRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: TapokRouter;
  }
}
