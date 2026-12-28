import {
  compareEventRevisions,
  eventId,
  type Diagnostic,
  type OpenAjangEvent
} from '@openajang/core';
import type {
  HttpValidators,
  RetrievalProvenance,
  SourceRelationship
} from '@openajang/resolver';
import type {
  RevisionSummary,
  SavedEventRecord,
  SourceConflict,
  SourceConflictReason,
  TrustLabel
} from '@/features/reader/types';

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const PRECISION_REFINEMENT_ALLOWED_FIELDS = new Set(['starts_at', 'ends_at', 'time_zone']);

export function getOrigin(urlString: string): string {
  try {
    return new URL(urlString).origin;
  } catch {
    return '';
  }
}

export function getHost(urlString: string): string {
  try {
    return new URL(urlString).host;
  } catch {
    return urlString;
  }
}

/**
 * Derives the display trust label from `@openajang/resolver`'s explicit
 * `sourceRelationship` when available, falling back to `viaDiscovery` and
 * `relationshipWarnings` for legacy records. Never returns 'organizer_verified'.
 */
export function deriveTrustLabel(
  provenance: Pick<RetrievalProvenance, 'viaDiscovery'>,
  relationshipWarnings: readonly string[],
  sourceRelationship?: SourceRelationship
): TrustLabel {
  if (relationshipWarnings.length > 0) {
    return 'unverified_source';
  }
  if (sourceRelationship === 'source-linked') {
    return 'source_linked';
  }
  if (sourceRelationship === 'unverified') {
    return 'unverified_source';
  }
  if (provenance.viaDiscovery === true) {
    return 'source_linked';
  }
  return 'unverified_source';
}

/**
 * Merges newly received HTTP validators into previously stored validators,
 * keeping existing values when a response omits them (e.g. a 304 without Last-Modified).
 */
export function mergeValidators(
  previous: HttpValidators,
  next?: HttpValidators
): HttpValidators {
  if (!next) return { ...previous };
  const merged: HttpValidators = {};
  const etag = next.etag ?? previous.etag;
  const lastModified = next.lastModified ?? previous.lastModified;
  if (etag !== undefined) merged.etag = etag;
  if (lastModified !== undefined) merged.lastModified = lastModified;
  return merged;
}

/**
 * Spec §4.3: refining a date-only start into clock times on the exact same
 * calendar date is an information update, not a reschedule.
 */
export function isPrecisionRefinement(
  previous: OpenAjangEvent,
  next: OpenAjangEvent,
  changedFields: readonly string[]
): boolean {
  if (changedFields.length === 0) return false;
  if (!changedFields.every((field) => PRECISION_REFINEMENT_ALLOWED_FIELDS.has(field))) {
    return false;
  }
  if (!DATE_ONLY_RE.test(previous.starts_at)) return false;
  if (DATE_ONLY_RE.test(next.starts_at)) return false;
  if (!next.starts_at.startsWith(previous.starts_at)) return false;
  if (next.status === 'rescheduled') return false;
  return true;
}

function summarizeLocation(event: OpenAjangEvent): string {
  const parts: string[] = [];
  if (event.location.physical) {
    const p = event.location.physical;
    const venueParts: string[] = [];
    if (p.status === 'to_be_announced') {
      venueParts.push('Venue to be announced');
    } else if (p.name) {
      venueParts.push(p.status === 'tentative' ? `${p.name} (tentative)` : p.name);
    }
    if (p.address?.locality) venueParts.push(p.address.locality);
    if (venueParts.length > 0) parts.push(venueParts.join(', '));
  }
  if (event.location.virtual) {
    const v = event.location.virtual;
    if (v.status === 'to_be_announced') {
      parts.push('Online details to be announced');
    } else {
      const label = v.platform || 'Online';
      parts.push(v.status === 'tentative' ? `${label} (tentative)` : label);
    }
  }
  return parts.join(' / ') || 'Location unspecified';
}

function formatStatusLabel(status: OpenAjangEvent['status']): string {
  switch (status) {
    case 'cancelled':
      return 'Cancelled';
    case 'postponed':
      return 'Postponed';
    case 'rescheduled':
      return 'Rescheduled';
    case 'completed':
      return 'Completed';
    default:
      return 'Scheduled';
  }
}

