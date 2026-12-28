import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { SettingsPage } from '@/features/settings';
import { readOptionalString } from '@/lib/searchParams';
import { AppShell } from './-shared/AppShell';

export interface SettingsSearchParams {
  from?: 'following' | 'saved';
}

export const Route = createFileRoute('/settings')({
  validateSearch: (search: Record<string, unknown>): SettingsSearchParams => {
    const rawFrom = readOptionalString(search.from);
    return {
      from:
        rawFrom === 'saved'
          ? 'saved'
          : rawFrom === 'following'
            ? 'following'
            : undefined,
    };
  },
  component: SettingsRouteComponent,
});

function SettingsRouteComponent() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const backTarget = search.from === 'saved' ? 'saved' : 'following';

  return (
    <AppShell activeRoute="settings">
      <SettingsPage
        from={backTarget}
        onNavigateBack={() => {
          void navigate({ to: backTarget === 'saved' ? '/saved' : '/' });
        }}
      />
    </AppShell>
  );
}
