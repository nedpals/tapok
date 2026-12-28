import {
  queryOptions,
  useQuery,
  type QueryClient,
} from '@tanstack/react-query';
import type {
  DirectoryFeedEntry,
  DirectoryFeedRole,
  DiscoverResponse,
  DiscoveredFeedLink,
  FeedRole,
  ResolvedEventPayload,
} from '@shared/contracts';
import {
  fetchCommunityDirectory,
  getBuiltInDirectoryManifest,
  hasConfiguredDirectoryUrl,
  readCachedDirectoryManifest,
  type DirectoryManifestV1,
} from '@/lib/suggestedFeeds';
import type { ReaderEngine } from './store';
import type {
  FeedProvenance,
  ReaderSnapshot,
  SavedEventRecord,
  SubscribedFeedRecord,
} from './types';
import { useReader } from './ReaderProvider';

export interface CachedEventPreview {
  url: string;
  resolved: ResolvedEventPayload;
  discoveredFeeds: DiscoveredFeedLink[];
  feedProvenance?: FeedProvenance | null;
}

export const readerKeys = {
  all: ['reader'] as const,
  snapshot: () => ['reader', 'snapshot'] as const,
  preview: (url: string) => ['reader', 'preview', url] as const,
  directory: (url?: string | null) =>
    ['reader', 'directory', url ?? 'default'] as const,
  discover: () => ['reader', 'discover'] as const,
};

export const readerMutationKeys = {
  inspectUrl: ['reader', 'mutate', 'inspectUrl'] as const,
  saveEvent: ['reader', 'mutate', 'saveEvent'] as const,
  removeEvent: ['reader', 'mutate', 'removeEvent'] as const,
  refreshEvent: ['reader', 'mutate', 'refreshEvent'] as const,
  refreshAll: ['reader', 'mutate', 'refreshAll'] as const,
  acknowledgeChanges: ['reader', 'mutate', 'acknowledgeChanges'] as const,
  resolveConflict: ['reader', 'mutate', 'resolveConflict'] as const,
  subscribeFeed: ['reader', 'mutate', 'subscribeFeed'] as const,
  followSuggestedFeed: ['reader', 'mutate', 'followSuggestedFeed'] as const,
  followStarterPack: ['reader', 'mutate', 'followStarterPack'] as const,
  unsubscribeFeed: ['reader', 'mutate', 'unsubscribeFeed'] as const,
  refreshFeed: ['reader', 'mutate', 'refreshFeed'] as const,
  updateSettings: ['reader', 'mutate', 'updateSettings'] as const,
  importBackup: ['reader', 'mutate', 'importBackup'] as const,
  importOpml: ['reader', 'mutate', 'importOpml'] as const,
  clearDemoData: ['reader', 'mutate', 'clearDemoData'] as const,
};

const EVENT_PREVIEW_STALE_TIME_MS = 5 * 60_000;
const DIRECTORY_STALE_TIME_MS = 10 * 60_000;
const DISCOVER_STALE_TIME_MS = 5 * 60_000;
export const DISCOVER_CACHE_STORAGE_KEY = 'tapok:discover-cache:v1';

function isValidDiscoverResponse(raw: unknown): raw is DiscoverResponse {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false;
  const candidate = raw as Record<string, unknown>;
  return (
    typeof candidate.manifestTitle === 'string' &&
    typeof candidate.fetchedAt === 'string' &&
    Array.isArray(candidate.events) &&
    Array.isArray(candidate.feeds)
  );
}

export function readCachedDiscoverResponse(): DiscoverResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DISCOVER_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidDiscoverResponse(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeCachedDiscoverResponse(data: DiscoverResponse): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DISCOVER_CACHE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors (private mode, quota exceeded, etc.).
  }
}

export function discoverQueryOptions(engine: ReaderEngine) {
  return queryOptions({
    queryKey: readerKeys.discover(),
    queryFn: async (): Promise<DiscoverResponse> => {
      const data = await engine.fetchDiscover();
      writeCachedDiscoverResponse(data);
      return data;
    },
    initialData: () => readCachedDiscoverResponse() ?? undefined,
    initialDataUpdatedAt: 0,
    staleTime: DISCOVER_STALE_TIME_MS,
    retry: false,
    networkMode: 'offlineFirst',
  });
}