function ticketUrlList(event: OpenAjangEvent): string[] {
  if (!event.tickets || event.tickets.length === 0) return [];
  return event.tickets
    .map((ticket) => `${ticket.id}:${ticket.url ?? ''}`)
    .sort();
}

export function hasTicketUrlsChanged(previous: OpenAjangEvent, next: OpenAjangEvent): boolean {
  const prevUrls = ticketUrlList(previous);
  const nextUrls = ticketUrlList(next);
  if (prevUrls.length !== nextUrls.length) return true;
  return prevUrls.some((value, idx) => value !== nextUrls[idx]);
}

export function hasRegistrationUrlChanged(previous: OpenAjangEvent, next: OpenAjangEvent): boolean {
  return (previous.registration?.url ?? null) !== (next.registration?.url ?? null);
}

export function hasEventDatesChanged(previous: OpenAjangEvent, next: OpenAjangEvent): boolean {
  return (
    (previous.starts_at ?? null) !== (next.starts_at ?? null) ||
    (previous.ends_at ?? null) !== (next.ends_at ?? null) ||
    (previous.time_zone ?? null) !== (next.time_zone ?? null)
  );
}

/**
 * Generates plain human-readable descriptions of concrete changes between
 * two revisions of the same event.
 */
export function buildChangeHighlights(
  previous: OpenAjangEvent,
  next: OpenAjangEvent,
  changedFields: readonly string[]
): string[] {
  const highlights: string[] = [];
  const changed = new Set(changedFields);

  if (changed.has('status') && previous.status !== next.status) {
    highlights.push(`Status changed to ${formatStatusLabel(next.status)}`);
  }

  if (isPrecisionRefinement(previous, next, changedFields)) {
    highlights.push('Exact start time published');
    return highlights;
  }

  if (changed.has('starts_at') && previous.starts_at !== next.starts_at) {
    highlights.push('Start time updated');
  }
  if (changed.has('ends_at') && previous.ends_at !== next.ends_at) {
    highlights.push('End time updated');
  }
  if (changed.has('time_zone') && previous.time_zone !== next.time_zone) {
    highlights.push('Time zone updated');
  }

  if (changed.has('location')) {
    const prevPhysical = summarizeLocation(previous);
    const nextPhysical = summarizeLocation(next);
    if (prevPhysical !== nextPhysical) {
      highlights.push(`Venue changed: ${prevPhysical} -> ${nextPhysical}`);
    } else if (previous.location.virtual?.url !== next.location.virtual?.url) {
      highlights.push('Online access link changed');
    } else {
      highlights.push('Location details updated');
    }
  }

  if (changed.has('registration')) {
    if (hasRegistrationUrlChanged(previous, next)) {
      highlights.push('Registration link changed');
    } else if (previous.registration?.status !== next.registration?.status) {
      const nextStatus = next.registration?.status ?? 'unknown';
      highlights.push(`Registration status changed to ${nextStatus.replace(/_/g, ' ')}`);
    } else {
      highlights.push('Registration details updated');
    }
  }

  if (changed.has('tickets')) {
    if (hasTicketUrlsChanged(previous, next)) {
      highlights.push('Ticket links changed');
    } else {
      highlights.push('Tickets updated');
    }
  }

  if (changed.has('status_note')) {
    highlights.push('Status note updated');
  }

  if (changed.has('organizer') || changed.has('co_organizers')) {
    highlights.push('Organizer details updated');
  }

  if (changed.has('title')) {
    highlights.push('Event title updated');
  }

  if (highlights.length === 0 && changedFields.length > 0) {
    highlights.push('Event details updated');
  }

  return highlights;
}

export type CandidateEvaluation =
  | {
      kind: 'conflict';
      conflict: SourceConflict;
    }
  | {
      kind: 'unchanged';
      updatedRecord: SavedEventRecord;
    }
  | {
      kind: 'updated';
      updatedRecord: SavedEventRecord;
      revision: RevisionSummary;
    };

