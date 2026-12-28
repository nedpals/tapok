import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OpenAjangEvent } from '@openajang/core';
import type { DirectoryFeedEntry } from '@shared/contracts';
import liveManifestJson from '../../../public/directory.davao.json';
import {
  fetchCommunityDirectory,
  getBuiltInDirectoryManifest,
} from '@/lib/suggestedFeeds';
import type {
  ReaderSnapshot,
  SavedEventRecord,
  SubscribedFeedRecord,
} from './types';
import { clearDemoDataFromEngine } from './mutations';
import {
  collectFollowedFeedUrls,
  findDirectoryEntryForFeed,
  findFeedEntryPreview,
  resolveDirectoryPlaceholderData,
} from './queries';

function makeSubscribedFeed(
  overrides?: Partial<SubscribedFeedRecord>,
): SubscribedFeedRecord {
  const event: OpenAjangEvent = {
    openajang: '0.1',
    type: 'event',
    id: 'https://www.meetup.com/durianpy/events/1/',
    url: 'https://www.meetup.com/durianpy/events/1/',
    title: 'DurianPy Meetup',
    status: 'scheduled',
    updated_at: '2026-12-01T08:00:00Z',
    starts_at: '2026-12-20T18:00:00+08:00',
    time_zone: 'Asia/Manila',
    organizer: { name: 'DurianPy' },
    location: {
      type: 'physical',
      physical: { name: 'Davao Hub' },
    },
  };

  return {
    feedId: 'urn:example:feed:durianpy',
    feedUrl: 'https://feeds.example.org/redirect/durianpy',
    selfUrl: 'https://feeds.example.org/canonical/durianpy.atom',
    title: 'DurianPy',
    authorName: 'Example Converter',
    htmlUrl: 'https://www.meetup.com/durianpy/',
    sourceHost: 'feeds.example.org',
    role: 'directory',
    feedUpdated: '2026-12-01T08:00:00Z',
    subscribedAt: '2026-12-01T08:00:00Z',
    lastCheckedAt: '2026-12-01T08:00:00Z',
    lastAttemptAt: '2026-12-01T08:00:00Z',
    lastError: null,
    validators: {},
    entries: [
      {
        entry: {
          index: 0,
          id: event.id ?? event.url,
          idStatus: 'unverified',
          title: event.title,
          updated: '2026-12-01T08:00:00Z',
          documentUrl: 'https://feeds.example.org/events/durianpy-1.json',
          eventUrl: event.url,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
        resolvedEvent: event,
        resolvedProvenance: {
          suppliedUrl: 'https://feeds.example.org/events/durianpy-1.json',
          finalFetchedUrl: 'https://feeds.example.org/events/durianpy-1.json',
          documentUrl: 'https://feeds.example.org/events/durianpy-1.json',
          sourceHost: 'feeds.example.org',
          declaredEventUrl: event.url,
          redirectHistory: [],
          retrievedAt: '2026-12-01T08:00:00Z',
          viaDiscovery: false,
          contentType: 'application/vnd.openajang+json',
          validators: {},
        },
        relationshipWarnings: [],
        validationWarnings: [],
        resolveError: null,
        idMismatchError: null,
        lastResolvedAt: '2026-12-01T08:00:00Z',
      },
    ],
    ...overrides,
  };
}

describe('redirected feed URL and selfUrl matching', () => {
  const directoryEntry: DirectoryFeedEntry = {
    id: 'durianpy',
    title: 'DurianPy',
    description: 'Python meetups.',
    feedUrl: 'https://feeds.example.org/canonical/durianpy.atom',
    host: 'feeds.example.org',
    tags: ['Davao', 'Python'],
    role: 'converter',
    sourcePlatform: 'Meetup',
    isSample: false,
  };

  it('collects both feedUrl and standard Atom selfUrl for followed feeds', () => {
    const feed = makeSubscribedFeed();
    const followed = collectFollowedFeedUrls([feed]);

    expect(followed.has(feed.feedUrl)).toBe(true);
    expect(followed.has(feed.selfUrl!)).toBe(true);
  });

  it('matches directory metadata via selfUrl when a feed was followed through a redirecting URL', () => {
    const feed = makeSubscribedFeed();
    const map = new Map([[directoryEntry.feedUrl, directoryEntry]]);

    expect(findDirectoryEntryForFeed(feed, map)).toEqual(directoryEntry);
    expect(findDirectoryEntryForFeed(feed, [directoryEntry])).toEqual(
      directoryEntry,
    );
  });

  it('preserves directoryRole and sourcePlatform on findFeedEntryPreview via selfUrl', () => {
    const feed = makeSubscribedFeed();
    const snapshot: ReaderSnapshot = {
      loaded: true,
      events: [],
      feeds: [feed],
      settings: { proxyBaseUrl: null, staleThresholdMinutes: 30 },
    };

    const preview = findFeedEntryPreview(
      snapshot,
      'https://feeds.example.org/events/durianpy-1.json',
      feed.feedId,
      '2026-12-01T08:00:00Z',
      [directoryEntry],
    );

    expect(preview?.feedProvenance).toMatchObject({
      directoryRole: 'converter',
      sourcePlatform: 'Meetup',
    });
  });
});

function createStorageStub() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('resolveDirectoryPlaceholderData', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses the built-in demo directory when no directory URL is configured', () => {
    const placeholder = resolveDirectoryPlaceholderData(null);
    expect(placeholder).toEqual(getBuiltInDirectoryManifest());
  });

  it('returns undefined when a directory URL is configured and no cached manifest exists', () => {
    const localStorage = createStorageStub();
    vi.stubGlobal('window', { localStorage });

    expect(
      resolveDirectoryPlaceholderData('https://tapok.davao/directory.davao.json'),
    ).toBeUndefined();
  });

  it('returns the cached real directory manifest when configured and previously cached', async () => {
    const localStorage = createStorageStub();
    vi.stubGlobal('window', { localStorage });

    const liveUrl = 'https://tapok.davao/directory.davao.json';
    const fetched = await fetchCommunityDirectory(
      liveUrl,
      async () =>
        new Response(JSON.stringify(liveManifestJson), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );

    const placeholder = resolveDirectoryPlaceholderData(liveUrl);
    expect(placeholder).toEqual(fetched);
    expect(placeholder?.feeds.every((feed) => !feed.isSample)).toBe(true);
  });
});

