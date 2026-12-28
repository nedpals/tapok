import type { HttpValidators } from '@openajang/resolver';
import type {
  DirectoryFeedRole,
  DiscoverEventItem,
  DiscoverFeedStatus,
  DiscoverResponse,
  FeedFetchOptions,
  FeedFetchResponse,
  InspectResponse,
  ParsedAtomFeed,
  RefreshResponse,
  ResolvedEventPayload
} from '@shared/contracts';
import type { RetrievalPort } from '../ports';

export type FakeInspectHandler = (
  url: string
) => InspectResponse | Promise<InspectResponse>;

export type FakeRefreshHandler = (
  documentUrl: string,
  validators?: HttpValidators
) => RefreshResponse | Promise<RefreshResponse>;

export type FakeFeedHandler = (
  url: string,
  validators?: HttpValidators,
  options?: FeedFetchOptions
) => FeedFetchResponse | Promise<FeedFetchResponse>;

export type FakeDiscoverHandler = (options?: {
  force?: boolean;
}) => DiscoverResponse | Promise<DiscoverResponse>;

export interface FakeRetrievalAdapter extends RetrievalPort {
  setInspect(url: string, response: InspectResponse | FakeInspectHandler): void;
  setRefresh(
    documentUrl: string,
    response: RefreshResponse | FakeRefreshHandler
  ): void;
  setFeed(url: string, response: FeedFetchResponse | FakeFeedHandler): void;
  setDiscover(response: DiscoverResponse | FakeDiscoverHandler): void;
  calls: {
    inspect: string[];
    refresh: Array<{ documentUrl: string; validators?: HttpValidators }>;
    fetchFeed: Array<{
      url: string;
      validators?: HttpValidators;
      options?: FeedFetchOptions;
    }>;
    fetchDiscover: Array<{ force?: boolean }>;
  };
}

function getRolePriority(role: DirectoryFeedRole): number {
  if (role === 'publisher') return 0;
  if (role === 'directory') return 1;
  if (role === 'converter') return 2;
  return 3;
}

function toDirectoryFeedRole(role: ParsedAtomFeed['inferredRole']): DirectoryFeedRole {
  if (role === 'publisher') return 'publisher';
  if (role === 'directory') return 'directory';
  return 'community';
}

function isSampleFeedUrl(feedUrl: string): boolean {
  return feedUrl.includes('/demo/');
}

function deriveDiscoverResponse(
  feedMap: Map<string, FeedFetchResponse | FakeFeedHandler>,
  inspectMap: Map<string, InspectResponse | FakeInspectHandler>
): DiscoverResponse {
  const nowIso = new Date().toISOString();
  const seenFeedUrls = new Set<string>();
  const feedSources: Array<{
    feed: ParsedAtomFeed;
    hydratedEntries?: Record<string, { outcome: string; resolved?: ResolvedEventPayload }>;
  }> = [];

  for (const [, entry] of feedMap.entries()) {
    if (typeof entry === 'function') continue;
    if (entry.outcome !== 'updated') continue;
    seenFeedUrls.add(entry.feed.feedUrl);
    feedSources.push({
      feed: entry.feed,
      hydratedEntries: entry.hydratedEntries
    });
  }

  for (const [, entry] of inspectMap.entries()) {
    if (typeof entry === 'function') continue;
    if (entry.kind !== 'feed') continue;
    if (seenFeedUrls.has(entry.feed.feedUrl)) continue;
    seenFeedUrls.add(entry.feed.feedUrl);
    feedSources.push({ feed: entry.feed });
  }

  const feeds: DiscoverFeedStatus[] = [];
  const candidatesByEventId = new Map<string, DiscoverEventItem[]>();

  for (const source of feedSources) {
    const { feed, hydratedEntries } = source;
    const feedId = feed.id ?? feed.feedUrl;
    const feedTitle = feed.title ?? feed.feedUrl;
    const feedRole: DirectoryFeedRole = toDirectoryFeedRole(feed.inferredRole);
    const isSample = isSampleFeedUrl(feed.feedUrl);
    let resolvedCount = 0;

    for (const atomEntry of feed.entries) {
      let resolved: ResolvedEventPayload | null = null;

      if (atomEntry.id && hydratedEntries?.[atomEntry.id]?.outcome === 'resolved') {
        resolved = hydratedEntries[atomEntry.id]?.resolved ?? null;
      }

      if (!resolved && atomEntry.documentUrl) {
        const inspectEntry = inspectMap.get(atomEntry.documentUrl);
        if (inspectEntry && typeof inspectEntry !== 'function' && inspectEntry.kind === 'event') {
          resolved = inspectEntry.resolved;
        }
      }

      if (!resolved && atomEntry.eventUrl) {
        const inspectEntry = inspectMap.get(atomEntry.eventUrl);
        if (inspectEntry && typeof inspectEntry !== 'function' && inspectEntry.kind === 'event') {
          resolved = inspectEntry.resolved;
        }
      }

      if (!resolved) continue;

      const resolvedEventId = resolved.event.id ?? atomEntry.id ?? atomEntry.documentUrl ?? '';
      if (!resolvedEventId) continue;

      resolvedCount += 1;
      const item: DiscoverEventItem = {
        eventId: resolvedEventId,
        resolved: structuredClone(resolved),
        feedId,
        feedUrl: feed.feedUrl,
        feedTitle,
        feedRole,
        isSample,
        alsoInFeedTitles: [],
        entryUpdated: atomEntry.updated ?? feed.updated ?? nowIso
      };

      const existing = candidatesByEventId.get(resolvedEventId);
      if (existing) {
        existing.push(item);
      } else {
        candidatesByEventId.set(resolvedEventId, [item]);
      }
    }

    feeds.push({
      feedId,
      feedUrl: feed.feedUrl,
      title: feedTitle,
      role: feedRole,
      isSample,
      outcome: 'ok',
      eventCount: resolvedCount
    });
  }

  const events: DiscoverEventItem[] = [];
  for (const [, candidates] of candidatesByEventId.entries()) {
    candidates.sort((a, b) => {
      const roleDiff = getRolePriority(a.feedRole) - getRolePriority(b.feedRole);
      if (roleDiff !== 0) return roleDiff;
      return a.feedTitle.localeCompare(b.feedTitle);
    });
    const primary = candidates[0];
    const otherTitles = new Set<string>();
    for (let i = 1; i < candidates.length; i += 1) {
      if (candidates[i].feedTitle !== primary.feedTitle) {
        otherTitles.add(candidates[i].feedTitle);
      }
    }
    events.push({
      ...primary,
      alsoInFeedTitles: Array.from(otherTitles).sort((a, b) => a.localeCompare(b))
    });
  }

  events.sort((a, b) => {
    const aMs = Date.parse(a.resolved.event.starts_at);
    const bMs = Date.parse(b.resolved.event.starts_at);
    if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) {
      return aMs - bMs;
    }
    return a.eventId.localeCompare(b.eventId);
  });

  return {
    manifestTitle: 'Davao Tech Communities',
    manifestUpdatedAt: nowIso,
    fetchedAt: nowIso,
    cached: false,
    events,
    feeds
  };
}

