import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { EventsHome } from '@/features/events';
import { EventPreviewSheet } from '@/features/events/components/EventPreviewSheet';
import { readOptionalString } from '@/lib/searchParams';
import { AppShell } from './-shared/AppShell';

export interface SavedSearchParams {
  add?: string;
  previewId?: string;
  previewUrl?: string;
}

export const Route = createFileRoute('/saved')({
  validateSearch: (search: Record<string, unknown>): SavedSearchParams => ({
    add: readOptionalString(search.add),
    previewId: readOptionalString(search.previewId),
    previewUrl: readOptionalString(search.previewUrl),
  }),
  component: SavedRouteComponent,
});

function SavedRouteComponent() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const closePreview = () => {
    void navigate({ to: '/saved', replace: true, resetScroll: false, search: {} });
  };

  return (
    <AppShell
      activeRoute="saved"
      autoInspectUrl={search.add ?? null}
      onClearAutoInspectUrl={() => {
        void navigate({ to: '/saved', replace: true, search: {} });
      }}
    >
      <EventsHome
        onOpenSavedEvent={(eventId) => {
          void navigate({
            to: '/saved',
            resetScroll: false,
            search: { previewId: eventId },
            mask: {
              to: '/event',
              search: { id: eventId, from: 'saved' },
              unmaskOnReload: true,
            },
          });
        }}
        onNavigateFollowing={() => {
          void navigate({ to: '/' });
        }}
      />

      <EventPreviewSheet
        open={Boolean(search.previewId || search.previewUrl)}
        eventId={search.previewId ?? null}
        eventUrl={search.previewUrl ?? null}
        onOpenChange={(open) => {
          if (!open) {
            closePreview();
          }
        }}
        onExpandFullPage={(target) => {
          void navigate({
            to: '/event',
            search: { id: target.id, url: target.url, from: 'saved' },
          });
        }}
        onUnsaved={closePreview}
      />
    </AppShell>
  );
}
