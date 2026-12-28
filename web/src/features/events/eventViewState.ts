import type { OpenAjangEvent } from '@openajang/core';
import type { EventDisplayModel, SavedEventRecord } from '@/features/reader/types';
import { getSafeHost, isSafeHttpUrl } from '@/lib/format';
import { formatDisplayDomain } from './display';

export type EventFreshnessState =
  | 'ok'
  | 'stale'
  | 'unavailable_404'
  | 'removed_410';

export type EventViewState =
  | { kind: 'loading' }
  | {
      kind: 'error';
      reason: 'preview_failed' | 'missing';
      message: string;
      canRetry: boolean;
    }
  | {
      kind: 'ready';
      mode: 'saved';
      record: SavedEventRecord;
      displayModel: EventDisplayModel;
      freshness: EventFreshnessState;
    }
  | {
      kind: 'ready';
      mode: 'preview';
      displayModel: EventDisplayModel;
      freshness: 'ok';
    };

export interface DeriveEventViewInput {
  snapshotLoaded: boolean;
  savedRecord: SavedEventRecord | null;
  displayModel: EventDisplayModel | null;
  loadingPreview: boolean;
  previewError: string | null;
  hasEventUrl: boolean;
}

export function deriveEventViewState(
  input: DeriveEventViewInput,
): EventViewState {
  if (input.displayModel) {
    if (input.savedRecord) {
      let freshness: EventFreshnessState = 'ok';
      if (input.displayModel.isRemoved) {
        freshness = 'removed_410';
      } else if (input.displayModel.isUnavailable) {
        freshness = 'unavailable_404';
      } else if (input.displayModel.isStale) {
        freshness = 'stale';
      }
      return {
        kind: 'ready',
        mode: 'saved',
        record: input.savedRecord,
        displayModel: input.displayModel,
        freshness,
      };
    }

    return {
      kind: 'ready',
      mode: 'preview',
      displayModel: input.displayModel,
      freshness: 'ok',
    };
  }

  if (input.loadingPreview || !input.snapshotLoaded) {
    return { kind: 'loading' };
  }

  if (input.previewError) {
    return {
      kind: 'error',
      reason: 'preview_failed',
      message: input.previewError,
      canRetry: input.hasEventUrl,
    };
  }

  return {
    kind: 'error',
    reason: 'missing',
    message: 'This saved event could not be found on this device.',
    canRetry: false,
  };
}

export type HostMonogramTone = 'accent' | 'coral' | 'mango' | 'positive';

/**
 * Presentation profile for an event host or co-organizer.
 * Designed as a clean seam for future OpenAjang host proposals
 * (e.g., organizer avatars, short bios, or profile links).
 */
export interface HostProfile {
  name: string;
  role: 'organizer' | 'co_organizer';
  initials: string;
  tone: HostMonogramTone;
  url: string | null;
  domain: string | null;
  email: string | null;
  phone: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
}

const MONOGRAM_TONES: readonly HostMonogramTone[] = [
  'accent',
  'coral',
  'mango',
  'positive',
];

export function computeMonogramInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return '?';
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

export function pickHostMonogramTone(name: string): HostMonogramTone {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_TONES[hash % MONOGRAM_TONES.length];
}

export function sanitizeEmail(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed) || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return null;
  }
  return /^[^\s@]+@[^\s@]+$/.test(trimmed) ? trimmed : null;
}

export function sanitizePhone(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return null;
  }
  return /\d/.test(trimmed) ? trimmed : null;
}

export function buildHostProfiles(event: OpenAjangEvent): HostProfile[] {
  const organizerUrl = isSafeHttpUrl(event.organizer.url)
    ? event.organizer.url
    : null;
  const organizerDomain = organizerUrl
    ? formatDisplayDomain(getSafeHost(organizerUrl))
    : null;

  const hosts: HostProfile[] = [
    {
      name: event.organizer.name,
      role: 'organizer',
      initials: computeMonogramInitials(event.organizer.name),
      tone: pickHostMonogramTone(event.organizer.name),
      url: organizerUrl,
      domain: organizerDomain,
      email: sanitizeEmail(event.organizer.email),
      phone: sanitizePhone(event.organizer.phone),
    },
  ];

  for (const co of event.co_organizers ?? []) {
    const coUrl = isSafeHttpUrl(co.url) ? co.url : null;
    const coDomain = coUrl ? formatDisplayDomain(getSafeHost(coUrl)) : null;
    hosts.push({
      name: co.name,
      role: 'co_organizer',
      initials: computeMonogramInitials(co.name),
      tone: pickHostMonogramTone(co.name),
      url: coUrl,
      domain: coDomain,
      email: null,
      phone: null,
    });
  }

  return hosts;
}
