import type { EventDisplayModel } from '@/features/reader/types';
import type { BadgeTone } from '@/ui';

export interface EventStatusBadge {
  label: string;
  tone: BadgeTone;
}

export interface EventStatusBadgeOptions {
  removedLabel?: string;
  includeRescheduled?: boolean;
  includeOngoing?: boolean;
  includeEnded?: boolean;
}

export function getEventStatusBadge(
  model: EventDisplayModel,
  {
    removedLabel = 'Removed',
    includeRescheduled = true,
    includeOngoing = true,
    includeEnded = true,
  }: EventStatusBadgeOptions = {},
): EventStatusBadge | null {
  if (model.record.conflict !== null) {
    return { label: 'Conflict', tone: 'warning' };
  }
  if (model.isCancelled) {
    return { label: 'Cancelled', tone: 'danger' };
  }
  if (model.isRemoved) {
    return { label: removedLabel, tone: 'danger' };
  }
  if (model.isPostponed) {
    return { label: 'Postponed', tone: 'warning' };
  }
  if (model.unreadRevisions.length > 0) {
    return { label: 'Updated', tone: 'accent' };
  }
  if (includeRescheduled && model.isRescheduled) {
    return { label: 'Rescheduled', tone: 'warning' };
  }
  if (includeOngoing && model.bucket === 'ongoing') {
    return { label: 'Happening now', tone: 'positive' };
  }
  if (includeEnded && model.isEnded) {
    return { label: 'Ended', tone: 'neutral' };
  }
  return null;
}
