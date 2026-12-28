import {
  eventId,
  validateForConsumer,
  type OpenAjangEvent
} from '@openajang/core';
import type {
  DiscoverResponse,
  HydratedFeedEntry,
  InspectResponse,
  KnownFeedEntryState,
  ParsedAtomEntry,
  ParsedAtomFeed,
  ResolvedEventPayload
} from '@shared/contracts';
import {
  buildFreshRefreshState,
  buildSourceBinding,
  deriveTrustLabel,
  evaluateCandidateUpdate,
  evaluateNativePromotion,
  mergeValidators,
  rekeySavedEventRecord,
  type NativePromotionTrigger
} from '@/features/events/sourceUpdates';
import {
  feedSourceHost,
  isAmbiguousDocumentLink,
  normalizeSubscribedFeed
} from './normalizeEntry';
import type { RetrievalPort, StoragePort } from './ports';
import {
  DEFAULT_READER_SETTINGS,
  type FeedEntryRecord,
  type FeedProvenance,
  type ReaderSettings,
  type ReaderSnapshot,
  type SavedEventRecord,
  type SubscribedFeedRecord,
  type TapokBackupV1
} from './types';

const BACKOFF_MINUTES = [5, 15, 60, 240] as const;
const FEED_RESOLVE_CONCURRENCY = 4;
const DTD_OR_ENTITY_RE = /<!\s*(?:DOCTYPE|ENTITY)\b/i;

function isSafeHttpUrlString(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/'/g, '&apos;');
}

function getXmlAttr(node: Element, attrName: string): string | null {
  const target = attrName.toLowerCase();
  for (let i = 0; i < node.attributes.length; i += 1) {
    const attr = node.attributes[i];
    if (attr.name.toLowerCase() === target) {
      return attr.value;
    }
  }
  return null;
}

function collectOpmlFeedUrls(node: Element, out: string[]): void {
  for (let i = 0; i < node.children.length; i += 1) {
    const child = node.children[i];
    const name = child.tagName.toLowerCase();
    if (name === 'outline') {
      const xmlUrl = getXmlAttr(child, 'xmlUrl')?.trim();
      if (xmlUrl && isSafeHttpUrlString(xmlUrl)) {
        out.push(xmlUrl);
      }
      collectOpmlFeedUrls(child, out);
    } else {
      collectOpmlFeedUrls(child, out);
    }
  }
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function extractOpmlFeedUrls(xml: string): string[] {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) {
      throw new Error('OPML file is not valid XML.');
    }
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'opml') {
      throw new Error('OPML file is missing an <opml> root element.');
    }
    const urls: string[] = [];
    collectOpmlFeedUrls(root, urls);
    return urls;
  }

  // Node / non-DOM fallback (e.g. unit tests without jsdom).
  const stripped = xml.replace(/<!--[\s\S]*?-->/g, '');
  if (!/<\s*opml(?:\s|>)/i.test(stripped) || !/<\s*\/\s*opml\s*>/i.test(stripped)) {
    throw new Error('OPML file is missing an <opml> root element.');
  }
  const urls: string[] = [];
  const outlineRe = /<\s*outline\b([^>]*?)\/?>/gi;
  const xmlUrlRe = /\bxmlUrl\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
  let match: RegExpExecArray | null;
  while ((match = outlineRe.exec(stripped)) !== null) {
    const attrs = match[1] ?? '';
    const urlMatch = xmlUrlRe.exec(attrs);
    const rawUrl = decodeXmlEntities((urlMatch?.[1] ?? urlMatch?.[2] ?? '').trim());
    if (rawUrl && isSafeHttpUrlString(rawUrl)) {
      urls.push(rawUrl);
    }
  }
  return urls;
}

function entryKey(entry: ParsedAtomEntry): string {
  return entry.id ?? `__missing_id_${entry.index}`;
}

function buildKnownEntries(
  previousEntries: Map<string, FeedEntryRecord>
): Record<string, KnownFeedEntryState> | undefined {
  const out: Record<string, KnownFeedEntryState> = {};
  let count = 0;

  for (const [entryId, prev] of previousEntries.entries()) {
    if (!prev.entry.id || !prev.entry.updated) continue;
    if (prev.lastResolvedAt === null || prev.resolveError) continue;
    const validators = prev.resolvedProvenance?.validators;
    const hasValidators = Boolean(validators?.etag || validators?.lastModified);
    out[entryId] = {
      updated: prev.entry.updated,
      documentUrl: prev.entry.documentUrl ?? null,
      ...(hasValidators ? { validators: { ...validators } } : {})
    };
    count += 1;
  }

  return count > 0 ? out : undefined;
}

function mapHydratedFeedEntries(
  feedEntries: readonly ParsedAtomEntry[],
  hydratedEntries: Record<string, HydratedFeedEntry>,
  previousEntries: Map<string, FeedEntryRecord>,
  nowIso: string
): FeedEntryRecord[] {
  return feedEntries.map((entry) => {
    const key = entryKey(entry);
    const hydrated = entry.id && Object.prototype.hasOwnProperty.call(hydratedEntries, entry.id)
      ? hydratedEntries[entry.id]
      : undefined;

    if (!hydrated) {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: null,
        relationshipWarnings: [],
        validationWarnings: [],
        resolveError: entry.id
          ? 'Feed entry hydration result was missing.'
          : 'Feed entry is missing an event id.',
        idMismatchError: null,
        lastResolvedAt: nowIso
      };
    }

    if (hydrated.outcome === 'unchanged') {
      const previous = previousEntries.get(key);
      if (previous) {
        return {
          ...previous,
          entry
        };
      }
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: null,
        relationshipWarnings: [],
        validationWarnings: [],
        resolveError: 'Feed entry was marked unchanged without cached data.',
        idMismatchError: null,
        lastResolvedAt: nowIso
      };
    }

    if (hydrated.outcome === 'error') {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: null,
        relationshipWarnings: [],
        validationWarnings: [],
        resolveError: hydrated.error ?? 'Unable to resolve feed entry.',
        idMismatchError: null,
        lastResolvedAt: nowIso
      };
    }

    if (hydrated.outcome === 'id_mismatch') {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: hydrated.resolved?.provenance ?? null,
        ...(hydrated.resolved?.sourceRelationship
          ? { sourceRelationship: hydrated.resolved.sourceRelationship }
          : {}),
        relationshipWarnings: hydrated.resolved?.relationshipWarnings ?? [],
        validationWarnings: hydrated.resolved?.validationWarnings ?? [],
        resolveError: null,
        idMismatchError:
          hydrated.error ?? `Event ID mismatch for feed entry "${entry.id}".`,
        lastResolvedAt: nowIso
      };
    }

    if (!hydrated.resolved) {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: null,
        relationshipWarnings: [],
        validationWarnings: [],
        resolveError: 'Feed entry resolved without an event payload.',
        idMismatchError: null,
        lastResolvedAt: nowIso
      };
    }

    const docId = eventId(hydrated.resolved.event);
    if (docId !== entry.id) {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: hydrated.resolved.provenance,
        ...(hydrated.resolved.sourceRelationship
          ? { sourceRelationship: hydrated.resolved.sourceRelationship }
          : {}),
        relationshipWarnings: hydrated.resolved.relationshipWarnings,
        validationWarnings: hydrated.resolved.validationWarnings,
        resolveError: null,
        idMismatchError: `Event ID mismatch: feed entry declares "${entry.id}" but document has "${docId}".`,
        lastResolvedAt: nowIso
      };
    }

    return {
      entry,
      resolvedEvent: hydrated.resolved.event,
      resolvedProvenance: hydrated.resolved.provenance,
      ...(hydrated.resolved.sourceRelationship
        ? { sourceRelationship: hydrated.resolved.sourceRelationship }
        : {}),
      relationshipWarnings: hydrated.resolved.relationshipWarnings,
      validationWarnings: hydrated.resolved.validationWarnings,
      resolveError: null,
      idMismatchError: null,
      lastResolvedAt: nowIso
    };
  });
}

