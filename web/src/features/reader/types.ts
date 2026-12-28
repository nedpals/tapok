import type {
  ChangeImpact,
  Diagnostic,
  EventActionPolicy,
  EventTiming,
  Freshness,
  OpenAjangEvent,
  PricingClassification
} from '@openajang/core';
import type {
  HttpValidators,
  RetrievalProvenance,
  SourceRelationship
} from '@openajang/resolver';
import type {
  DirectoryFeedRole,
  FeedRole,
  ParsedAtomEntry
} from '@shared/contracts';
import type { ParsedProvenanceExtension } from '@/features/events/provenanceExtension';

export type TrustLabel = 'source_linked' | 'unverified_source';

export type AvailabilityState = 'active' | 'unavailable_404' | 'removed_410';

export type RefreshOutcomeKind =
  | 'initial'
  | 'updated'
  | 'unchanged'
  | 'not_found'
  | 'gone'
  | 'failed';

export interface SourceBinding {
  suppliedUrl: string;
  documentUrl: string;
  documentOrigin: string;
  htmlEventUrl: string | null;
  declaredEventUrl: string;
  trustLabel: TrustLabel;
  sourceRelationship?: SourceRelationship;
  relationshipWarnings: string[];
  redirectHistory: string[];
  validators: HttpValidators;
  verifiedAt: string | null;
}

export interface FeedProvenance {
  feedId: string;
  feedUrl: string;
  feedTitle: string;
  feedRole: FeedRole;
  directoryRole?: DirectoryFeedRole;
  sourcePlatform?: string;
  entryId: string;
  entryIdStatus?: ParsedAtomEntry['idStatus'];
  entryUpdated: string;
  discoveredAt: string;
}

export interface RefreshState {
  freshness: Freshness;
  availability: AvailabilityState;
  lastCheckedAt: string | null;
  lastAttemptAt: string | null;
  lastHttpStatus: number | null;
  lastOutcome: RefreshOutcomeKind;
  lastError: string | null;
  consecutiveFailures: number;
  nextRetryAfter: string | null;
}

export type SourceConflictReason =
  | 'different_origin'
  | 'different_event_id'
  | 'rediscovery_origin_change';

export interface SourceConflict {
  detectedAt: string;
  reason: SourceConflictReason;
  candidateEvent: OpenAjangEvent;
  candidateProvenance: RetrievalProvenance;
  candidateSourceRelationship?: SourceRelationship;
  candidateRelationshipWarnings: string[];
  candidateValidationWarnings: Diagnostic[];
  registrationUrlChanged: boolean;
  ticketUrlsChanged: boolean;
  datesChanged?: boolean;
  changedFields: string[];
}

export interface RevisionSummary {
  id: string;
  detectedAt: string;
  impact: ChangeImpact;
  changedFields: string[];
  changeHighlights: string[];
  staleUpdatedAt: boolean;
  precisionRefinementOnly: boolean;
  previousUpdatedAt: string;
  nextUpdatedAt: string;
  acknowledged: boolean;
}

export interface SourceHistoryEntry {
  switchedAt: string;
  fromDocumentUrl: string;
  toDocumentUrl: string;
  reason: string;
}

export interface SavedEventRecord {
  /** Exact opaque effective Event ID via eventId(event). */
  id: string;
  event: OpenAjangEvent;
  savedAt: string;
  sourceBinding: SourceBinding;
  feedProvenance: FeedProvenance | null;
  refreshState: RefreshState;
  validationWarnings: Diagnostic[];
  conflict: SourceConflict | null;
  revisions: RevisionSummary[];
  sourceHistory: SourceHistoryEntry[];
}

export interface FeedEntryRecord {
  entry: ParsedAtomEntry;
  resolvedEvent: OpenAjangEvent | null;
  resolvedProvenance: RetrievalProvenance | null;
  sourceRelationship?: SourceRelationship;
  relationshipWarnings: string[];
  validationWarnings: Diagnostic[];
  resolveError: string | null;
  idMismatchError: string | null;
  lastResolvedAt: string | null;
}

export interface SubscribedFeedRecord {
  feedId: string;
  feedUrl: string;
  title: string;
  authorName: string | null;
  htmlUrl: string | null;
  selfUrl: string | null;
  sourceHost: string;
  role: FeedRole;
  feedUpdated: string;
  subscribedAt: string;
  lastCheckedAt: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  validators: HttpValidators;
  entries: FeedEntryRecord[];
}

export interface ReaderSettings {
  proxyBaseUrl: string | null;
  staleThresholdMinutes: number;
}

export interface ReaderSnapshot {
  events: SavedEventRecord[];
  feeds: SubscribedFeedRecord[];
  settings: ReaderSettings;
  loaded: boolean;
}

export interface TapokBackupV1 {
  format: 'tapok-backup';
  version: 1;
  exportedAt: string;
  events: SavedEventRecord[];
  feeds: SubscribedFeedRecord[];
  settings: ReaderSettings;
}

export type EventBucket = 'ongoing' | 'upcoming' | 'postponed' | 'past_cancelled';

export interface DateStubDisplay {
  month: string;
  day: string;
  weekday: string | null;
  muted: boolean;
}

export interface DateRangeDisplay {
  primary: string;
  secondary: string | null;
  isDateOnly: boolean;
  timezoneMismatchNote: string | null;
  dateStub: DateStubDisplay;
}

export interface PhysicalLocationDisplay {
  headline: string;
  addressLines: string[];
  instructions: string[];
  tentative: boolean;
  toBeAnnounced: boolean;
}

export interface VirtualLocationDisplay {
  headline: string;
  platform: string | null;
  url: string | null;
  linkLabel: string;
  instructions: string[];
  tentative: boolean;
  toBeAnnounced: boolean;
}

export interface LocationDisplay {
  mode: 'physical' | 'virtual' | 'hybrid';
  summary: string;
  physical: PhysicalLocationDisplay | null;
  virtual: VirtualLocationDisplay | null;
}

export interface IcsExportResult {
  ics: string;
  filename: string;
}

export interface EventDisplayModel {
  record: SavedEventRecord;
  timing: EventTiming;
  actionPolicy: EventActionPolicy;
  pricing: PricingClassification;
  bucket: EventBucket;
  dateDisplay: DateRangeDisplay;
  locationDisplay: LocationDisplay;
  descriptionParagraphs: string[];
  statusNoteParagraphs: string[];
  icsExport: IcsExportResult | null;
  hasUnreadUpdates: boolean;
  unreadRevisions: RevisionSummary[];
  isStale: boolean;
  isRemoved: boolean;
  isUnavailable: boolean;
  isPostponed: boolean;
  isCancelled: boolean;
  isRescheduled: boolean;
  isEnded: boolean;
  sourceHost: string;
  disclosedProvenance: ParsedProvenanceExtension | null;
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  proxyBaseUrl: null,
  staleThresholdMinutes: 15
};
