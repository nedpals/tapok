import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { EventPage, EventPageSkeleton } from '@/features/events';
import {
  eventPreviewQueryOptions,
  findDiscoverEventPreview,
  findFeedEntryPreview,
  findSavedEventRecord,
  readCachedDiscoverResponse,
  readerKeys,
  readerSnapshotQueryOptions,
  seedEventPreviewCache,
} from '@/features/reader';
import type { DiscoverResponse } from '@shared/contracts';
import { readOptionalString } from '@/lib/searchParams';
import { AppShell } from './-shared/AppShell';

export interface EventSearchParams {
  id?: string;
  url?: string;
  from?: 'following' | 'saved';
  feedId?: string;
}

function normalizeFrom(raw: string | undefined): 'following' | 'saved' | undefined {
  if (raw === 'following' || raw === 'feeds') return 'following';
  if (raw === 'saved' || raw === 'events') return 'saved';
  return undefined;
}

function EventPendingFallback() {
  return (
    <AppShell activeRoute="event">
      <EventPageSkeleton />
    </AppShell>
  );
}

export const Route = createFileRoute('/event')({
  validateSearch: (search: Record<string, unknown>): EventSearchParams => {
    const rawFrom = readOptionalString(search.from);
    return {
      id: readOptionalString(search.id),
      url: readOptionalString(search.url),
      from: normalizeFrom(rawFrom),
      feedId: readOptionalString(search.feedId),
    };
  },
  loaderDeps: ({ search }) => ({
    id: search.id,
    url: search.url,
    feedId: search.feedId,
  }),
  loader: async ({ context, deps }) => {
    const snapshot = await context.queryClient
      .ensureQueryData(readerSnapshotQueryOptions(context.engine))
      .catch(() => context.engine.getSnapshot());

    if (!deps.url) return null;

    const saved = findSavedEventRecord(snapshot, deps.id, deps.url);
    if (saved) return null;

    const fromFeed = findFeedEntryPreview(snapshot, deps.url, deps.feedId);
    if (fromFeed) {
      seedEventPreviewCache(context.queryClient, fromFeed);
      return null;
    }

    const discoverData =
      context.queryClient.getQueryData<DiscoverResponse>(readerKeys.discover()) ??
      readCachedDiscoverResponse();
    const fromDiscover = findDiscoverEventPreview(
      discoverData,
      deps.url,
      deps.feedId,
    );
    if (fromDiscover) {
      seedEventPreviewCache(context.queryClient, fromDiscover);
      return null;
    }

    await context.queryClient
      .ensureQueryData(eventPreviewQueryOptions(context.engine, deps.url))
      .catch(() => undefined);
    return null;
  },
  pendingComponent: EventPendingFallback,
  component: EventRouteComponent,
});

function EventRouteComponent() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const backTarget = search.from === 'saved' ? 'saved' : 'following';

  return (
    <AppShell activeRoute="event">
      <EventPage
        eventId={search.id ?? null}
        eventUrl={search.url ?? null}
        from={backTarget}
        feedId={search.feedId ?? null}
        onNavigateBack={() => {
          void navigate({ to: backTarget === 'saved' ? '/saved' : '/' });
        }}
        onSaved={(savedId) => {
          void navigate({
            to: '/event',
            replace: true,
            search: {
              id: savedId,
              from: backTarget,
            },
          });
        }}
        onRemoved={() => {
          void navigate({
            to: backTarget === 'saved' ? '/saved' : '/',
            replace: true,
          });
        }}
      />
    </AppShell>
  );
}