function computeBackoffIso(now: Date, consecutiveFailures: number): string {
  const index = Math.min(Math.max(0, consecutiveFailures - 1), BACKOFF_MINUTES.length - 1);
  const minutes = BACKOFF_MINUTES[index];
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

function isStaleByAge(
  lastCheckedAt: string | null,
  now: Date,
  thresholdMinutes: number
): boolean {
  if (!lastCheckedAt) return true;
  const checkedMs = Date.parse(lastCheckedAt);
  if (Number.isNaN(checkedMs)) return true;
  return now.getTime() - checkedMs >= thresholdMinutes * 60_000;
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function run(): Promise<void> {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => run());
  await Promise.all(workers);
  return results;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneSnapshot(
  events: SavedEventRecord[],
  feeds: SubscribedFeedRecord[],
  settings: ReaderSettings,
  loaded: boolean
): ReaderSnapshot {
  return {
    events: [...events],
    feeds: [...feeds],
    settings: { ...settings },
    loaded
  };
}

export interface ReaderEngineOptions {
  retrieval: RetrievalPort;
  storage: StoragePort;
  now?: () => Date;
}

export interface ReaderEngine {
  init(): Promise<ReaderSnapshot>;
  getSnapshot(): ReaderSnapshot;
  subscribe(listener: (snapshot: ReaderSnapshot) => void): () => void;
  inspectUrl(url: string): Promise<InspectResponse>;
  fetchDiscover(options?: { force?: boolean }): Promise<DiscoverResponse>;
  saveEvent(
    resolved: ResolvedEventPayload,
    options?: { feedProvenance?: FeedProvenance | null }
  ): Promise<{ status: 'saved' | 'updated' | 'conflict'; record: SavedEventRecord }>;
  removeEvent(targetEventId: string): Promise<void>;
  refreshEvent(
    targetEventId: string,
    options?: { force?: boolean }
  ): Promise<SavedEventRecord | null>;
  refreshAll(options?: {
    onlyStale?: boolean;
  }): Promise<{ refreshedEvents: number; refreshedFeeds: number }>;
  acknowledgeChanges(targetEventId: string): Promise<void>;
  resolveConflict(
    targetEventId: string,
    decision: 'keep_current' | 'switch_source'
  ): Promise<SavedEventRecord | null>;
  subscribeFeed(feed: ParsedAtomFeed): Promise<SubscribedFeedRecord>;
  unsubscribeFeed(feedId: string): Promise<void>;
  refreshFeed(
    feedId: string,
    options?: { force?: boolean }
  ): Promise<SubscribedFeedRecord | null>;
  updateSettings(patch: Partial<ReaderSettings>): Promise<ReaderSettings>;
  exportBackup(): TapokBackupV1;
  importBackup(
    raw: string,
    options?: { mode?: 'replace' | 'merge' }
  ): Promise<{ importedEvents: number; importedFeeds: number }>;
  exportOpml(): string;
  importOpml(
    xml: string
  ): Promise<{ addedFeeds: number; skippedFeeds: number; failedFeeds: number }>;
}

/**
 * Deep local-first Reader Engine. Owns persistence, conditional refresh,
 * continuity enforcement, conflict quarantine, feed resolution, and backup
 * validation behind a single interface.
 */
export function createReaderEngine(options: ReaderEngineOptions): ReaderEngine {
  const { retrieval, storage } = options;
  const nowFn = options.now ?? (() => new Date());

  let events: SavedEventRecord[] = [];
  let feeds: SubscribedFeedRecord[] = [];
  let settings: ReaderSettings = { ...DEFAULT_READER_SETTINGS };
  let loaded = false;

  const listeners = new Set<(snapshot: ReaderSnapshot) => void>();
  const inFlightEventRefreshes = new Map<string, Promise<SavedEventRecord | null>>();
  const inFlightFeedRefreshes = new Map<string, Promise<SubscribedFeedRecord | null>>();

  function getSnapshot(): ReaderSnapshot {
    return cloneSnapshot(events, feeds, settings, loaded);
  }

  function emit(): void {
    const snap = getSnapshot();
    for (const listener of listeners) {
      listener(snap);
    }
  }

  function findEventIndex(targetEventId: string): number {
    return events.findIndex((item) => item.id === targetEventId);
  }

  function findFeedIndex(targetFeedId: string): number {
    return feeds.findIndex((item) => item.feedId === targetFeedId);
  }

  async function upsertEvent(record: SavedEventRecord): Promise<void> {
    const idx = findEventIndex(record.id);
    if (idx === -1) {
      events = [...events, record];
    } else {
      events = events.map((item, i) => (i === idx ? record : item));
    }
    await storage.saveEvent(record);
    emit();
  }

  async function replaceEventWithRekey(
    oldId: string,
    nextRecord: SavedEventRecord
  ): Promise<void> {
    await storage.saveEvent(nextRecord);
    await storage.deleteEvent(oldId);
    const remaining = events.filter(
      (item) => item.id !== oldId && item.id !== nextRecord.id
    );
    events = [...remaining, nextRecord];
    emit();
  }

  function normalizeComparableUrl(raw: string): string {
    try {
      const parsed = new URL(raw);
      parsed.hash = '';
      if (parsed.pathname.length > 1) {
        parsed.pathname = parsed.pathname.replace(/\/+$/, '');
      }
      return parsed.toString();
    } catch {
      return raw.trim();
    }
  }

  function getNativeProbeUrl(existing: SavedEventRecord): string | null {
    if (existing.sourceBinding.trustLabel === 'source_linked') {
      return null;
    }
    const normalizedDocUrl = normalizeComparableUrl(existing.sourceBinding.documentUrl);
    const candidates = [
      existing.sourceBinding.declaredEventUrl,
      existing.event.url,
      existing.sourceBinding.htmlEventUrl
    ];
    for (const raw of candidates) {
      if (!raw) continue;
      const trimmed = raw.trim();
      if (!trimmed || !isSafeHttpUrlString(trimmed)) continue;
      if (normalizeComparableUrl(trimmed) === normalizedDocUrl) continue;
      return trimmed;
    }
    return null;
  }

  async function probeForNativePublisher(
    existing: SavedEventRecord,
    trigger: NativePromotionTrigger,
    nowIso: string
  ): Promise<{
    outcome: 'promoted' | 'conflict' | 'none';
    record?: SavedEventRecord;
    probedUrl: string | null;
    probeResult: InspectResponse | null;
  }> {
    const probeUrl = getNativeProbeUrl(existing);
    if (!probeUrl) {
      return { outcome: 'none', probedUrl: null, probeResult: null };
    }

    let probeResult: InspectResponse;
    try {
      probeResult = await retrieval.inspect(probeUrl);
    } catch {
      return { outcome: 'none', probedUrl: probeUrl, probeResult: null };
    }

    if (probeResult.kind !== 'event') {
      return { outcome: 'none', probedUrl: probeUrl, probeResult };
    }

    const candidate = {
      event: probeResult.resolved.event,
      provenance: probeResult.resolved.provenance,
      sourceRelationship: probeResult.resolved.sourceRelationship,
      relationshipWarnings: probeResult.resolved.relationshipWarnings,
      validationWarnings: probeResult.resolved.validationWarnings
    };

    const evaluation = evaluateNativePromotion(existing, candidate, nowIso, trigger);
    if (evaluation.kind === 'promote_in_place') {
      await upsertEvent(evaluation.updatedRecord);
      return {
        outcome: 'promoted',
        record: evaluation.updatedRecord,
        probedUrl: probeUrl,
        probeResult
      };
    }

    if (evaluation.kind === 'promote_rekey') {
      const targetIdx = findEventIndex(evaluation.nextId);
      const target = targetIdx === -1 ? null : events[targetIdx];
      const rekeyed = rekeySavedEventRecord(
        existing,
        target,
        candidate,
        evaluation.reason,
        nowIso
      );
      await replaceEventWithRekey(existing.id, rekeyed);
      return {
        outcome: 'promoted',
        record: rekeyed,
        probedUrl: probeUrl,
        probeResult
      };
    }

    if (evaluation.kind === 'conflict') {
      return {
        outcome: 'conflict',
        record: {
          ...existing,
          conflict: evaluation.conflict
        },
        probedUrl: probeUrl,
        probeResult
      };
    }

    return { outcome: 'none', probedUrl: probeUrl, probeResult };
  }

  async function upsertFeed(record: SubscribedFeedRecord): Promise<void> {
    const idx = findFeedIndex(record.feedId);
    if (idx === -1) {
      feeds = [...feeds, record];
    } else {
      feeds = feeds.map((item, i) => (i === idx ? record : item));
    }
    await storage.saveFeed(record);
    emit();
  }

  async function resolveFeedEntry(
    entry: ParsedAtomEntry,
    previous: FeedEntryRecord | undefined,
    nowIso: string,
    force: boolean
  ): Promise<FeedEntryRecord> {
    // Skip re-resolving unchanged entries unless forced or never resolved.
    if (
      !force &&
      previous &&
      entry.updated &&
      previous.entry.updated === entry.updated &&
      previous.lastResolvedAt !== null &&
      !previous.resolveError
    ) {
      return {
        ...previous,
        entry
      };
    }

    if (isAmbiguousDocumentLink(entry)) {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: null,
        relationshipWarnings: [],
        validationWarnings: [],
        resolveError: 'Feed entry declares multiple distinct OpenAjang document links.',
        idMismatchError: null,
        lastResolvedAt: nowIso
      };
    }

    if (!entry.id) {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: null,
        relationshipWarnings: [],
        validationWarnings: [],
        resolveError: 'Feed entry is missing an event id.',
        idMismatchError: null,
        lastResolvedAt: nowIso
      };
    }

    if (!entry.documentUrl) {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: null,
        relationshipWarnings: [],
        validationWarnings: [],
        resolveError: 'Feed entry is missing an OpenAjang document link.',
        idMismatchError: null,
        lastResolvedAt: nowIso
      };
    }

    const result = await retrieval.inspect(entry.documentUrl);
    if (result.kind !== 'event') {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: null,
        relationshipWarnings: [],
        validationWarnings: [],
        resolveError:
          result.kind === 'unsupported'
            ? result.message
            : 'Feed entry document URL did not resolve to an event.',
        idMismatchError: null,
        lastResolvedAt: nowIso
      };
    }

    // Per FEEDS.md §2: effective Event ID MUST exactly equal entry.id.
    const docId = eventId(result.resolved.event);
    if (docId !== entry.id) {
      return {
        entry,
        resolvedEvent: null,
        resolvedProvenance: result.resolved.provenance,
        ...(result.resolved.sourceRelationship
          ? { sourceRelationship: result.resolved.sourceRelationship }
          : {}),
        relationshipWarnings: result.resolved.relationshipWarnings,
        validationWarnings: result.resolved.validationWarnings,
        resolveError: null,
        idMismatchError: `Event ID mismatch: feed entry declares "${entry.id}" but document has "${docId}".`,
        lastResolvedAt: nowIso
      };
    }

    return {
      entry,
      resolvedEvent: result.resolved.event,
      resolvedProvenance: result.resolved.provenance,
      ...(result.resolved.sourceRelationship
        ? { sourceRelationship: result.resolved.sourceRelationship }
        : {}),
      relationshipWarnings: result.resolved.relationshipWarnings,
      validationWarnings: result.resolved.validationWarnings,
      resolveError: null,
      idMismatchError: null,
      lastResolvedAt: nowIso
    };
  }

  async function init(): Promise<ReaderSnapshot> {
    const data = await storage.loadAll();
    events = [...data.events];
    feeds = [...data.feeds];
    settings = {
      ...DEFAULT_READER_SETTINGS,
      ...data.settings
    };
    loaded = true;
    emit();
    return getSnapshot();
  }

  function subscribe(listener: (snapshot: ReaderSnapshot) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  async function inspectUrl(url: string): Promise<InspectResponse> {
    return retrieval.inspect(url);
  }

  async function fetchDiscover(discoverOptions?: {
    force?: boolean;
  }): Promise<DiscoverResponse> {
    if (!retrieval.fetchDiscover) {
      throw new Error('Discover endpoint is not configured for this retrieval adapter.');
    }
    return retrieval.fetchDiscover(discoverOptions);
  }

  async function saveEvent(
    resolved: ResolvedEventPayload,
    saveOptions?: { feedProvenance?: FeedProvenance | null }
  ): Promise<{ status: 'saved' | 'updated' | 'conflict'; record: SavedEventRecord }> {
    const nowIso = nowFn().toISOString();
    const id = eventId(resolved.event);
    const existingIdx = findEventIndex(id);

    if (existingIdx !== -1) {
      const existing = events[existingIdx];
      const evaluation = evaluateCandidateUpdate(
        existing,
        resolved.event,
        resolved.provenance,
        resolved.relationshipWarnings,
        resolved.validationWarnings,
        nowIso,
        {
          context: 'manual_save',
          httpStatus: 200,
          sourceRelationship: resolved.sourceRelationship
        }
      );

      if (evaluation.kind === 'conflict') {
        const quarantined: SavedEventRecord = {
          ...existing,
          conflict: evaluation.conflict
        };
        await upsertEvent(quarantined);
        return { status: 'conflict', record: quarantined };
      }

      const nextRecord: SavedEventRecord = {
        ...evaluation.updatedRecord,
        feedProvenance: saveOptions?.feedProvenance ?? existing.feedProvenance
      };
      await upsertEvent(nextRecord);
      return { status: 'updated', record: nextRecord };
    }

    const htmlEventUrl = resolved.provenance.viaDiscovery
      ? resolved.provenance.suppliedUrl
      : null;
    const trustLabel = deriveTrustLabel(
      resolved.provenance,
      resolved.relationshipWarnings,
      resolved.sourceRelationship
    );

    const record: SavedEventRecord = {
      id,
      event: resolved.event,
      savedAt: nowIso,
      sourceBinding: buildSourceBinding(
        resolved.provenance,
        trustLabel,
        resolved.relationshipWarnings,
        nowIso,
        { htmlEventUrl }
      ),
      feedProvenance: saveOptions?.feedProvenance ?? null,
      refreshState: buildFreshRefreshState(nowIso, 'initial'),
      validationWarnings: [...resolved.validationWarnings],
      conflict: null,
      revisions: [],
      sourceHistory: []
    };

    await upsertEvent(record);
    return { status: 'saved', record };
  }

  async function removeEvent(targetEventId: string): Promise<void> {
    events = events.filter((item) => item.id !== targetEventId);
    await storage.deleteEvent(targetEventId);
    emit();
  }

  async function refreshEvent(
    targetEventId: string,
    refreshOptions?: { force?: boolean }
  ): Promise<SavedEventRecord | null> {
    const existingInFlight = inFlightEventRefreshes.get(targetEventId);
    if (existingInFlight) {
      return existingInFlight;
    }

    const promise = (async (): Promise<SavedEventRecord | null> => {
      const idx = findEventIndex(targetEventId);
      if (idx === -1) return null;

      const existing = events[idx];
      const now = nowFn();
      const nowIso = now.toISOString();

      if (!refreshOptions?.force) {
        if (
          existing.refreshState.nextRetryAfter &&
          now.getTime() < Date.parse(existing.refreshState.nextRetryAfter)
        ) {
          return existing;
        }
      }

      // On manual refresh of an unverified copy, probe declaredEventUrl via standard
      // 0.1 discovery to promote to a source_linked native publisher if one appears.
      if (refreshOptions?.force && existing.sourceBinding.trustLabel !== 'source_linked') {
        const probe = await probeForNativePublisher(existing, 'manual_refresh', nowIso);
        if (probe.outcome === 'promoted' && probe.record) {
          return probe.record;
        }
        if (probe.outcome === 'conflict' && probe.record) {
          const quarantined: SavedEventRecord = {
            ...probe.record,
            refreshState: {
              ...existing.refreshState,
              lastAttemptAt: nowIso
            }
          };
          await upsertEvent(quarantined);
          return quarantined;
        }
      }

      const result = await retrieval.refresh(
        existing.sourceBinding.documentUrl,
        existing.sourceBinding.validators
      );

      if (result.outcome === 'unchanged') {
        const updated: SavedEventRecord = {
          ...existing,
          sourceBinding: {
            ...existing.sourceBinding,
            validators: mergeValidators(
              existing.sourceBinding.validators,
              result.provenance.validators
            ),
            verifiedAt: nowIso
          },
          refreshState: {
            freshness: 'fresh',
            availability: 'active',
            lastCheckedAt: nowIso,
            lastAttemptAt: nowIso,
            lastHttpStatus: 304,
            lastOutcome: 'unchanged',
            lastError: null,
            consecutiveFailures: 0,
            nextRetryAfter: null
          }
        };
        await upsertEvent(updated);
        return updated;
      }

      if (result.outcome === 'updated') {
        const evaluation = evaluateCandidateUpdate(
          existing,
          result.event,
          result.provenance,
          result.relationshipWarnings,
          result.validationWarnings,
          nowIso,
          {
            context: 'refresh',
            httpStatus: 200,
            sourceRelationship: result.sourceRelationship
          }
        );

        if (evaluation.kind === 'conflict') {
          const quarantined: SavedEventRecord = {
            ...existing,
            conflict: evaluation.conflict,
            refreshState: {
              ...existing.refreshState,
              lastAttemptAt: nowIso,
              lastHttpStatus: 200,
              lastError: null,
              consecutiveFailures: 0,
              nextRetryAfter: null
            }
          };
          await upsertEvent(quarantined);
          return quarantined;
        }

        await upsertEvent(evaluation.updatedRecord);
        return evaluation.updatedRecord;
      }

      if (result.outcome === 'not_found') {
        let probedUrl: string | null = null;
        let probedResult: InspectResponse | null = null;

        if (existing.sourceBinding.trustLabel !== 'source_linked') {
          const probe = await probeForNativePublisher(existing, 'not_found_404', nowIso);
          probedUrl = probe.probedUrl;
          probedResult = probe.probeResult;
          if (probe.outcome === 'promoted' && probe.record) {
            return probe.record;
          }
          if (probe.outcome === 'conflict' && probe.record) {
            const failures = existing.refreshState.consecutiveFailures + 1;
            const quarantined: SavedEventRecord = {
              ...probe.record,
              refreshState: {
                ...existing.refreshState,
                freshness: 'stale',
                availability: 'unavailable_404',
                lastAttemptAt: nowIso,
                lastHttpStatus: 404,
                lastOutcome: 'not_found',
                lastError:
                  'Document returned 404 and discovery found a source-linked page with a different event ID.',
                consecutiveFailures: failures,
                nextRetryAfter: computeBackoffIso(now, failures)
              }
            };
            await upsertEvent(quarantined);
            return quarantined;
          }
        }

        // Attempt rediscovery from the retained HTML Event URL per spec §8.3.
        if (existing.sourceBinding.htmlEventUrl) {
          const rediscovered =
            probedUrl === existing.sourceBinding.htmlEventUrl && probedResult !== null
              ? probedResult
              : await retrieval.inspect(existing.sourceBinding.htmlEventUrl);
          if (rediscovered.kind === 'event') {
            const evaluation = evaluateCandidateUpdate(
              existing,
              rediscovered.resolved.event,
              rediscovered.resolved.provenance,
              rediscovered.resolved.relationshipWarnings,
              rediscovered.resolved.validationWarnings,
              nowIso,
              {
                context: 'rediscovery',
                httpStatus: 200,
                sourceRelationship: rediscovered.resolved.sourceRelationship
              }
            );

            if (evaluation.kind === 'conflict') {
              const quarantined: SavedEventRecord = {
                ...existing,
                conflict: evaluation.conflict,
                refreshState: {
                  ...existing.refreshState,
                  freshness: 'stale',
                  availability: 'unavailable_404',
                  lastAttemptAt: nowIso,
                  lastHttpStatus: 404,
                  lastOutcome: 'not_found',
                  lastError:
                    'Document returned 404 and rediscovery found a conflicting source.',
                  consecutiveFailures: existing.refreshState.consecutiveFailures + 1,
                  nextRetryAfter: computeBackoffIso(
                    now,
                    existing.refreshState.consecutiveFailures + 1
                  )
                }
              };
              await upsertEvent(quarantined);
              return quarantined;
            }

            await upsertEvent(evaluation.updatedRecord);
            return evaluation.updatedRecord;
          }
        }

        const failures = existing.refreshState.consecutiveFailures + 1;
        const unavailable: SavedEventRecord = {
          ...existing,
          refreshState: {
            ...existing.refreshState,
            freshness: 'stale',
            availability: 'unavailable_404',
            lastAttemptAt: nowIso,
            lastHttpStatus: 404,
            lastOutcome: 'not_found',
            lastError: 'Document returned 404 Not Found and could not be rediscovered.',
            consecutiveFailures: failures,
            nextRetryAfter: computeBackoffIso(now, failures)
          }
        };
        await upsertEvent(unavailable);
        return unavailable;
      }

      if (result.outcome === 'gone') {
        if (existing.sourceBinding.trustLabel !== 'source_linked') {
          const probe = await probeForNativePublisher(existing, 'gone_410', nowIso);
          if (probe.outcome === 'promoted' && probe.record) {
            return probe.record;
          }
          if (probe.outcome === 'conflict' && probe.record) {
            const quarantined: SavedEventRecord = {
              ...probe.record,
              refreshState: {
                ...existing.refreshState,
                freshness: 'stale',
                availability: 'removed_410',
                lastAttemptAt: nowIso,
                lastHttpStatus: 410,
                lastOutcome: 'gone',
                lastError:
                  'Document was removed (410 Gone) and discovery found a source-linked page with a different event ID.',
                consecutiveFailures: 0,
                nextRetryAfter: null
              }
            };
            await upsertEvent(quarantined);
            return quarantined;
          }
        }

        // 410 Gone is removal, never cancellation. Clear any stale conflict
        // against the removed source document.
        const removed: SavedEventRecord = {
          ...existing,
          conflict: null,
          refreshState: {
            ...existing.refreshState,
            freshness: 'stale',
            availability: 'removed_410',
            lastAttemptAt: nowIso,
            lastHttpStatus: 410,
            lastOutcome: 'gone',
            lastError: 'Document was removed by the publisher (410 Gone).',
            consecutiveFailures: 0,
            nextRetryAfter: null
          }
        };
        await upsertEvent(removed);
        return removed;
      }

      // Failed (invalid 200, network error, 5xx, security block).
      const failures = existing.refreshState.consecutiveFailures + 1;
      const failed: SavedEventRecord = {
        ...existing,
        refreshState: {
          ...existing.refreshState,
          freshness: 'stale',
          lastAttemptAt: nowIso,
          lastHttpStatus: result.status,
          lastOutcome: 'failed',
          lastError: result.message,
          consecutiveFailures: failures,
          nextRetryAfter: computeBackoffIso(now, failures)
        }
      };
      await upsertEvent(failed);
      return failed;
    })();

    inFlightEventRefreshes.set(targetEventId, promise);
    try {
      return await promise;
    } finally {
      inFlightEventRefreshes.delete(targetEventId);
    }
  }

  async function acknowledgeChanges(targetEventId: string): Promise<void> {
    const idx = findEventIndex(targetEventId);
    if (idx === -1) return;
    const existing = events[idx];
    const hasUnread = existing.revisions.some((rev) => !rev.acknowledged);
    if (!hasUnread) return;

    const updated: SavedEventRecord = {
      ...existing,
      revisions: existing.revisions.map((rev) => ({
        ...rev,
        acknowledged: true
      }))
    };
    await upsertEvent(updated);
  }

  async function resolveConflict(
    targetEventId: string,
    decision: 'keep_current' | 'switch_source'
  ): Promise<SavedEventRecord | null> {
    const idx = findEventIndex(targetEventId);
    if (idx === -1) return null;
    const existing = events[idx];
    if (!existing.conflict) return existing;

    const nowIso = nowFn().toISOString();

    if (decision === 'keep_current') {
      const updated: SavedEventRecord = {
        ...existing,
        conflict: null
      };
      await upsertEvent(updated);
      return updated;
    }

    const { conflict } = existing;
    const nextId = eventId(conflict.candidateEvent);

    if (nextId !== existing.id) {
      const targetIdx = findEventIndex(nextId);
      const target = targetIdx === -1 ? null : events[targetIdx];
      const rekeyed = rekeySavedEventRecord(
        existing,
        target,
        {
          event: conflict.candidateEvent,
          provenance: conflict.candidateProvenance,
          sourceRelationship: conflict.candidateSourceRelationship,
          relationshipWarnings: conflict.candidateRelationshipWarnings,
          validationWarnings: conflict.candidateValidationWarnings
        },
        `User resolved conflict (${conflict.reason}) by switching source from ${existing.id}`,
        nowIso
      );
      await replaceEventWithRekey(existing.id, rekeyed);
      return rekeyed;
    }

    const switchedTrustLabel = deriveTrustLabel(
      conflict.candidateProvenance,
      conflict.candidateRelationshipWarnings,
      conflict.candidateSourceRelationship
    );

    const nextHtmlEventUrl = conflict.candidateProvenance.viaDiscovery
      ? conflict.candidateProvenance.suppliedUrl
      : existing.sourceBinding.htmlEventUrl;

    const switched: SavedEventRecord = {
      ...existing,
      event: conflict.candidateEvent,
      sourceBinding: buildSourceBinding(
        conflict.candidateProvenance,
        switchedTrustLabel,
        conflict.candidateRelationshipWarnings,
        nowIso,
        { htmlEventUrl: nextHtmlEventUrl }
      ),
      validationWarnings: [...conflict.candidateValidationWarnings],
      conflict: null,
      sourceHistory: [
        ...existing.sourceHistory,
        {
          switchedAt: nowIso,
          fromDocumentUrl: existing.sourceBinding.documentUrl,
          toDocumentUrl: conflict.candidateProvenance.documentUrl,
          reason: `User resolved conflict (${conflict.reason}) by switching source`
        }
      ],
      refreshState: buildFreshRefreshState(nowIso, 'updated')
    };

    await upsertEvent(switched);
    return switched;
  }

  async function subscribeFeed(feed: ParsedAtomFeed): Promise<SubscribedFeedRecord> {
    const nowIso = nowFn().toISOString();
    const resolvedFeedId = feed.id ?? feed.feedUrl;
    const existingIdx = findFeedIndex(resolvedFeedId);
    const previousEntries = new Map<string, FeedEntryRecord>(
      existingIdx === -1
        ? []
        : feeds[existingIdx].entries.map((item) => [entryKey(item.entry), item])
    );

    let entries: FeedEntryRecord[] | null = null;
    let responseValidators = {};
    if (feed.entries.length > 0) {
      const knownEntries = buildKnownEntries(previousEntries);
      const batchResponse = await retrieval.fetchFeed(feed.feedUrl, undefined, {
        resolveEntries: true,
        ...(knownEntries ? { knownEntries } : {})
      });
      if (batchResponse.outcome === 'updated' && batchResponse.hydratedEntries) {
        responseValidators = batchResponse.validators;
        entries = mapHydratedFeedEntries(
          batchResponse.feed.entries,
          batchResponse.hydratedEntries,
          previousEntries,
          nowIso
        );
      }
    }

    if (!entries) {
      entries = await mapWithConcurrency(
        feed.entries,
        FEED_RESOLVE_CONCURRENCY,
        (entry) => resolveFeedEntry(entry, previousEntries.get(entryKey(entry)), nowIso, false)
      );
    }

    const host = feedSourceHost(feed);
    const record: SubscribedFeedRecord = {
      feedId: resolvedFeedId,
      feedUrl: feed.feedUrl,
      title: feed.title ?? host,
      authorName: feed.author?.name ?? null,
      htmlUrl: feed.alternateUrl ?? null,
      selfUrl: feed.selfUrl ?? null,
      sourceHost: host,
      role: feed.inferredRole,
      feedUpdated: feed.updated ?? nowIso,
      subscribedAt: existingIdx === -1 ? nowIso : feeds[existingIdx].subscribedAt,
      lastCheckedAt: nowIso,
      lastAttemptAt: nowIso,
      lastError: null,
      validators: { ...responseValidators },
      entries
    };

    await upsertFeed(record);
    return record;
  }

  async function unsubscribeFeed(feedId: string): Promise<void> {
    feeds = feeds.filter((item) => item.feedId !== feedId);
    await storage.deleteFeed(feedId);
    emit();
  }

  async function refreshFeed(
    feedId: string,
    refreshOptions?: { force?: boolean }
  ): Promise<SubscribedFeedRecord | null> {
    const existingInFlight = inFlightFeedRefreshes.get(feedId);
    if (existingInFlight) {
      return existingInFlight;
    }

    const promise = (async (): Promise<SubscribedFeedRecord | null> => {
      const idx = findFeedIndex(feedId);
      if (idx === -1) return null;

      const existing = feeds[idx];
      const nowIso = nowFn().toISOString();

      const previousEntries = new Map<string, FeedEntryRecord>(
        existing.entries.map((item) => [entryKey(item.entry), item])
      );
      const knownEntries = refreshOptions?.force
        ? undefined
        : buildKnownEntries(previousEntries);

      const response = await retrieval.fetchFeed(
        existing.feedUrl,
        existing.validators,
        {
          resolveEntries: true,
          ...(knownEntries ? { knownEntries } : {})
        }
      );

      if (response.outcome === 'unchanged') {
        const updated: SubscribedFeedRecord = {
          ...existing,
          lastCheckedAt: nowIso,
          lastAttemptAt: nowIso,
          lastError: null,
          validators: mergeValidators(existing.validators, response.validators)
        };
        await upsertFeed(updated);
        return updated;
      }

      if (response.outcome === 'failed') {
        const failed: SubscribedFeedRecord = {
          ...existing,
          lastAttemptAt: nowIso,
          lastError: response.message
        };
        await upsertFeed(failed);
        return failed;
      }

      const entries = response.hydratedEntries
        ? mapHydratedFeedEntries(
            response.feed.entries,
            response.hydratedEntries,
            previousEntries,
            nowIso
          )
        : await mapWithConcurrency(
            response.feed.entries,
            FEED_RESOLVE_CONCURRENCY,
            (entry) =>
              resolveFeedEntry(
                entry,
                previousEntries.get(entryKey(entry)),
                nowIso,
                Boolean(refreshOptions?.force)
              )
          );

      const host = feedSourceHost(response.feed);
      const updated: SubscribedFeedRecord = {
        ...existing,
        title: response.feed.title ?? existing.title,
        authorName: response.feed.author?.name ?? null,
        htmlUrl: response.feed.alternateUrl ?? null,
        selfUrl: response.feed.selfUrl ?? null,
        sourceHost: host || existing.sourceHost,
        role: response.feed.inferredRole,
        feedUpdated: response.feed.updated ?? existing.feedUpdated,
        lastCheckedAt: nowIso,
        lastAttemptAt: nowIso,
        lastError: null,
        validators: mergeValidators(existing.validators, response.validators),
        entries
      };

      await upsertFeed(updated);
      return updated;
    })();

    inFlightFeedRefreshes.set(feedId, promise);
    try {
      return await promise;
    } finally {
      inFlightFeedRefreshes.delete(feedId);
    }
  }

  async function refreshAll(refreshOptions?: {
    onlyStale?: boolean;
  }): Promise<{ refreshedEvents: number; refreshedFeeds: number }> {
    const now = nowFn();
    const onlyStale = refreshOptions?.onlyStale ?? false;
    const threshold = settings.staleThresholdMinutes;

    const eventIds = events
      .filter((record) => {
        if (record.refreshState.availability === 'removed_410') return false;
        if (!onlyStale) return true;
        return (
          record.refreshState.freshness !== 'fresh' ||
          isStaleByAge(record.refreshState.lastCheckedAt, now, threshold)
        );
      })
      .map((record) => record.id);

    const feedIds = feeds
      .filter((feed) => {
        if (!onlyStale) return true;
        return (
          feed.lastError !== null ||
          isStaleByAge(feed.lastCheckedAt, now, threshold)
        );
      })
      .map((feed) => feed.feedId);

    for (const id of eventIds) {
      await refreshEvent(id, { force: !onlyStale });
    }
    for (const feedId of feedIds) {
      await refreshFeed(feedId, { force: !onlyStale });
    }

    return {
      refreshedEvents: eventIds.length,
      refreshedFeeds: feedIds.length
    };
  }

  async function updateSettings(patch: Partial<ReaderSettings>): Promise<ReaderSettings> {
    settings = {
      ...settings,
      ...patch
    };
    await storage.saveSettings(settings);
    emit();
    return { ...settings };
  }

  function exportBackup(): TapokBackupV1 {
    return {
      format: 'tapok-backup',
      version: 1,
      exportedAt: nowFn().toISOString(),
      events: [...events],
      feeds: [...feeds],
      settings: { ...settings }
    };
  }

  async function importBackup(
    raw: string,
    importOptions?: { mode?: 'replace' | 'merge' }
  ): Promise<{ importedEvents: number; importedFeeds: number }> {
    const mode = importOptions?.mode ?? 'replace';

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('Backup file is not valid JSON.');
    }

    if (!isRecord(parsed)) {
      throw new Error('Backup file must be a JSON object.');
    }
    if (parsed.format !== 'tapok-backup' || parsed.version !== 1) {
      throw new Error('Unsupported backup format or version.');
    }
    if (!Array.isArray(parsed.events) || !Array.isArray(parsed.feeds)) {
      throw new Error('Backup file is missing events or feeds arrays.');
    }

    const validatedEvents: SavedEventRecord[] = [];
    for (const item of parsed.events) {
      if (!isRecord(item) || typeof item.id !== 'string' || !isRecord(item.event)) {
        throw new Error('Backup contains a malformed saved event record.');
      }
      if (!isRecord(item.sourceBinding) || !isRecord(item.refreshState)) {
        throw new Error(`Saved event "${item.id}" is missing source binding or refresh state.`);
      }
      const checked = validateForConsumer(item.event as OpenAjangEvent);
      if (!checked.valid || !checked.event) {
        const firstMsg = checked.errors[0]?.message ?? 'Validation failed';
        throw new Error(`Saved event "${item.id}" failed validation: ${firstMsg}`);
      }
      const canonicalId = eventId(checked.event);
      if (canonicalId !== item.id) {
        throw new Error(
          `Saved event ID mismatch in backup: record "${item.id}" vs document "${canonicalId}".`
        );
      }
      validatedEvents.push({
        ...(item as unknown as SavedEventRecord),
        event: checked.event
      });
    }

    const validatedFeeds: SubscribedFeedRecord[] = [];
    for (const item of parsed.feeds) {
      if (
        !isRecord(item) ||
        typeof item.feedId !== 'string' ||
        typeof item.feedUrl !== 'string' ||
        !Array.isArray(item.entries)
      ) {
        throw new Error('Backup contains a malformed feed record.');
      }

      const validatedEntries: FeedEntryRecord[] = [];
      for (const rawEntry of item.entries) {
        if (!isRecord(rawEntry) || !isRecord(rawEntry.entry)) {
          throw new Error(`Feed "${item.feedId}" contains a malformed entry record.`);
        }
        if (rawEntry.resolvedEvent !== null && rawEntry.resolvedEvent !== undefined) {
          const checkedEntry = validateForConsumer(rawEntry.resolvedEvent as OpenAjangEvent);
          if (!checkedEntry.valid || !checkedEntry.event) {
            const firstMsg = checkedEntry.errors[0]?.message ?? 'Validation failed';
            throw new Error(
              `Feed "${item.feedId}" entry event failed validation: ${firstMsg}`
            );
          }
          validatedEntries.push({
            ...(rawEntry as unknown as FeedEntryRecord),
            resolvedEvent: checkedEntry.event
          });
        } else {
          validatedEntries.push(rawEntry as unknown as FeedEntryRecord);
        }
      }

      validatedFeeds.push(
        normalizeSubscribedFeed({
          ...(item as unknown as SubscribedFeedRecord),
          entries: validatedEntries
        })
      );
    }

    const rawSettings = isRecord(parsed.settings) ? parsed.settings : {};
    let validatedProxyBaseUrl: string | null = null;
    if (
      rawSettings.proxyBaseUrl !== undefined &&
      rawSettings.proxyBaseUrl !== null
    ) {
      if (typeof rawSettings.proxyBaseUrl !== 'string') {
        throw new Error('Backup settings.proxyBaseUrl must be a string or null.');
      }
      const trimmedProxy = rawSettings.proxyBaseUrl.trim();
      if (trimmedProxy.length > 0) {
        if (!isSafeHttpUrlString(trimmedProxy)) {
          throw new Error('Backup settings.proxyBaseUrl must be a valid http or https URL.');
        }
        validatedProxyBaseUrl = trimmedProxy;
      }
    }

    const nextSettings: ReaderSettings = {
      proxyBaseUrl: validatedProxyBaseUrl,
      staleThresholdMinutes:
        typeof rawSettings.staleThresholdMinutes === 'number' &&
        Number.isFinite(rawSettings.staleThresholdMinutes) &&
        rawSettings.staleThresholdMinutes > 0
          ? rawSettings.staleThresholdMinutes
          : DEFAULT_READER_SETTINGS.staleThresholdMinutes
    };

    if (mode === 'merge') {
      const existingEventIds = new Set(events.map((item) => item.id));
      const existingFeedIds = new Set(feeds.map((item) => item.feedId));
      const existingFeedUrls = new Set(feeds.map((item) => item.feedUrl));

      const addedEvents = validatedEvents.filter((item) => {
        if (existingEventIds.has(item.id)) return false;
        existingEventIds.add(item.id);
        return true;
      });
      const addedFeeds = validatedFeeds.filter((item) => {
        if (existingFeedIds.has(item.feedId) || existingFeedUrls.has(item.feedUrl)) {
          return false;
        }
        existingFeedIds.add(item.feedId);
        existingFeedUrls.add(item.feedUrl);
        return true;
      });

      const mergedEvents = [...events, ...addedEvents];
      const mergedFeeds = [...feeds, ...addedFeeds];
      const mergedSettings = { ...settings };

      await storage.replaceAll({
        events: mergedEvents,
        feeds: mergedFeeds,
        settings: mergedSettings
      });

      events = mergedEvents;
      feeds = mergedFeeds;
      settings = mergedSettings;
      loaded = true;
      emit();

      return {
        importedEvents: addedEvents.length,
        importedFeeds: addedFeeds.length
      };
    }

    await storage.replaceAll({
      events: validatedEvents,
      feeds: validatedFeeds,
      settings: nextSettings
    });

    events = validatedEvents;
    feeds = validatedFeeds;
    settings = nextSettings;
    loaded = true;
    emit();

    return {
      importedEvents: validatedEvents.length,
      importedFeeds: validatedFeeds.length
    };
  }

  function exportOpml(): string {
    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<opml version="2.0">',
      '  <head>',
      '    <title>Tapok Subscribed Feeds</title>',
      `    <dateCreated>${escapeXmlAttr(nowFn().toUTCString())}</dateCreated>`,
      '  </head>',
      '  <body>'
    ];

    for (const feed of feeds) {
      if (!isSafeHttpUrlString(feed.feedUrl)) continue;
      const attrs = [
        `text="${escapeXmlAttr(feed.title)}"`,
        `title="${escapeXmlAttr(feed.title)}"`,
        'type="rss"',
        `xmlUrl="${escapeXmlAttr(feed.feedUrl)}"`
      ];
      if (feed.htmlUrl && isSafeHttpUrlString(feed.htmlUrl)) {
        attrs.push(`htmlUrl="${escapeXmlAttr(feed.htmlUrl)}"`);
      }
      lines.push(`    <outline ${attrs.join(' ')} />`);
    }

    lines.push('  </body>', '</opml>');
    return lines.join('\n');
  }

  async function importOpml(
    xml: string
  ): Promise<{ addedFeeds: number; skippedFeeds: number; failedFeeds: number }> {
    if (DTD_OR_ENTITY_RE.test(xml)) {
      throw new Error('OPML file rejected: DOCTYPE and ENTITY declarations are not allowed.');
    }

    let rawUrls: string[];
    try {
      rawUrls = extractOpmlFeedUrls(xml);
    } catch (err) {
      if (err instanceof Error && err.message.includes('<opml>')) {
        throw err;
      }
      throw new Error('OPML file is not valid XML.');
    }

    const uniqueUrls: string[] = [];
    const seenUrls = new Set<string>();
    for (const url of rawUrls) {
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);
      uniqueUrls.push(url);
    }

    const subscribedUrls = new Set<string>();
    for (const feed of feeds) {
      if (feed.feedUrl) subscribedUrls.add(feed.feedUrl);
      if (feed.selfUrl) subscribedUrls.add(feed.selfUrl);
    }
    let addedFeeds = 0;
    let skippedFeeds = 0;
    let failedFeeds = 0;

    for (const url of uniqueUrls) {
      if (subscribedUrls.has(url)) {
        skippedFeeds += 1;
        continue;
      }

      try {
        const result = await inspectUrl(url);
        if (result.kind === 'feed') {
          const subscribed = await subscribeFeed(result.feed);
          subscribedUrls.add(subscribed.feedUrl);
          if (subscribed.selfUrl) subscribedUrls.add(subscribed.selfUrl);
          subscribedUrls.add(url);
          addedFeeds += 1;
        } else {
          failedFeeds += 1;
        }
      } catch {
        failedFeeds += 1;
      }
    }

    return { addedFeeds, skippedFeeds, failedFeeds };
  }

  return {
    init,
    getSnapshot,
    subscribe,
    inspectUrl,
    fetchDiscover,
    saveEvent,
    removeEvent,
    refreshEvent,
    refreshAll,
    acknowledgeChanges,
    resolveConflict,
    subscribeFeed,
    unsubscribeFeed,
    refreshFeed,
    updateSettings,
    exportBackup,
    importBackup,
    exportOpml,
    importOpml
  };
}
