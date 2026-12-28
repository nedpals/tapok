import { AlertTriangle, Bell, X } from 'lucide-react';
import type { EventDisplayModel } from '@/features/reader/types';
import { deriveTrustLabel } from '../sourceUpdates';
import { Button, cn } from '@/ui';

export interface UpdatesStripProps {
  models: EventDisplayModel[];
  onSelectEvent: (eventId: string) => void;
  onDismissAll: () => void;
  className?: string;
}

export function UpdatesStrip({
  models,
  onSelectEvent,
  onDismissAll,
  className,
}: UpdatesStripProps) {
  if (models.length === 0) return null;

  const hasConflict = models.some((m) => m.record.conflict !== null);
  const dismissableCount = models.filter((m) => m.unreadRevisions.length > 0).length;

  return (
    <section
      aria-label="Event updates"
      className={cn(
        'rounded-[var(--radius-panel)] border border-warning-border bg-warning-soft p-4 text-warning',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {hasConflict ? (
            <AlertTriangle
              className="size-4 shrink-0 text-warning-icon"
              aria-hidden="true"
            />
          ) : (
            <Bell className="size-4 shrink-0 text-warning-icon" aria-hidden="true" />
          )}
          <h2 className="text-[13px] font-semibold leading-4">
            {models.length === 1
              ? hasConflict
                ? '1 event needs review'
                : '1 event updated'
              : hasConflict
                ? `${models.length} events updated or need review`
                : `${models.length} events updated`}
          </h2>
        </div>
        {dismissableCount > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onDismissAll}
            className="min-h-8 px-2 text-xs text-warning hover:bg-warning-border/40 hover:text-warning [@media(pointer:coarse)]:min-h-11"
            aria-label="Dismiss update notices"
          >
            <X className="size-4" strokeWidth={2} aria-hidden="true" />
            <span>Dismiss</span>
          </Button>
        ) : null}
      </div>

      <ul className="mt-2 space-y-1">
        {models.map((model) => {
          const conflict = model.record.conflict;
          const latestHighlight = model.unreadRevisions.at(-1)?.changeHighlights[0];
          const conflictReason = conflict
            ? deriveTrustLabel(
                conflict.candidateProvenance,
                conflict.candidateRelationshipWarnings,
                conflict.candidateSourceRelationship,
              ) === 'source_linked'
              ? 'Source-linked publisher found · review changes'
              : conflict.reason === 'different_event_id'
                ? 'Different event ID · review before switching'
                : 'Source conflict · review before switching'
            : null;
          const reason = conflictReason ?? (latestHighlight || 'Listing updated');

          return (
            <li key={model.record.id}>
              <button
                type="button"
                onClick={() => onSelectEvent(model.record.id)}
                className="flex w-full cursor-pointer flex-col rounded-[var(--radius-control)] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-warning-border/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span className="truncate text-[13px] font-medium leading-4 text-ink">
                  {model.record.event.title}
                </span>
                <span className="truncate text-xs leading-4 text-warning">
                  {reason}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