export function directoryQueryOptions(directoryUrl?: string | null) {
  return queryOptions({
    queryKey: readerKeys.directory(directoryUrl),
    queryFn: (): Promise<DirectoryManifestV1> =>
      fetchCommunityDirectory(directoryUrl),
    staleTime: DIRECTORY_STALE_TIME_MS,
    retry: false,
    networkMode: 'offlineFirst',
  });
}

export function readerSnapshotQueryOptions(engine: ReaderEngine) {
  return queryOptions({
    queryKey: readerKeys.snapshot(),
    queryFn: async (): Promise<ReaderSnapshot> => {
      const current = engine.getSnapshot();
      if (current.loaded) return current;
      return engine.init();
    },
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
}

export function eventPreviewQueryOptions(engine: ReaderEngine, url: string) {
  return queryOptions({
    queryKey: readerKeys.preview(url),
    queryFn: async (): Promise<CachedEventPreview> => {
      const response = await engine.inspectUrl(url);
      if (response.kind !== 'event') {
        throw new Error(
          response.kind === 'unsupported'
            ? response.message
            : 'That link did not return an event document.',
        );
      }
      return {
        url,
        resolved: response.resolved,
        discoveredFeeds: response.discoveredFeeds,
        feedProvenance: null,
      };
    },
    staleTime: EVENT_PREVIEW_STALE_TIME_MS,
    retry: false,
    retryOnMount: false,
  });
}

export function findSavedEventRecord(
  snapshot: ReaderSnapshot,
  eventId: string | null | undefined,
  eventUrl: string | null | undefined,
): SavedEventRecord | null {
  if (eventId) {
    const byId = snapshot.events.find((e) => e.id === eventId);
    if (byId) return byId;
  }
  if (eventUrl) {
    return (
      snapshot.events.find(
        (e) =>
          e.sourceBinding.documentUrl === eventUrl ||
          e.sourceBinding.suppliedUrl === eventUrl ||
          e.id === eventUrl,
      ) ?? null
    );
  }
  return null;
}

function toFeedRoleFromDirectoryRole(role: DirectoryFeedRole): FeedRole {
  if (role === 'publisher') return 'publisher';
  if (role === 'directory') return 'directory';
  return 'unknown';
}

export function findDiscoverEventPreview(
  discoverData: DiscoverResponse | null | undefined,
  eventUrl: string,
  feedId?: string | null,
): CachedEventPreview | null {
  if (!discoverData) return null;
  const candidates = feedId
    ? discoverData.events.filter((item) => item.feedId === feedId)
    : discoverData.events;

  const match = candidates.find(
    (item) =>
      item.resolved.provenance.documentUrl === eventUrl ||
      item.resolved.provenance.suppliedUrl === eventUrl ||
      item.resolved.provenance.declaredEventUrl === eventUrl,
  );
  if (!match) return null;

  return {
    url: eventUrl,
    resolved: match.resolved,
    discoveredFeeds: [],
    feedProvenance: {
      feedId: match.feedId,
      feedUrl: match.feedUrl,
      feedTitle: match.feedTitle,
      feedRole: toFeedRoleFromDirectoryRole(match.feedRole),
      directoryRole: match.feedRole,
      ...(match.sourcePlatform ? { sourcePlatform: match.sourcePlatform } : {}),
      entryId: match.entryId ?? match.eventId,
      entryUpdated: match.entryUpdated,
      discoveredAt: discoverData.fetchedAt,
    },
  };
}

export function collectFollowedFeedUrls(
  feeds: ReadonlyArray<Pick<SubscribedFeedRecord, 'feedUrl' | 'selfUrl'>>,
): Set<string> {
  const urls = new Set<string>();
  for (const feed of feeds) {
    if (feed.feedUrl) urls.add(feed.feedUrl);
    if (feed.selfUrl) urls.add(feed.selfUrl);
  }
  return urls;
}

export function findDirectoryEntryForFeed(
  feed: Pick<SubscribedFeedRecord, 'feedUrl' | 'selfUrl'>,
  directory:
    | readonly DirectoryFeedEntry[]
    | ReadonlyMap<string, DirectoryFeedEntry>
    | undefined,
): DirectoryFeedEntry | undefined {
  if (!directory) return undefined;
  if (Array.isArray(directory)) {
    return (
      directory.find((entry) => entry.feedUrl === feed.feedUrl) ??
      (feed.selfUrl
        ? directory.find((entry) => entry.feedUrl === feed.selfUrl)
        : undefined)
    );
  }
  const byUrl = directory as ReadonlyMap<string, DirectoryFeedEntry>;
  return (
    byUrl.get(feed.feedUrl) ??
    (feed.selfUrl ? byUrl.get(feed.selfUrl) : undefined)
  );
}

export function findFeedEntryPreview(
  snapshot: ReaderSnapshot,
  eventUrl: string,
  feedId?: string | null,
  discoveredAtIso: string = new Date().toISOString(),
  directoryFeeds?: readonly DirectoryFeedEntry[],
): CachedEventPreview | null {
  const candidateFeeds = feedId
    ? snapshot.feeds.filter((f) => f.feedId === feedId)
    : snapshot.feeds;

  for (const feed of candidateFeeds) {
    for (const item of feed.entries) {
      if (
        item.resolvedEvent &&
        item.resolvedProvenance &&
        (item.resolvedProvenance.documentUrl === eventUrl ||
          item.entry.documentUrl === eventUrl ||
          item.entry.eventUrl === eventUrl)
      ) {
        const dirEntry = findDirectoryEntryForFeed(feed, directoryFeeds);
        return {
          url: eventUrl,
          resolved: {
            event: item.resolvedEvent,
            provenance: item.resolvedProvenance,
            ...(item.sourceRelationship
              ? { sourceRelationship: item.sourceRelationship }
              : {}),
            relationshipWarnings: item.relationshipWarnings,
            validationWarnings: item.validationWarnings,
          },
          discoveredFeeds: [],
          feedProvenance: {
            feedId: feed.feedId,
            feedUrl: feed.feedUrl,
            feedTitle: feed.title,
            feedRole: feed.role,
            ...(dirEntry ? { directoryRole: dirEntry.role } : {}),
            ...(dirEntry?.sourcePlatform
              ? { sourcePlatform: dirEntry.sourcePlatform }
              : {}),
            entryId: item.entry.id ?? '',
            entryIdStatus: item.entry.idStatus,
            entryUpdated: item.entry.updated ?? discoveredAtIso,
            discoveredAt: discoveredAtIso,
          },
        };
      }
    }
  }

  return null;
}

export function seedEventPreviewCache(
  queryClient: QueryClient,
  preview: CachedEventPreview,
): void {
  const keys = new Set<string>();
  if (preview.url) keys.add(preview.url);
  if (preview.resolved.provenance.documentUrl) {
    keys.add(preview.resolved.provenance.documentUrl);
  }
  if (preview.resolved.provenance.suppliedUrl) {
    keys.add(preview.resolved.provenance.suppliedUrl);
  }

  for (const keyUrl of keys) {
    queryClient.setQueryData<CachedEventPreview>(readerKeys.preview(keyUrl), {
      ...preview,
      url: keyUrl,
    });
  }
}

export function useReaderSnapshot(): ReaderSnapshot {
  const { engine } = useReader();
  const query = useQuery({
    ...readerSnapshotQueryOptions(engine),
    placeholderData: () => engine.getSnapshot(),
  });
  return query.data ?? engine.getSnapshot();
}

export function useEventPreviewQuery(
  url: string | null,
  options?: { enabled?: boolean },
) {
  const { engine } = useReader();
  return useQuery({
    ...eventPreviewQueryOptions(engine, url ?? ''),
    enabled: Boolean(url) && (options?.enabled ?? true),
  });
}

export function resolveDirectoryPlaceholderData(
  directoryUrl?: string | null,
): DirectoryManifestV1 | undefined {
  if (hasConfiguredDirectoryUrl(directoryUrl)) {
    return readCachedDirectoryManifest(directoryUrl) ?? undefined;
  }
  return getBuiltInDirectoryManifest();
}

export function useCommunityDirectoryQuery(directoryUrl?: string | null) {
  return useQuery({
    ...directoryQueryOptions(directoryUrl),
    placeholderData: () => resolveDirectoryPlaceholderData(directoryUrl),
  });
}

export function useDiscoverQuery() {
  const { engine } = useReader();
  return useQuery(discoverQueryOptions(engine));
}