describe('clearDemoDataFromEngine', () => {
  it('removes only demo feeds and saved demo events while preserving real data', async () => {
    const realFeed = makeSubscribedFeed();
    const demoFeed = makeSubscribedFeed({
      feedId: 'http://localhost:4321/demo/events.atom',
      feedUrl: 'http://localhost:4321/demo/events.atom',
      selfUrl: 'http://localhost:4321/demo/events.atom',
      htmlUrl: 'http://localhost:4321/demo/events/davao-build-night-2027/',
      title: 'Davao Open Web Demo Events',
    });

    const baseSavedEvent: SavedEventRecord = {
      id: 'https://www.meetup.com/durianpy/events/1/',
      event: realFeed.entries[0]!.resolvedEvent!,
      savedAt: '2026-12-01T08:00:00Z',
      sourceBinding: {
        suppliedUrl: 'https://feeds.example.org/events/durianpy-1.json',
        documentUrl: 'https://feeds.example.org/events/durianpy-1.json',
        documentOrigin: 'https://feeds.example.org',
        htmlEventUrl: null,
        declaredEventUrl: 'https://www.meetup.com/durianpy/events/1/',
        trustLabel: 'source_linked',
        relationshipWarnings: [],
        redirectHistory: [],
        validators: {},
        verifiedAt: '2026-12-01T08:00:00Z',
      },
      feedProvenance: null,
      refreshState: {
        freshness: 'fresh',
        availability: 'active',
        lastCheckedAt: '2026-12-01T08:00:00Z',
        lastAttemptAt: '2026-12-01T08:00:00Z',
        lastHttpStatus: 200,
        lastOutcome: 'initial',
        lastError: null,
        consecutiveFailures: 0,
        nextRetryAfter: null,
      },
      validationWarnings: [],
      conflict: null,
      revisions: [],
      sourceHistory: [],
    };

    const demoSavedEvent: SavedEventRecord = {
      ...baseSavedEvent,
      id: 'urn:openajang:demo:davao-build-night-2027',
      event: {
        ...baseSavedEvent.event,
        id: 'urn:openajang:demo:davao-build-night-2027',
        url: 'http://localhost:4321/demo/events/davao-build-night-2027/',
        title: 'Davao Build Night 2027',
      },
    };

    const unsubscribed: string[] = [];
    const removed: string[] = [];
    const fakeEngine = {
      getSnapshot: (): ReaderSnapshot => ({
        loaded: true,
        feeds: [realFeed, demoFeed],
        events: [baseSavedEvent, demoSavedEvent],
        settings: { proxyBaseUrl: null, staleThresholdMinutes: 30 },
      }),
      unsubscribeFeed: async (feedId: string) => {
        unsubscribed.push(feedId);
      },
      removeEvent: async (eventId: string) => {
        removed.push(eventId);
      },
    };

    const result = await clearDemoDataFromEngine(fakeEngine);

    expect(result).toEqual({ removedEvents: 1, removedFeeds: 1 });
    expect(unsubscribed).toEqual(['http://localhost:4321/demo/events.atom']);
    expect(removed).toEqual(['urn:openajang:demo:davao-build-night-2027']);
  });
});
