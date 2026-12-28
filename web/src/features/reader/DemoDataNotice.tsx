import { useState } from 'react';
import { Button, Notice, useToastManager } from '@/ui';
import { useClearDemoDataMutation } from './mutations';

export interface DemoDataNoticeProps {
  kind?: 'events' | 'feeds';
  className?: string;
}

export function DemoDataNotice({
  kind = 'events',
  className,
}: DemoDataNoticeProps) {
  const clearDemoDataMutation = useClearDemoDataMutation();
  const toast = useToastManager();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  const handleClearDemoData = async () => {
    try {
      await clearDemoDataMutation.mutateAsync();
      toast.add({ title: 'Removed demo data', type: 'success' });
    } catch (error) {
      toast.add({
        title:
          error instanceof Error
            ? error.message
            : 'Could not remove demo data',
        type: 'error',
      });
    }
  };

  return (
    <Notice
      tone="warning"
      title={
        kind === 'feeds'
          ? 'Demo feeds are still saved in this browser'
          : 'Demo events are still saved in this browser'
      }
      className={className}
      actions={
        <>
          <Button
            variant="secondary"
            size="sm"
            loading={clearDemoDataMutation.isPending}
            onClick={() => void handleClearDemoData()}
            className="min-h-9"
          >
            Remove demo data
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDismissed(true)}
            className="min-h-9"
          >
            Dismiss
          </Button>
        </>
      }
    >
      {kind === 'feeds'
        ? 'Built-in sample feeds are separate from live Davao community listings.'
        : 'Built-in sample events are separate from live Davao community listings.'}
    </Notice>
  );
}
