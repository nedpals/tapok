import { eventId } from '@openajang/core';
import {
  assertSafeUrl,
  fetchSafeResource,
  type Transport
} from '@openajang/resolver/node';
import type {
  DiscoverEventItem,
  DiscoverFeedStatus,
  DiscoverResponse,
  DirectoryFeedEntry,
  DirectoryFeedRole,
  DirectoryManifestV1
} from '../shared/contracts.js';
import {
  buildBuiltInDirectoryManifest,
  isSafeHttpUrl,
  parseDirectoryManifest
} from '../shared/directory.js';
import type { RetrievalService } from './retrieval.js';

const DEFAULT_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 512 * 1024;
const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_CONCURRENCY = 4;

const ROLE_PRIORITY: Record<DirectoryFeedRole, number> = {
  publisher: 0,
  community: 1,
  directory: 2,
  converter: 3
};

export interface DiscoverServiceOptions {
  retrieval: RetrievalService;
  origin: string;
  directoryUrl?: string;
  transport?: Transport;
  allowPrivateIps?: boolean;
  cacheTtlMs?: number;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  concurrency?: number;
  now?: () => Date;
}

export interface DiscoverCallOptions {
  force?: boolean;
}

export interface DiscoverService {
  discover(options?: DiscoverCallOptions): Promise<DiscoverResponse>;
}

interface CandidateEvent {
  eventId: string;
  item: DiscoverEventItem;
  sortTime: number;
}

