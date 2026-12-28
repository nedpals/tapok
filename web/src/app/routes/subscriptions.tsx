import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { SubscriptionsPage } from '@/features/feeds';
import { AppShell } from './-shared/AppShell';

export const Route = createFileRoute('/subscriptions')({
  component: SubscriptionsRouteComponent,
});

function SubscriptionsRouteComponent() {
  const navigate = useNavigate();

  return (
    <AppShell activeRoute="subscriptions">
      <SubscriptionsPage
        onNavigateBack={() => {
          void navigate({ to: '/' });
        }}
      />
    </AppShell>
  );
}
