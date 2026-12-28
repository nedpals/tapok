import type { QueryClient } from '@tanstack/react-query';
import { Outlet, createRootRouteWithContext } from '@tanstack/react-router';
import {
  readerSnapshotQueryOptions,
  type ReaderEngine,
} from '@/features/reader';
import { Skeleton } from '@/ui';

export interface RouterContext {
  queryClient: QueryClient;
  engine: ReaderEngine;
}

function RootPendingFallback() {
  return (
    <div className="min-h-dvh bg-rail text-ink">
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col bg-ground sm:border-x sm:border-line md:max-w-[960px]"
      >
        <span className="sr-only">Loading Tapok</span>
        <div className="h-14 shrink-0 border-b border-line bg-canvas/90">
          <div className="mx-auto flex h-full w-full items-center justify-between gap-2 px-4 md:max-w-[760px] md:px-6">
            <div className="flex items-center gap-2.5">
              <Skeleton className="size-7 rounded-[8px]" />
              <Skeleton className="h-5 w-16 rounded" />
            </div>
            <Skeleton className="size-9 rounded-full" />
          </div>
        </div>
        <div className="mx-auto w-full space-y-3 px-4 py-4 md:max-w-[760px] md:px-6">
          <Skeleton className="h-8 w-32 rounded-lg" />
          <Skeleton className="h-11 w-full rounded-full" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context }) => {
    await context.queryClient
      .ensureQueryData(readerSnapshotQueryOptions(context.engine))
      .catch(() => undefined);
  },
  pendingComponent: RootPendingFallback,
  component: () => <Outlet />,
});