function compareStrings(a: string, b: string): number {
  const lowerA = a.toLowerCase();
  const lowerB = b.toLowerCase();
  if (lowerA < lowerB) return -1;
  if (lowerA > lowerB) return 1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareCandidates(a: CandidateEvent, b: CandidateEvent): number {
  const roleDiff = ROLE_PRIORITY[a.item.feedRole] - ROLE_PRIORITY[b.item.feedRole];
  if (roleDiff !== 0) return roleDiff;

  const titleDiff = compareStrings(a.item.feedTitle, b.item.feedTitle);
  if (titleDiff !== 0) return titleDiff;

  const idDiff = compareStrings(a.item.feedId, b.item.feedId);
  if (idDiff !== 0) return idDiff;

  return compareStrings(a.item.feedUrl, b.item.feedUrl);
}

function parseStartTime(raw: string | undefined): number {
  if (!raw) return Number.POSITIVE_INFINITY;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00Z` : raw;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const workerCount = Math.max(1, Math.min(limit, items.length));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await fn(items[index]);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

function deduplicateEvents(candidates: CandidateEvent[]): DiscoverEventItem[] {
  const grouped = new Map<string, CandidateEvent[]>();
  for (const candidate of candidates) {
    const existing = grouped.get(candidate.eventId);
    if (existing) {
      existing.push(candidate);
    } else {
      grouped.set(candidate.eventId, [candidate]);
    }
  }

  const resolved: Array<{ item: DiscoverEventItem; sortTime: number }> = [];

  for (const group of grouped.values()) {
    group.sort(compareCandidates);
    const winner = group[0];
    const alsoSet = new Set<string>();
    for (let i = 1; i < group.length; i += 1) {
      const otherTitle = group[i].item.feedTitle;
      if (otherTitle !== winner.item.feedTitle) {
        alsoSet.add(otherTitle);
      }
    }
    const alsoInFeedTitles = Array.from(alsoSet).sort(compareStrings);
    resolved.push({
      item: {
        ...winner.item,
        alsoInFeedTitles
      },
      sortTime: winner.sortTime
    });
  }

  resolved.sort((a, b) => {
    if (a.sortTime !== b.sortTime) return a.sortTime - b.sortTime;
    const titleDiff = compareStrings(
      a.item.resolved.event.title,
      b.item.resolved.event.title
    );
    if (titleDiff !== 0) return titleDiff;
    return compareStrings(a.item.eventId, b.item.eventId);
  });

  return resolved.map((entry) => entry.item);
}

export function createDiscoverService(
  options: DiscoverServiceOptions
): DiscoverService {
  const origin = options.origin.replace(/\/+$/, '');
  const directoryUrl = options.directoryUrl?.trim() || undefined;
  const allowPrivateIps = options.allowPrivateIps ?? false;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const now = options.now ?? (() => new Date());

  let cachedEntry: { response: DiscoverResponse; cachedAtMs: number } | null = null;
  let lastGoodManifest: DirectoryManifestV1 | null = null;
  let inFlight: Promise<DiscoverResponse> | null = null;

  async function loadManifest(): Promise<{
    manifest: DirectoryManifestV1;
    usedFallbackFromRemoteError: boolean;
  }> {
    if (!directoryUrl) {
      return {
        manifest: buildBuiltInDirectoryManifest(origin),
        usedFallbackFromRemoteError: false
      };
    }

    try {
      if (!isSafeHttpUrl(directoryUrl)) {
        throw new Error('Directory URL must be an http or https URL without credentials.');
      }
      assertSafeUrl(directoryUrl, allowPrivateIps);

      const res = await fetchSafeResource(directoryUrl, {
        ...(options.transport ? { transport: options.transport } : {}),
        allowPrivateIps,
        timeoutMs,
        maxBytes,
        maxRedirects,
        accept: 'application/json, */*;q=0.1',
        userAgent: 'Tapok-Discover/0.1'
      });

      if (res.status < 200 || res.status >= 300) {
        throw new Error(`Directory manifest returned HTTP ${res.status}.`);
      }

      const parsedJson: unknown = JSON.parse(res.text);
      const manifest = parseDirectoryManifest(parsedJson);
      if (!manifest) {
        throw new Error('Directory manifest failed schema validation.');
      }

      lastGoodManifest = manifest;
      return { manifest, usedFallbackFromRemoteError: false };
    } catch {
      if (lastGoodManifest) {
        return { manifest: lastGoodManifest, usedFallbackFromRemoteError: true };
      }
      return {
        manifest: buildBuiltInDirectoryManifest(origin),
        usedFallbackFromRemoteError: true
      };
    }
  }

  async function fetchSingleFeed(feed: DirectoryFeedEntry): Promise<{
    status: DiscoverFeedStatus;
    candidates: CandidateEvent[];
  }> {
    const baseStatus = {
      feedId: feed.id,
      feedUrl: feed.feedUrl,
      title: feed.title,
      role: feed.role,
      ...(feed.sourcePlatform ? { sourcePlatform: feed.sourcePlatform } : {}),
      isSample: feed.isSample
    };

    try {
      const result = await options.retrieval.fetchFeed(feed.feedUrl, undefined, {
        resolveEntries: true
      });

      if (result.outcome === 'failed') {
        return {
          status: {
            ...baseStatus,
            outcome: 'failed',
            eventCount: 0,
            error: result.message
          },
          candidates: []
        };
      }

      if (result.outcome === 'unchanged') {
        const previousEvents = (cachedEntry?.response.events ?? []).filter(
          (item) => item.feedId === feed.id
        );
        const preservedCandidates: CandidateEvent[] = previousEvents.map((item) => ({
          eventId: item.eventId,
          sortTime: parseStartTime(item.resolved.event.starts_at),
          item: {
            ...item,
            alsoInFeedTitles: []
          }
        }));
        return {
          status: {
            ...baseStatus,
            outcome: 'ok',
            eventCount: preservedCandidates.length
          },
          candidates: preservedCandidates
        };
      }

      const candidates: CandidateEvent[] = [];
      const hydratedMap = result.hydratedEntries ?? {};

      for (const entry of result.feed.entries) {
        if (!entry.id) continue;
        const hydrated = Object.prototype.hasOwnProperty.call(hydratedMap, entry.id)
          ? hydratedMap[entry.id]
          : undefined;
        if (!hydrated || hydrated.outcome !== 'resolved' || !hydrated.resolved) {
          continue;
        }

        const canonicalId = eventId(hydrated.resolved.event);
        const entryUpdated = entry.updated || hydrated.resolved.event.updated_at;
        candidates.push({
          eventId: canonicalId,
          sortTime: parseStartTime(hydrated.resolved.event.starts_at),
          item: {
            eventId: canonicalId,
            resolved: hydrated.resolved,
            feedId: feed.id,
            feedUrl: feed.feedUrl,
            feedTitle: feed.title,
            feedRole: feed.role,
            ...(feed.sourcePlatform ? { sourcePlatform: feed.sourcePlatform } : {}),
            isSample: feed.isSample,
            alsoInFeedTitles: [],
            entryUpdated
          }
        });
      }

      return {
        status: {
          ...baseStatus,
          outcome: 'ok',
          eventCount: candidates.length
        },
        candidates
      };
    } catch (err) {
      return {
        status: {
          ...baseStatus,
          outcome: 'failed',
          eventCount: 0,
          error: err instanceof Error ? err.message : String(err)
        },
        candidates: []
      };
    }
  }

  async function runDiscover(): Promise<DiscoverResponse> {
    const { manifest, usedFallbackFromRemoteError } = await loadManifest();

    if (usedFallbackFromRemoteError && cachedEntry) {
      return { ...cachedEntry.response, cached: true };
    }

    const feedResults = await mapWithConcurrency(
      manifest.feeds,
      concurrency,
      fetchSingleFeed
    );

    const feeds = feedResults.map((result) => result.status);
    const allCandidates = feedResults.flatMap((result) => result.candidates);
    const anyOk = feeds.some((f) => f.outcome === 'ok');

    // Stale-while-error: if every feed failed during refresh and we have a prior
    // response, keep serving the stale cache rather than wiping discovery results.
    if (manifest.feeds.length > 0 && !anyOk && cachedEntry) {
      return { ...cachedEntry.response, cached: true };
    }

    const events = deduplicateEvents(allCandidates);
    const fetchedAtDate = now();
    const response: DiscoverResponse = {
      manifestTitle: manifest.title,
      manifestUpdatedAt: manifest.updated_at,
      fetchedAt: fetchedAtDate.toISOString(),
      cached: false,
      events,
      feeds
    };

    cachedEntry = {
      response,
      cachedAtMs: fetchedAtDate.getTime()
    };

    return response;
  }

  async function discover(callOptions?: DiscoverCallOptions): Promise<DiscoverResponse> {
    const force = callOptions?.force === true;
    const nowMs = now().getTime();

    if (!force && cachedEntry && nowMs - cachedEntry.cachedAtMs < cacheTtlMs) {
      return { ...cachedEntry.response, cached: true };
    }

    if (inFlight) {
      return inFlight;
    }

    const promise = runDiscover().finally(() => {
      inFlight = null;
    });
    inFlight = promise;
    return promise;
  }

  return { discover };
}
