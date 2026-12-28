import { describe, expect, it } from 'vitest';
import type { OpenAjangEvent } from '@openajang/core';
import type { DirectoryFeedEntry } from '@shared/contracts';
import type { ReaderSnapshot, SubscribedFeedRecord } from './types';
import {
  collectFollowedFeedUrls,
  findDirectoryEntryForFeed,
  findFeedEntryPreview,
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
