import { useMemo } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { ReaderProvider, type ReaderEngine } from '@/features/reader';
import { ToastProvider } from '@/ui';
import { createTapokQueryClient } from './queryClient';
import { createTapokRouter } from './router';

export interface AppProps {
  engine: ReaderEngine;
  queryClient?: QueryClient;
  history?: RouterHistory;
  disableAutoRefresh?: boolean;
  nowOverride?: Date;
}

export type TapokAppProps = AppProps;

export function App({
  engine,
  queryClient,
  history,
  disableAutoRefresh,
  nowOverride,
}: AppProps) {
  const resolvedQueryClient = useMemo(
    () => queryClient ?? createTapokQueryClient(),
    [queryClient],
  );

  const router = useMemo(
    () =>
      createTapokRouter({
        queryClient: resolvedQueryClient,
        engine,
        history,
      }),
    [resolvedQueryClient, engine, history],
  );

  return (
    <QueryClientProvider client={resolvedQueryClient}>
      <ToastProvider>
        <ReaderProvider
          engine={engine}
          disableAutoRefresh={disableAutoRefresh}
          nowOverride={nowOverride}
        >
          <RouterProvider router={router} />
        </ReaderProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export { App as TapokApp };
