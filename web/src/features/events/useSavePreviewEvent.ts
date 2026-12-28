import { useSaveEventMutation, type CachedEventPreview } from '@/features/reader';
import { useToastManager } from '@/ui';

export interface UseSavePreviewEventOptions {
  conflictDescription?: string | null;
  onSaved?: (savedId: string) => void;
}

export interface SavePreviewEventOptions {
  alsoFollowFeedUrl?: string | null;
}

export function useSavePreviewEvent({
  conflictDescription = null,
  onSaved,
}: UseSavePreviewEventOptions = {}) {
  const saveEventMutation = useSaveEventMutation();
  const toast = useToastManager();

  const savePreviewEvent = async (
    activePreview: CachedEventPreview | null,
    { alsoFollowFeedUrl = null }: SavePreviewEventOptions = {},
  ) => {
    if (!activePreview) return;
    try {
      const saved = await saveEventMutation.mutateAsync({
        resolved: activePreview.resolved,
        feedProvenance: activePreview.feedProvenance,
        alsoFollowFeedUrl,
      });

      if (saved.status === 'conflict') {
        toast.add({
          title: 'Source conflict detected',
          ...(conflictDescription ? { description: conflictDescription } : {}),
          type: 'warning',
        });
      } else {
        toast.add({ title: 'Saved to My Events', type: 'success' });
      }
      onSaved?.(saved.record.id);
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : 'Could not save event',
        type: 'error',
      });
    }
  };

  return { saveEventMutation, savePreviewEvent };
}