export interface CandidateEvaluationOptions {
  context: 'refresh' | 'rediscovery' | 'manual_save';
  httpStatus?: number | null;
  sourceRelationship?: SourceRelationship;
}

function makeRevisionId(eventKey: string, nowIso: string, seq: number): string {
  return `${eventKey}@${nowIso}#${seq}`;
}

/**
 * Builds a consistent `SourceBinding` from retrieval provenance and derived trust,
 * keeping `sourceRelationship` aligned with `trustLabel` and cloning array/validator fields.
 */
export function buildSourceBinding(
  provenance: RetrievalProvenance,
  trustLabel: TrustLabel,
  relationshipWarnings: readonly string[],
  nowIso: string,
  overrides: {
    suppliedUrl?: string;
    htmlEventUrl?: string | null;
    validators?: HttpValidators;
  } = {}
): SavedEventRecord['sourceBinding'] {
  return {
    suppliedUrl: overrides.suppliedUrl ?? provenance.suppliedUrl,
    documentUrl: provenance.documentUrl,
    documentOrigin: getOrigin(provenance.documentUrl),
    htmlEventUrl:
      overrides.htmlEventUrl !== undefined
        ? overrides.htmlEventUrl
        : (provenance.viaDiscovery ? provenance.suppliedUrl : null),
    declaredEventUrl: provenance.declaredEventUrl,
    trustLabel,
    sourceRelationship: trustLabel === 'source_linked' ? 'source-linked' : 'unverified',
    relationshipWarnings: [...relationshipWarnings],
    redirectHistory: [...provenance.redirectHistory],
    validators: { ...(overrides.validators ?? provenance.validators) },
    verifiedAt: nowIso
  };
}

/**
 * Builds a reset, healthy `RefreshState` after a successful save, promotion, or source switch.
 */
export function buildFreshRefreshState(
  nowIso: string,
  lastOutcome: SavedEventRecord['refreshState']['lastOutcome'],
  lastHttpStatus: number | null = 200
): SavedEventRecord['refreshState'] {
  return {
    freshness: 'fresh',
    availability: 'active',
    lastCheckedAt: nowIso,
    lastAttemptAt: nowIso,
    lastHttpStatus,
    lastOutcome,
    lastError: null,
    consecutiveFailures: 0,
    nextRetryAfter: null
  };
}

function buildRevisionSummary(
  eventKey: string,
  previous: OpenAjangEvent,
  next: OpenAjangEvent,
  comparison: ReturnType<typeof compareEventRevisions>,
  nowIso: string,
  seq: number
): RevisionSummary {
  const precisionOnly = isPrecisionRefinement(previous, next, comparison.changedFields);
  const impact = precisionOnly ? 'important' : comparison.impact;
  const changeHighlights = buildChangeHighlights(
    previous,
    next,
    comparison.changedFields
  );
  const acknowledged = impact === 'minor' || impact === 'none';

  return {
    id: makeRevisionId(eventKey, nowIso, seq),
    detectedAt: nowIso,
    impact,
    changedFields: comparison.changedFields,
    changeHighlights,
    staleUpdatedAt: comparison.staleUpdatedAt,
    precisionRefinementOnly: precisionOnly,
    previousUpdatedAt: previous.updated_at,
    nextUpdatedAt: next.updated_at,
    acknowledged
  };
}

function buildSourceConflict(
  existing: SavedEventRecord,
  incomingEvent: OpenAjangEvent,
  incomingProvenance: RetrievalProvenance,
  relationshipWarnings: readonly string[],
  validationWarnings: readonly Diagnostic[],
  nowIso: string,
  reason: SourceConflictReason,
  changedFields: string[],
  sourceRelationship?: SourceRelationship
): SourceConflict {
  return {
    detectedAt: nowIso,
    reason,
    candidateEvent: incomingEvent,
    candidateProvenance: incomingProvenance,
    ...(sourceRelationship ? { candidateSourceRelationship: sourceRelationship } : {}),
    candidateRelationshipWarnings: [...relationshipWarnings],
    candidateValidationWarnings: [...validationWarnings],
    registrationUrlChanged: hasRegistrationUrlChanged(existing.event, incomingEvent),
    ticketUrlsChanged: hasTicketUrlsChanged(existing.event, incomingEvent),
    datesChanged: hasEventDatesChanged(existing.event, incomingEvent),
    changedFields
  };
}

