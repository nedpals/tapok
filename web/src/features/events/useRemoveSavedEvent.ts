import type { ResolvedEventPayload } from '@shared/contracts';
import type { SavedEventRecord } from '@/features/reader/types';
import { useReader, useRemoveEventMutation } from '@/features/reader';
import { useToastManager } from '@/ui';

function buildRestoreResolved(
  record: SavedEventRecord,
  sourceHost: string,
): ResolvedEventPayload {
  return {
    event: record.event,
    provenance: {
      suppliedUrl: record.sourceBinding.suppliedUrl,
      finalFetchedUrl: record.sourceBinding.documentUrl,
      documentUrl: record.sourceBinding.documentUrl,
      declaredEventUrl: record.sourceBinding.declaredEventUrl,
      viaDiscovery: record.sourceBinding.htmlEventUrl !== null,
      retrievedAt: record.refreshState.lastCheckedAt ?? record.savedAt,
      sourceHost,
      redirectHistory: [...record.sourceBinding.redirectHistory],
      contentType: 'application/vnd.openajang+json',
      validators: { ...record.sourceBinding.validators },
    },
    relationshipWarnings: [...record.sourceBinding.relationshipWarnings],
    validationWarnings: [...record.validationWarnings],
  };
}

export interface UseRemoveSavedEventOptions {
  record: SavedEventRecord | null;
  sourceHost: string;
  removedTitle: string;
  onRemoved?: () => void;
}

export function useRemoveSavedEvent({
  record,
  sourceHost,
  removedTitle,
  onRemoved,
}: UseRemoveSavedEventOptions) {
  const { engine } = useReader();
  const removeEventMutation = useRemoveEventMutation();
  const toast = useToastManager();

  const handleRemove = async () => {
    if (!record) return;
    const restoreResolved = buildRestoreResolved(record, sourceHost);
    const restoreFeedProvenance = record.feedProvenance
      ? { ...record.feedProvenance }
      : undefined;

    try {
      await removeEventMutation.mutateAsync(record.id);
      toast.add({
        title: removedTitle,
        type: 'success',
        actionProps: {
          children: 'Undo',
          onClick: () => {
            void engine.saveEvent(restoreResolved, {
              feedProvenance: restoreFeedProvenance,
            });
          },
        },
      });
      onRemoved?.();
    } catch (error) {
      toast.add({
        title:
          error instanceof Error ? error.message : 'Could not remove event',
        type: 'error',
      });
    }
  };

  return { removeEventMutation, handleRemove };
}