/**
 * Deterministic RetrievalPort adapter for testing ReaderEngine behavior
 * without hitting the network.
 */
export function createFakeRetrievalAdapter(): FakeRetrievalAdapter {
  const inspectMap = new Map<string, InspectResponse | FakeInspectHandler>();
  const refreshMap = new Map<string, RefreshResponse | FakeRefreshHandler>();
  const feedMap = new Map<string, FeedFetchResponse | FakeFeedHandler>();
  let discoverHandler: DiscoverResponse | FakeDiscoverHandler | null = null;

  const calls: FakeRetrievalAdapter['calls'] = {
    inspect: [],
    refresh: [],
    fetchFeed: [],
    fetchDiscover: []
  };

  return {
    calls,

    setInspect(url, response) {
      inspectMap.set(url, response);
    },

    setRefresh(documentUrl, response) {
      refreshMap.set(documentUrl, response);
    },

    setFeed(url, response) {
      feedMap.set(url, response);
    },

    setDiscover(response) {
      discoverHandler = response;
    },

    async inspect(url: string): Promise<InspectResponse> {
      calls.inspect.push(url);
      const entry = inspectMap.get(url);
      if (!entry) {
        return {
          kind: 'unsupported',
          suppliedUrl: url,
          finalUrl: null,
          sourceHost: null,
          code: 'no_openajang_found',
          message: `No stubbed inspect response for ${url}`
        };
      }
      return typeof entry === 'function' ? entry(url) : structuredClone(entry);
    },

    async refresh(
      documentUrl: string,
      validators?: HttpValidators
    ): Promise<RefreshResponse> {
      calls.refresh.push({
        documentUrl,
        validators: validators ? { ...validators } : undefined
      });
      const entry = refreshMap.get(documentUrl);
      if (!entry) {
        return {
          outcome: 'failed',
          status: null,
          reason: 'request-failed',
          message: `No stubbed refresh response for ${documentUrl}`,
          provenance: {
            suppliedUrl: documentUrl,
            finalFetchedUrl: null,
            documentUrl: null,
            retrievedAt: new Date().toISOString(),
            sourceHost: null,
            redirectHistory: [],
            httpStatus: null,
            contentType: null,
            validators: validators ? { ...validators } : {},
            conditionalRequestSent: Boolean(validators?.etag || validators?.lastModified)
          }
        };
      }
      return typeof entry === 'function'
        ? entry(documentUrl, validators)
        : structuredClone(entry);
    },

    async fetchFeed(
      url: string,
      validators?: HttpValidators,
      options?: FeedFetchOptions
    ): Promise<FeedFetchResponse> {
      calls.fetchFeed.push({
        url,
        validators: validators ? { ...validators } : undefined,
        ...(options ? { options: structuredClone(options) } : {})
      });
      const entry = feedMap.get(url);
      if (!entry) {
        return {
          outcome: 'failed',
          status: null,
          code: 'network_error',
          message: `No stubbed feed response for ${url}`,
          retrievedAt: new Date().toISOString()
        };
      }
      return typeof entry === 'function'
        ? entry(url, validators, options)
        : structuredClone(entry);
    },

    async fetchDiscover(options?: { force?: boolean }): Promise<DiscoverResponse> {
      calls.fetchDiscover.push(options ? { ...options } : {});
      if (discoverHandler !== null) {
        return typeof discoverHandler === 'function'
          ? discoverHandler(options)
          : structuredClone(discoverHandler);
      }
      return deriveDiscoverResponse(feedMap, inspectMap);
    }
  };
}