export interface RekeyCandidate {
  event: OpenAjangEvent;
  provenance: RetrievalProvenance;
  sourceRelationship?: SourceRelationship;
  relationshipWarnings: readonly string[];
  validationWarnings: readonly Diagnostic[];
}

/**
 * Re-keys a saved event record under `eventId(candidate.event)`, merging cleanly
 * if a record with that Event ID already exists. Never overwrites or demotes an
 * existing `source_linked` target with an `unverified_source` candidate.
 */
export function rekeySavedEventRecord(
  source: SavedEventRecord,
  target: SavedEventRecord | null,
  candidate: RekeyCandidate,
  reason: string,
  nowIso: string
): SavedEventRecord {
  const nextId = eventId(candidate.event);
  const candidateTrustLabel = deriveTrustLabel(
    candidate.provenance,
    candidate.relationshipWarnings,
    candidate.sourceRelationship
  );
  const historyEntry = {
    switchedAt: nowIso,
    fromDocumentUrl: source.sourceBinding.documentUrl,
    toDocumentUrl: candidate.provenance.documentUrl,
    reason
  };

  // Never overwrite or demote an authoritative source_linked target with an unverified copy.
  if (
    target &&
    target.sourceBinding.trustLabel === 'source_linked' &&
    candidateTrustLabel !== 'source_linked'
  ) {
    return {
      ...target,
      sourceHistory: [...target.sourceHistory, historyEntry]
    };
  }

  const nextHtmlEventUrl = candidate.provenance.viaDiscovery
    ? candidate.provenance.suppliedUrl
    : (target?.sourceBinding.htmlEventUrl ?? source.sourceBinding.htmlEventUrl);
  const baseHistory = target
    ? [...target.sourceHistory, ...source.sourceHistory]
    : [...source.sourceHistory];

  return {
    id: nextId,
    event: candidate.event,
    savedAt: target ? target.savedAt : source.savedAt,
    sourceBinding: buildSourceBinding(
      candidate.provenance,
      candidateTrustLabel,
      candidate.relationshipWarnings,
      nowIso,
      { htmlEventUrl: nextHtmlEventUrl }
    ),
    feedProvenance: target?.feedProvenance ?? source.feedProvenance,
    refreshState: buildFreshRefreshState(nowIso, 'updated'),
    validationWarnings: [...candidate.validationWarnings],
    conflict: null,
    revisions: target ? [...target.revisions] : [],
    sourceHistory: [...baseHistory, historyEntry]
  };
}

export type NativePromotionTrigger = 'gone_410' | 'not_found_404' | 'manual_refresh';

export type NativePromotionEvaluation =
  | { kind: 'not_native' }
  | { kind: 'promote_in_place'; updatedRecord: SavedEventRecord }
  | { kind: 'promote_rekey'; nextId: string; reason: string }
  | { kind: 'conflict'; conflict: SourceConflict };

function describePromotionTrigger(trigger: NativePromotionTrigger): string {
  switch (trigger) {
    case 'gone_410':
      return 'discovered after 410 Gone';
    case 'not_found_404':
      return 'discovered after 404 Not Found';
    case 'manual_refresh':
      return 'discovered on manual refresh';
  }
}

/**
 * Evaluates whether a discovered candidate from probing `declaredEventUrl` can
 * promote an `unverified_source` record to a `source_linked` native publisher.
 * Never replaces an already `source_linked` record across different IDs.
 */
