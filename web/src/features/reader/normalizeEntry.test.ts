import { describe, expect, it } from 'vitest';
import { createFakeRetrievalAdapter } from './adapters/fakeRetrieval';
import { createMemoryStorageAdapter } from './adapters/memoryStorage';
import {
  isAmbiguousDocumentLink,
  normalizeFeedEntry,
  normalizeSubscribedFeed,
} from './normalizeEntry';
import { createReaderEngine } from './store';
import type { SubscribedFeedRecord } from './types';

describe('normalizeFeedEntry', () => {
  it('normalizes a legacy FeedEntrySummary into a ParsedAtomEntry', () => {
    const normalized = normalizeFeedEntry(
      {
        id: 'urn:uuid:11111111-1111-4111-8111-111111111111',
        title: 'Davao Build Night',
        summary: 'Monthly builder meetup',
        updated: '2026-10-30T09:00:00Z',
        published: '2026-10-01T09:00:00Z',
        htmlUrl: 'https://davaojs.org/events/build-night/',
        documentUrl: 'https://davaojs.org/events/build-night/event.openajang.json',
        ambiguousDocumentLinks: false,
      },
      2
    );

    expect(normalized).toEqual({
      index: 2,
      id: 'urn:uuid:11111111-1111-4111-8111-111111111111',
      idStatus: 'unverified',
      title: 'Davao Build Night',
      summary: 'Monthly builder meetup',
      updated: '2026-10-30T09:00:00Z',
      published: '2026-10-01T09:00:00Z',
      eventUrl: 'https://davaojs.org/events/build-night/',
      documentUrl: 'https://davaojs.org/events/build-night/event.openajang.json',
      categories: [],
      links: [],
      issues: [],
      usable: true,
    });
    expect(isAmbiguousDocumentLink(normalized)).toBe(false);
  });

  it('marks legacy entries with ambiguousDocumentLinks as unusable with an issue', () => {
    const normalized = normalizeFeedEntry(
      {
        id: 'urn:uuid:22222222-2222-4222-8222-222222222222',
        title: 'Ambiguous Entry',
        summary: null,
        updated: '2026-10-30T09:00:00Z',
        published: null,
        htmlUrl: null,
        documentUrl: 'https://davaojs.org/events/a.openajang.json',
        ambiguousDocumentLinks: true,
      },
      0
    );

    expect(normalized.usable).toBe(false);
    expect(normalized.eventUrl).toBeUndefined();
    expect(normalized.summary).toBeUndefined();
    expect(isAmbiguousDocumentLink(normalized)).toBe(true);
    expect(normalized.issues).toEqual([
      {
        code: 'ambiguous_document_link',
        severity: 'error',
        message: 'Feed entry declares multiple distinct OpenAjang document links.',
      },
    ]);
  });

  it('leaves already-normalized ParsedAtomEntry objects intact', () => {
    const entry = {
      index: 4,
      id: 'urn:uuid:33333333-3333-4333-8333-333333333333',
      idStatus: 'origin-matched' as const,
      title: 'Already Normalized',
      updated: '2026-10-30T09:00:00Z',
      eventUrl: 'https://davaojs.org/events/ok/',
      documentUrl: 'https://davaojs.org/events/ok/event.openajang.json',
      categories: ['meetup'],
      links: [
        {
          rel: 'alternate',
          href: 'https://davaojs.org/events/ok/event.openajang.json',
          type: 'application/vnd.openajang+json',
        },
      ],
      issues: [],
      usable: true,
    };

    expect(normalizeFeedEntry(entry, 0)).toBe(entry);
  });

  it('normalizes legacy feed entries during TapokBackupV1 import', async () => {
    const engine = createReaderEngine({
      retrieval: createFakeRetrievalAdapter(),
      storage: createMemoryStorageAdapter(),
    });
    await engine.init();

    const legacyBackup = {
      format: 'tapok-backup',
      version: 1,
      exportedAt: '2026-10-30T09:00:00Z',
      events: [],
      feeds: [
        {
          feedId: 'https://davaojs.org/events.atom',
          feedUrl: 'https://davaojs.org/events.atom',
          title: 'DavaoJS',
          authorName: 'DavaoJS',
          htmlUrl: 'https://davaojs.org/',
          selfUrl: 'https://davaojs.org/events.atom',
          sourceHost: 'davaojs.org',
          role: 'publisher',
          feedUpdated: '2026-10-30T09:00:00Z',
          subscribedAt: '2026-10-30T09:00:00Z',
          lastCheckedAt: '2026-10-30T09:00:00Z',
          lastAttemptAt: '2026-10-30T09:00:00Z',
          lastError: null,
          validators: {},
          entries: [
            {
              entry: {
                id: 'urn:uuid:44444444-4444-4444-8444-444444444444',
                title: 'Legacy Entry',
                summary: null,
                updated: '2026-10-30T09:00:00Z',
                published: null,
                htmlUrl: 'https://davaojs.org/events/legacy/',
                documentUrl: 'https://davaojs.org/events/legacy/event.openajang.json',
                ambiguousDocumentLinks: false,
              },
              resolvedEvent: null,
              resolvedProvenance: null,
              relationshipWarnings: [],
              validationWarnings: [],
              resolveError: null,
              idMismatchError: null,
              lastResolvedAt: null,
            },
          ],
        },
      ],
      settings: { proxyBaseUrl: null, staleThresholdMinutes: 15 },
    };

    const result = await engine.importBackup(JSON.stringify(legacyBackup));
    expect(result).toEqual({ importedEvents: 0, importedFeeds: 1 });

    const importedEntry = engine.getSnapshot().feeds[0]?.entries[0]?.entry;
    expect(importedEntry?.eventUrl).toBe('https://davaojs.org/events/legacy/');
    expect(importedEntry?.idStatus).toBe('unverified');
    expect(importedEntry?.usable).toBe(true);
    expect(importedEntry?.issues).toEqual([]);
    expect(importedEntry?.links).toEqual([]);

    const normalizedFeed = normalizeSubscribedFeed(
      legacyBackup.feeds[0] as unknown as SubscribedFeedRecord
    );
    expect(normalizedFeed.entries[0]?.entry.eventUrl).toBe(
      'https://davaojs.org/events/legacy/'
    );
  });
});
