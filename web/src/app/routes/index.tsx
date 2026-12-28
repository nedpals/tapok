import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { EventPreviewSheet } from '@/features/events/components/EventPreviewSheet';
import { FollowingPage } from '@/features/feeds';
import { readOptionalString } from '@/lib/searchParams';
import { AppShell } from './-shared/AppShell';

export type DiscoverViewParam = 'discover' | 'following';

export interface FollowingSearchParams {
  add?: string;
  event?: string;
  tag?: string;
  view?: DiscoverViewParam;
  previewId?: string;
  previewUrl?: string;
  previewFeedId?: string;
}

export type EventsSearchParams = FollowingSearchParams;

function readViewParam(value: unknown): DiscoverViewParam | undefined {
  if (value === 'following' || value === 'discover') {
    return value;
  }
  return undefined;
}

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): FollowingSearchParams => ({
    add: readOptionalString(search.add),
    event: readOptionalString(search.event),
    tag: readOptionalString(search.tag),
    view: readViewParam(search.view),
    previewId: readOptionalString(search.previewId),
    previewUrl: readOptionalString(search.previewUrl),
    previewFeedId: readOptionalString(search.previewFeedId),
  }),
  beforeLoad: ({ search }) => {
    // Support legacy /?event=<id> links by forwarding to /event?id=<id>&from=saved.
    if (search.event) {
      throw redirect({
        to: '/event',
        replace: true,
        search: {
          id: search.event,
          from: 'saved',
        },
      });
    }
  },
  component: FollowingRouteComponent,
});

function FollowingRouteComponent() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const buildCleanSearch = (
    overrides?: Partial<Pick<FollowingSearchParams, 'add' | 'tag' | 'view'>>,
  ): FollowingSearchParams => {
    const nextAdd =
      overrides && 'add' in overrides ? overrides.add : search.add;
    const nextTag =
      overrides && 'tag' in overrides ? overrides.tag : search.tag;
    const nextView =
      overrides && 'view' in overrides ? overrides.view : search.view;
    return {
      ...(nextAdd ? { add: nextAdd } : {}),
      ...(nextTag ? { tag: nextTag } : {}),
      ...(nextView === 'following' ? { view: 'following' } : {}),
    };
  };

  return (
    <AppShell
      activeRoute="following"
      autoInspectUrl={search.add ?? null}
      onClearAutoInspectUrl={() => {
        void navigate({
          to: '/',
          replace: true,
          search: buildCleanSearch({ add: undefined }),
        });
      }}
    >
      <FollowingPage
        tagParam={search.tag ?? null}
        viewParam={search.view ?? 'discover'}
        onChangeView={(nextView) => {
          void navigate({
            to: '/',
            replace: true,
            search: buildCleanSearch({
              view: nextView === 'following' ? 'following' : undefined,
            }),
          });
        }}
        onOpenSavedEvent={(eventId) => {
          void navigate({
            to: '/',
            resetScroll: false,
            search: (prev) => ({
              ...(prev.tag ? { tag: prev.tag } : {}),
              ...(prev.view === 'following' ? { view: 'following' } : {}),
              previewId: eventId,
            }),
            mask: {
              to: '/event',
              search: { id: eventId, from: 'following' },
              unmaskOnReload: true,
            },
          });
        }}
        onOpenPreviewEvent={(url, options) => {
          void navigate({
            to: '/',
            resetScroll: false,
            search: (prev) => ({
              ...(prev.tag ? { tag: prev.tag } : {}),
              ...(prev.view === 'following' ? { view: 'following' } : {}),
              previewUrl: url,
              previewFeedId: options?.feedId,
            }),
            mask: {
              to: '/event',
              search: { url, from: 'following', feedId: options?.feedId },
              unmaskOnReload: true,
            },
          });
        }}
        onClearTagParam={() => {
          void navigate({
            to: '/',
            replace: true,
            search: buildCleanSearch({ tag: undefined }),
          });
        }}
      />

      <EventPreviewSheet
        open={Boolean(search.previewId || search.previewUrl)}
        eventId={search.previewId ?? null}
        eventUrl={search.previewUrl ?? null}
        feedId={search.previewFeedId ?? null}
        onOpenChange={(open) => {
          if (!open) {
            void navigate({
              to: '/',
              replace: true,
              resetScroll: false,
              search: buildCleanSearch(),
            });
          }
        }}
        onExpandFullPage={(target) => {
          void navigate({
            to: '/event',
            search: {
              id: target.id,
              url: target.url,
              from: 'following',
              feedId: target.feedId,
            },
          });
        }}
      />
    </AppShell>
  );
}