export function evaluateNativePromotion(
  existing: SavedEventRecord,
  candidate: RekeyCandidate,
  nowIso: string,
  trigger: NativePromotionTrigger
): NativePromotionEvaluation {
  if (existing.sourceBinding.trustLabel === 'source_linked') {
    return { kind: 'not_native' };
  }

  const candidateTrustLabel = deriveTrustLabel(
    candidate.provenance,
    candidate.relationshipWarnings,
    candidate.sourceRelationship
  );
  if (candidateTrustLabel !== 'source_linked') {
    return { kind: 'not_native' };
  }

  const candidateId = eventId(candidate.event);
  const comparison = compareEventRevisions(existing.event, candidate.event);
  const triggerLabel = describePromotionTrigger(trigger);

  if (candidateId !== existing.id) {
    const registrationUrlChanged = hasRegistrationUrlChanged(existing.event, candidate.event);
    const ticketUrlsChanged = hasTicketUrlsChanged(existing.event, candidate.event);
    const datesChanged = hasEventDatesChanged(existing.event, candidate.event);

    if (registrationUrlChanged || ticketUrlsChanged || datesChanged) {
      return {
        kind: 'conflict',
        conflict: buildSourceConflict(
          existing,
          candidate.event,
          candidate.provenance,
          candidate.relationshipWarnings,
          candidate.validationWarnings,
          nowIso,
          'different_event_id',
          comparison.changedFields,
          candidate.sourceRelationship ?? 'source-linked'
        )
      };
    }

    return {
      kind: 'promote_rekey',
      nextId: candidateId,
      reason: `Promoted to source-linked native publisher from ${existing.id} (${triggerLabel})`
    };
  }

  const nextBinding = buildSourceBinding(
    candidate.provenance,
    'source_linked',
    candidate.relationshipWarnings,
    nowIso,
    {
      htmlEventUrl: candidate.provenance.viaDiscovery
        ? candidate.provenance.suppliedUrl
        : existing.sourceBinding.htmlEventUrl
    }
  );
  const nextSourceHistory = [
    ...existing.sourceHistory,
    {
      switchedAt: nowIso,
      fromDocumentUrl: existing.sourceBinding.documentUrl,
      toDocumentUrl: candidate.provenance.documentUrl,
      reason: `Promoted to source-linked native publisher (${triggerLabel})`
    }
  ];

  const revisions = comparison.changed
    ? [
        buildRevisionSummary(
          existing.id,
          existing.event,
          candidate.event,
          comparison,
          nowIso,
          existing.revisions.length + 1
        ),
        ...existing.revisions
      ]
    : existing.revisions;

  return {
    kind: 'promote_in_place',
    updatedRecord: {
      ...existing,
      event: candidate.event,
      sourceBinding: nextBinding,
      validationWarnings: [...candidate.validationWarnings],
      conflict: null,
      revisions,
      sourceHistory: nextSourceHistory,
      refreshState: buildFreshRefreshState(nowIso, 'updated')
    }
  };
}

/**
 * Evaluates a candidate event document against an existing saved record,
 * enforcing Event ID equality, source-origin continuity, and authoritative
 * `source_linked` precedence before replacing the stored representation.
 */
export function evaluateCandidateUpdate(
  existing: SavedEventRecord,
  incomingEvent: OpenAjangEvent,
  incomingProvenance: RetrievalProvenance,
  relationshipWarnings: readonly string[],
  validationWarnings: readonly Diagnostic[],
  nowIso: string,
  options: CandidateEvaluationOptions
): CandidateEvaluation {
  const incomingId = eventId(incomingEvent);
  const incomingOrigin = getOrigin(incomingProvenance.documentUrl);
  const comparison = compareEventRevisions(existing.event, incomingEvent);

  const buildConflict = (reason: SourceConflictReason): CandidateEvaluation => ({
    kind: 'conflict',
    conflict: buildSourceConflict(
      existing,
      incomingEvent,
      incomingProvenance,
      relationshipWarnings,
      validationWarnings,
      nowIso,
      reason,
      comparison.changedFields,
      options.sourceRelationship
    )
  });

  // 1. Exact effective Event ID must match.
  if (incomingId !== existing.id) {
    return buildConflict('different_event_id');
  }

  const derivedTrust = deriveTrustLabel(
    incomingProvenance,
    relationshipWarnings,
    options.sourceRelationship
  );
  const existingIsSourceLinked = existing.sourceBinding.trustLabel === 'source_linked';
  const promotingToNative = !existingIsSourceLinked && derivedTrust === 'source_linked';

  // 2. Source continuity check: origin must match unless manually promoting
  // an unverified copy to a source-linked native publisher for the same ID.
  const sameOrigin = incomingOrigin !== '' && incomingOrigin === existing.sourceBinding.documentOrigin;
  if (!sameOrigin && !(options.context === 'manual_save' && promotingToNative)) {
    const reason: SourceConflictReason =
      options.context === 'rediscovery' ? 'rediscovery_origin_change' : 'different_origin';
    return buildConflict(reason);
  }

  const isDirectSameBinding =
    incomingProvenance.documentUrl === existing.sourceBinding.documentUrl &&
    incomingProvenance.declaredEventUrl === existing.sourceBinding.declaredEventUrl &&
    relationshipWarnings.length === 0;

  // Direct document refreshes (refreshOpenAjang) and manual saves of a direct JSON URL
  // report viaDiscovery: false. Preserve an established 'source_linked' binding when
  // the URLs match cleanly on the same origin; never silently demote it otherwise.
  const preserveExistingSourceLinked =
    existingIsSourceLinked &&
    isDirectSameBinding &&
    (options.context === 'refresh' ||
      (options.context === 'manual_save' && incomingProvenance.viaDiscovery === false));

  if (existingIsSourceLinked && derivedTrust !== 'source_linked' && !preserveExistingSourceLinked) {
    return buildConflict(
      options.context === 'rediscovery' ? 'rediscovery_origin_change' : 'different_origin'
    );
  }

  const trustLabel: TrustLabel = preserveExistingSourceLinked
    ? 'source_linked'
    : derivedTrust;

  const nextValidators = promotingToNative && !sameOrigin
    ? { ...incomingProvenance.validators }
    : mergeValidators(
        existing.sourceBinding.validators,
        incomingProvenance.validators
      );

  const nextHtmlEventUrl =
    options.context === 'rediscovery' || (promotingToNative && incomingProvenance.viaDiscovery)
      ? (incomingProvenance.viaDiscovery
          ? incomingProvenance.suppliedUrl
          : existing.sourceBinding.htmlEventUrl)
      : existing.sourceBinding.htmlEventUrl;

  const sourceChanged = incomingProvenance.documentUrl !== existing.sourceBinding.documentUrl;
  const nextSourceHistory =
    sourceChanged || promotingToNative
      ? [
          ...existing.sourceHistory,
          {
            switchedAt: nowIso,
            fromDocumentUrl: existing.sourceBinding.documentUrl,
            toDocumentUrl: incomingProvenance.documentUrl,
            reason: promotingToNative
              ? 'Promoted to source-linked native publisher'
              : options.context === 'rediscovery'
                ? 'Rediscovered from retained HTML event page on the same origin'
                : 'Document URL updated on the same origin'
          }
        ]
      : existing.sourceHistory;

  const nextBinding = buildSourceBinding(
    incomingProvenance,
    trustLabel,
    relationshipWarnings,
    nowIso,
    {
      suppliedUrl: promotingToNative
        ? incomingProvenance.suppliedUrl
        : existing.sourceBinding.suppliedUrl,
      htmlEventUrl: nextHtmlEventUrl,
      validators: nextValidators
    }
  );

  if (!comparison.changed) {
    return {
      kind: 'unchanged',
      updatedRecord: {
        ...existing,
        sourceBinding: nextBinding,
        validationWarnings: [...validationWarnings],
        conflict: null,
        sourceHistory: nextSourceHistory,
        refreshState: buildFreshRefreshState(
          nowIso,
          promotingToNative ? 'updated' : 'unchanged',
          options.httpStatus ?? 200
        )
      }
    };
  }

  const revision = buildRevisionSummary(
    existing.id,
    existing.event,
    incomingEvent,
    comparison,
    nowIso,
    existing.revisions.length + 1
  );

  return {
    kind: 'updated',
    revision,
    updatedRecord: {
      ...existing,
      event: incomingEvent,
      sourceBinding: nextBinding,
      validationWarnings: [...validationWarnings],
      conflict: null,
      revisions: [revision, ...existing.revisions],
      sourceHistory: nextSourceHistory,
      refreshState: buildFreshRefreshState(
        nowIso,
        'updated',
        options.httpStatus ?? 200
      )
    }
  };
}
