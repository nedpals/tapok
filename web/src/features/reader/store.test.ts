import { describe, expect, it } from 'vitest';
import type { OpenAjangEvent } from '@openajang/core';
import type { RetrievalProvenance } from '@openajang/resolver';
import type { ParsedAtomFeed, ResolvedEventPayload } from '@shared/contracts';
import { createFakeRetrievalAdapter } from './adapters/fakeRetrieval';
import { createMemoryStorageAdapter } from './adapters/memoryStorage';
import {
  buildEventDisplayModel,
  formatDateRange,
  formatLocation,
  groupAndSortEvents,
  splitPlainTextParagraphs
} from '@/features/events/display';
import { classifyFeedEntryState } from '@/features/feeds/entryState';
import {
  fetchCommunityDirectory,
  getBuiltInDirectoryManifest,
  parseDirectoryManifest
} from '@/lib/suggestedFeeds';
import { createReaderEngine } from './store';

const NOW_ISO = '2026-10-30T10:00:00+08:00';

function makeClock(initialIso = NOW_ISO) {
  let current = new Date(initialIso);
  return {
    now: () => new Date(current.getTime()),
    advanceMinutes(minutes: number) {
      current = new Date(current.getTime() + minutes * 60_000);
    },
    set(iso: string) {
      current = new Date(iso);
    }
  };
}

function makeEvent(overrides: Partial<OpenAjangEvent> = {}): OpenAjangEvent {
  return {
    openajang: '0.1',
    type: 'event',
    id: 'urn:uuid:11111111-1111-4111-8111-111111111111',
    url: 'https://davaojs.org/events/nov-meetup/',
    title: 'DavaoJS November Meetup',
    summary: 'Monthly JavaScript gathering in Davao City.',
    description: 'First paragraph.\n\nBring a laptop. <b>Doors at 6</b>',
    status: 'scheduled',
    starts_at: '2026-11-14T18:00:00+08:00',
    ends_at: '2026-11-14T21:00:00+08:00',
    time_zone: 'Asia/Manila',
    updated_at: '2026-10-29T08:00:00+08:00',
    organizer: {
      name: 'DavaoJS',
      url: 'https://davaojs.org/'
    },
    location: {
      type: 'physical',
      physical: {
        status: 'confirmed',
        name: 'Coffee Spot',
        address: {
          street: '123 Roxas Ave',
          locality: 'Davao City',
          country: 'PH'
        }
      }
    },
    registration: {
      required: true,
      status: 'open',
      url: 'https://davaojs.org/events/nov-meetup/register'
    },
    ...overrides
  };
}

function makeProvenance(
  overrides: Partial<RetrievalProvenance> = {}
): RetrievalProvenance {
  return {
    suppliedUrl: 'https://davaojs.org/events/nov-meetup/',
    finalFetchedUrl: 'https://davaojs.org/events/nov-meetup/event.openajang.json',
    documentUrl: 'https://davaojs.org/events/nov-meetup/event.openajang.json',
    declaredEventUrl: 'https://davaojs.org/events/nov-meetup/',
    retrievedAt: NOW_ISO,
    sourceHost: 'davaojs.org',
    redirectHistory: [],
    viaDiscovery: true,
    contentType: 'application/vnd.openajang+json',
    validators: {
      etag: '"v1"',
      lastModified: 'Thu, 29 Oct 2026 00:00:00 GMT'
    },
    ...overrides
  };
}

function makeResolved(
  event: OpenAjangEvent = makeEvent(),
  provenance: RetrievalProvenance = makeProvenance(),
  relationshipWarnings: string[] = []
): ResolvedEventPayload {
  return {
    event,
    provenance,
    relationshipWarnings,
    validationWarnings: []
  };
}

function setupEngine(initialIso = NOW_ISO) {
  const clock = makeClock(initialIso);
  const retrieval = createFakeRetrievalAdapter();
  const storage = createMemoryStorageAdapter();
  const engine = createReaderEngine({
    retrieval,
    storage,
    now: clock.now
  });
  return { clock, retrieval, storage, engine };
}

describe('ReaderEngine', () => {
  it('saves an event as source_linked and handles 304 Not Modified without adding revisions', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const saved = await engine.saveEvent(makeResolved());
    expect(saved.status).toBe('saved');
    expect(saved.record.sourceBinding.trustLabel).toBe('source_linked');
    expect(saved.record.sourceBinding.htmlEventUrl).toBe(
      'https://davaojs.org/events/nov-meetup/'
    );
    expect(saved.record.refreshState.freshness).toBe('fresh');

    clock.advanceMinutes(30);
    retrieval.setRefresh(saved.record.sourceBinding.documentUrl, {
      outcome: 'unchanged',
      status: 304,
      provenance: {
        suppliedUrl: saved.record.sourceBinding.documentUrl,
        finalFetchedUrl: saved.record.sourceBinding.documentUrl,
        documentUrl: saved.record.sourceBinding.documentUrl,
        retrievedAt: clock.now().toISOString(),
        sourceHost: 'davaojs.org',
        redirectHistory: [],
        httpStatus: 304,
        contentType: null,
        validators: { etag: '"v1"' },
        conditionalRequestSent: true
      }
    });

    const refreshed = await engine.refreshEvent(saved.record.id);
    expect(refreshed?.refreshState.lastOutcome).toBe('unchanged');
    expect(refreshed?.refreshState.lastHttpStatus).toBe(304);
    expect(refreshed?.refreshState.freshness).toBe('fresh');
    expect(refreshed?.revisions).toHaveLength(0);
    expect(retrieval.calls.refresh[0]?.validators).toEqual({
      etag: '"v1"',
      lastModified: 'Thu, 29 Oct 2026 00:00:00 GMT'
    });
    expect(refreshed?.sourceBinding.validators).toEqual({
      etag: '"v1"',
      lastModified: 'Thu, 29 Oct 2026 00:00:00 GMT'
    });
  });

  it('records a high-impact unread revision on venue change and clears it on acknowledgeChanges', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    const moved = makeEvent({
      updated_at: '2026-10-30T11:00:00+08:00',
      location: {
        type: 'physical',
        physical: {
          status: 'confirmed',
          name: 'Co-working Space',
          address: { locality: 'Davao City', country: 'PH' }
        }
      }
    });

    clock.advanceMinutes(60);
    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'updated',
      status: 200,
      event: moved,
      provenance: makeProvenance({ validators: { etag: '"v2"' } }),
      relationshipWarnings: [],
      validationWarnings: []
    });

    const refreshed = await engine.refreshEvent(record.id);
    expect(refreshed?.revisions).toHaveLength(1);
    expect(refreshed?.revisions[0]?.impact).toBe('high-impact');
    expect(refreshed?.revisions[0]?.acknowledged).toBe(false);
    expect(refreshed?.revisions[0]?.changeHighlights[0]).toContain('Venue changed:');
    expect(refreshed?.revisions[0]?.changeHighlights[0]).toContain('Coffee Spot');
    expect(refreshed?.revisions[0]?.changeHighlights[0]).toContain('Co-working Space');

    const modelBeforeAck = buildEventDisplayModel(refreshed!, clock.now());
    expect(modelBeforeAck.hasUnreadUpdates).toBe(true);

    await engine.acknowledgeChanges(record.id);
    const afterAck = engine.getSnapshot().events[0];
    expect(afterAck.revisions[0]?.acknowledged).toBe(true);
    expect(buildEventDisplayModel(afterAck, clock.now()).hasUnreadUpdates).toBe(false);
  });

  it('suppresses registration actions on cancellation even when old open URL remains', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    const cancelled = makeEvent({
      status: 'cancelled',
      status_note: 'Typhoon warning in Davao City.',
      updated_at: '2026-10-30T12:00:00+08:00'
    });

    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'updated',
      status: 200,
      event: cancelled,
      provenance: makeProvenance({ validators: { etag: '"v2"' } }),
      relationshipWarnings: [],
      validationWarnings: []
    });

    const refreshed = await engine.refreshEvent(record.id);
    const model = buildEventDisplayModel(refreshed!, clock.now());
    expect(model.isCancelled).toBe(true);
    expect(model.bucket).toBe('past_cancelled');
    expect(model.actionPolicy.displayState).toBe('suppressed');
    expect(model.actionPolicy.action).toBeNull();
    expect(refreshed?.revisions[0]?.changeHighlights).toContain('Status changed to Cancelled');
  });

  it('places postponed events in postponed bucket, suppresses actions, and declines ICS export', async () => {
    const { engine, clock } = setupEngine();
    await engine.init();

    const postponed = makeEvent({
      status: 'postponed',
      status_note: 'New date to be announced next week.'
    });
    const { record } = await engine.saveEvent(makeResolved(postponed));
    const model = buildEventDisplayModel(record, clock.now());

    expect(model.isPostponed).toBe(true);
    expect(model.bucket).toBe('postponed');
    expect(model.actionPolicy.displayState).toBe('suppressed');
    expect(model.actionPolicy.action).toBeNull();
    expect(model.dateDisplay.primary).toMatch(/^Was planned for /);
    expect(model.dateDisplay.dateStub.muted).toBe(true);
    expect(model.icsExport).toBeNull();
  });

  it('classifies date-only to same-date timed update as precision refinement, not reschedule', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const dateOnly = makeEvent({
      starts_at: '2026-11-14',
      ends_at: undefined,
      updated_at: '2026-10-29T08:00:00+08:00'
    });
    const { record } = await engine.saveEvent(makeResolved(dateOnly));

    const dateOnlyModel = buildEventDisplayModel(record, clock.now());
    expect(dateOnlyModel.dateDisplay.isDateOnly).toBe(true);
    expect(dateOnlyModel.dateDisplay.primary).not.toContain('00:00');
    expect(dateOnlyModel.icsExport).toBeNull();

    const timed = makeEvent({
      starts_at: '2026-11-14T18:00:00+08:00',
      ends_at: '2026-11-14T21:00:00+08:00',
      updated_at: '2026-10-30T09:00:00+08:00'
    });
    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'updated',
      status: 200,
      event: timed,
      provenance: makeProvenance({ validators: { etag: '"v2"' } }),
      relationshipWarnings: [],
      validationWarnings: []
    });

    const refreshed = await engine.refreshEvent(record.id);
    expect(refreshed?.revisions).toHaveLength(1);
    expect(refreshed?.revisions[0]?.precisionRefinementOnly).toBe(true);
    expect(refreshed?.revisions[0]?.impact).toBe('important');
    expect(refreshed?.revisions[0]?.changeHighlights).toEqual([
      'Exact start time published'
    ]);

    const timedModel = buildEventDisplayModel(refreshed!, clock.now());
    expect(timedModel.isRescheduled).toBe(false);
    expect(timedModel.icsExport).not.toBeNull();
    expect(timedModel.icsExport?.ics).toContain('BEGIN:VCALENDAR');
  });

  it('switches documentUrl and records sourceHistory when 404 triggers successful same-origin HTML rediscovery', async () => {
    const { engine, retrieval } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    const newDocUrl = 'https://davaojs.org/events/2026/nov-meetup.openajang.json';

    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'not_found',
      status: 404,
      provenance: {
        suppliedUrl: record.sourceBinding.documentUrl,
        finalFetchedUrl: record.sourceBinding.documentUrl,
        documentUrl: null,
        retrievedAt: NOW_ISO,
        sourceHost: 'davaojs.org',
        redirectHistory: [],
        httpStatus: 404,
        contentType: null,
        validators: {},
        conditionalRequestSent: true
      }
    });

    retrieval.setInspect(record.sourceBinding.htmlEventUrl!, {
      kind: 'event',
      suppliedUrl: record.sourceBinding.htmlEventUrl!,
      resolved: makeResolved(
        makeEvent({ updated_at: '2026-10-30T10:30:00+08:00' }),
        makeProvenance({
          documentUrl: newDocUrl,
          finalFetchedUrl: newDocUrl,
          validators: { etag: '"v2"' }
        })
      ),
      discoveredFeeds: []
    });

    const refreshed = await engine.refreshEvent(record.id);
    expect(refreshed?.sourceBinding.documentUrl).toBe(newDocUrl);
    expect(refreshed?.sourceHistory).toHaveLength(1);
    expect(refreshed?.sourceHistory[0]?.fromDocumentUrl).toBe(
      record.sourceBinding.documentUrl
    );
    expect(refreshed?.sourceHistory[0]?.toDocumentUrl).toBe(newDocUrl);
    expect(refreshed?.refreshState.availability).toBe('active');
    expect(refreshed?.refreshState.freshness).toBe('fresh');
  });

  it('marks unavailable_404 without cancelling when 404 rediscovery fails', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'not_found',
      status: 404,
      provenance: {
        suppliedUrl: record.sourceBinding.documentUrl,
        finalFetchedUrl: record.sourceBinding.documentUrl,
        documentUrl: null,
        retrievedAt: NOW_ISO,
        sourceHost: 'davaojs.org',
        redirectHistory: [],
        httpStatus: 404,
        contentType: null,
        validators: {},
        conditionalRequestSent: true
      }
    });

    const refreshed = await engine.refreshEvent(record.id);
    expect(refreshed?.refreshState.availability).toBe('unavailable_404');
    expect(refreshed?.refreshState.freshness).toBe('stale');
    expect(refreshed?.event.status).toBe('scheduled');
    expect(buildEventDisplayModel(refreshed!, clock.now()).isCancelled).toBe(false);
    expect(buildEventDisplayModel(refreshed!, clock.now()).isUnavailable).toBe(true);
  });

  it('marks removed_410 without cancelling and retains last valid copy', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'gone',
      status: 410,
      provenance: {
        suppliedUrl: record.sourceBinding.documentUrl,
        finalFetchedUrl: record.sourceBinding.documentUrl,
        documentUrl: null,
        retrievedAt: NOW_ISO,
        sourceHost: 'davaojs.org',
        redirectHistory: [],
        httpStatus: 410,
        contentType: null,
        validators: {},
        conditionalRequestSent: true
      }
    });

    const refreshed = await engine.refreshEvent(record.id);
    expect(refreshed?.refreshState.availability).toBe('removed_410');
    expect(refreshed?.refreshState.lastHttpStatus).toBe(410);
    expect(refreshed?.event.status).toBe('scheduled');
    expect(refreshed?.event.title).toBe('DavaoJS November Meetup');

    const model = buildEventDisplayModel(refreshed!, clock.now());
    expect(model.isRemoved).toBe(true);
    expect(model.isCancelled).toBe(false);
    expect(model.actionPolicy.cautious).toBe(true);
  });

  it('retains last valid copy, downgrades registration CTA to cautious, and applies exponential backoff on failure', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'failed',
      status: 503,
      reason: 'http-status',
      message: 'Service Unavailable',
      provenance: {
        suppliedUrl: record.sourceBinding.documentUrl,
        finalFetchedUrl: record.sourceBinding.documentUrl,
        documentUrl: null,
        retrievedAt: NOW_ISO,
        sourceHost: 'davaojs.org',
        redirectHistory: [],
        httpStatus: 503,
        contentType: null,
        validators: { etag: '"v1"' },
        conditionalRequestSent: true
      }
    });

    const firstFail = await engine.refreshEvent(record.id);
    expect(firstFail?.refreshState.freshness).toBe('stale');
    expect(firstFail?.refreshState.consecutiveFailures).toBe(1);
    expect(firstFail?.event.title).toBe('DavaoJS November Meetup');
    expect(firstFail?.sourceBinding.validators.etag).toBe('"v1"');

    const model = buildEventDisplayModel(firstFail!, clock.now());
    expect(model.actionPolicy.cautious).toBe(true);
    expect(model.actionPolicy.action?.label).toBe('View registration');
    expect(model.actionPolicy.allowActivePrompts).toBe(false);

    // Non-forced refresh before retry window skips network call.
    await engine.refreshEvent(record.id);
    expect(retrieval.calls.refresh).toHaveLength(1);

    // Forced manual refresh bypasses backoff and increases failure count.
    const secondFail = await engine.refreshEvent(record.id, { force: true });
    expect(retrieval.calls.refresh).toHaveLength(2);
    expect(secondFail?.refreshState.consecutiveFailures).toBe(2);
    const firstRetryMs = Date.parse(firstFail!.refreshState.nextRetryAfter!) - clock.now().getTime();
    const secondRetryMs = Date.parse(secondFail!.refreshState.nextRetryAfter!) - clock.now().getTime();
    expect(secondRetryMs).toBeGreaterThan(firstRetryMs);
  });

  it('quarantines same-ID conflict from another origin and supports keep_current and switch_source', async () => {
    const { engine, retrieval } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    const hijackedEvent = makeEvent({
      updated_at: '2026-10-30T12:00:00+08:00',
      registration: {
        required: true,
        status: 'open',
        url: 'https://evil.example/fake-register'
      }
    });

    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'updated',
      status: 200,
      event: hijackedEvent,
      provenance: makeProvenance({
        documentUrl: 'https://other.example/event.openajang.json',
        finalFetchedUrl: 'https://other.example/event.openajang.json',
        sourceHost: 'other.example',
        viaDiscovery: false
      }),
      relationshipWarnings: ['Document origin differs from declared Event URL'],
      validationWarnings: []
    });

    const quarantined = await engine.refreshEvent(record.id);
    expect(quarantined?.conflict?.reason).toBe('different_origin');
    expect(quarantined?.conflict?.registrationUrlChanged).toBe(true);
    expect(quarantined?.event.registration?.url).toBe(
      'https://davaojs.org/events/nov-meetup/register'
    );

    const kept = await engine.resolveConflict(record.id, 'keep_current');
    expect(kept?.conflict).toBeNull();
    expect(kept?.sourceBinding.documentOrigin).toBe('https://davaojs.org');

    // Now test switch_source via manual save from competing origin.
    const conflictSave = await engine.saveEvent(
      makeResolved(
        hijackedEvent,
        makeProvenance({
          documentUrl: 'https://mirror.example/event.openajang.json',
          finalFetchedUrl: 'https://mirror.example/event.openajang.json',
          sourceHost: 'mirror.example',
          viaDiscovery: false
        })
      )
    );
    expect(conflictSave.status).toBe('conflict');

    const switched = await engine.resolveConflict(record.id, 'switch_source');
    expect(switched?.conflict).toBeNull();
    expect(switched?.sourceBinding.documentUrl).toBe(
      'https://mirror.example/event.openajang.json'
    );
    expect(switched?.sourceBinding.trustLabel).toBe('unverified_source');
    expect(switched?.sourceHistory).toHaveLength(1);
  });

  it('quarantines a 200 response with a different effective Event ID', async () => {
    const { engine, retrieval } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    const otherIdEvent = makeEvent({
      id: 'urn:uuid:22222222-2222-4222-8222-222222222222',
      title: 'Different Event'
    });

    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'updated',
      status: 200,
      event: otherIdEvent,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: []
    });

    const refreshed = await engine.refreshEvent(record.id);
    expect(refreshed?.conflict?.reason).toBe('different_event_id');
    expect(refreshed?.event.title).toBe('DavaoJS November Meetup');
  });

  it('flags staleUpdatedAt when meaningful content changes without advancing updated_at', async () => {
    const { engine, retrieval } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    const changedWithoutTimestamp = makeEvent({
      title: 'DavaoJS November Meetup (Updated Room)',
      updated_at: '2026-10-29T08:00:00+08:00'
    });

    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'updated',
      status: 200,
      event: changedWithoutTimestamp,
      provenance: makeProvenance({ validators: { etag: '"v2"' } }),
      relationshipWarnings: [],
      validationWarnings: []
    });

    const refreshed = await engine.refreshEvent(record.id);
    expect(refreshed?.revisions).toHaveLength(1);
    expect(refreshed?.revisions[0]?.staleUpdatedAt).toBe(true);
  });

  it('rejects feed entry ID mismatch per FEEDS.md §2 and keeps saved events refreshing after leaving a feed', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const goodEvent = makeEvent();
    const goodDocUrl = 'https://davaojs.org/events/nov-meetup/event.openajang.json';
    const mismatchDocUrl = 'https://davaojs.org/events/wrong/event.openajang.json';

    retrieval.setInspect(goodDocUrl, {
      kind: 'event',
      suppliedUrl: goodDocUrl,
      resolved: makeResolved(goodEvent, makeProvenance({ documentUrl: goodDocUrl })),
      discoveredFeeds: []
    });

    retrieval.setInspect(mismatchDocUrl, {
      kind: 'event',
      suppliedUrl: mismatchDocUrl,
      resolved: makeResolved(
        makeEvent({ id: 'urn:uuid:99999999-9999-4999-8999-999999999999' }),
        makeProvenance({ documentUrl: mismatchDocUrl })
      ),
      discoveredFeeds: []
    });

    const feed: ParsedAtomFeed = {
      kind: 'atom',
      id: 'urn:uuid:feed-0001',
      title: 'Davao Events',
      updated: '2026-10-30T09:00:00+08:00',
      author: { name: 'Davao Events Directory' },
      selfUrl: 'https://davaojs.org/events.atom',
      alternateUrl: 'https://davaojs.org/',
      feedUrl: 'https://davaojs.org/events.atom',
      finalUrl: 'https://davaojs.org/events.atom',
      inferredRole: 'publisher',
      totalEntries: 2,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: goodEvent.id!,
          idStatus: 'origin-matched',
          title: goodEvent.title,
          summary: goodEvent.summary,
          updated: '2026-10-30T09:00:00+08:00',
          eventUrl: goodEvent.url,
          documentUrl: goodDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true
        },
        {
          index: 1,
          id: 'urn:uuid:expected-id-1234',
          idStatus: 'unverified',
          title: 'Mismatched Entry',
          updated: '2026-10-30T09:00:00+08:00',
          documentUrl: mismatchDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true
        }
      ]
    };

    const subscribed = await engine.subscribeFeed(feed);
    expect(subscribed.entries[0]?.resolvedEvent?.id).toBe(goodEvent.id);
    expect(subscribed.entries[1]?.resolvedEvent).toBeNull();
    expect(subscribed.entries[1]?.idMismatchError).toContain('Event ID mismatch');

    // Save the valid event from the feed.
    await engine.saveEvent(
      makeResolved(
        subscribed.entries[0]!.resolvedEvent!,
        subscribed.entries[0]!.resolvedProvenance!
      ),
      {
        feedProvenance: {
          feedId: subscribed.feedId,
          feedUrl: subscribed.feedUrl,
          feedTitle: subscribed.title,
          feedRole: subscribed.role,
          entryId: subscribed.entries[0]!.entry.id ?? '',
          entryUpdated: subscribed.entries[0]!.entry.updated ?? NOW_ISO,
          discoveredAt: NOW_ISO
        }
      }
    );

    // Feed refreshes without the entry (dropped from feed window).
    clock.advanceMinutes(30);
    retrieval.setFeed(feed.feedUrl, {
      outcome: 'updated',
      status: 200,
      fetchedAt: clock.now().toISOString(),
      validators: { etag: '"feed-v2"' },
      feed: {
        ...feed,
        updated: '2026-10-30T10:30:00+08:00',
        entries: [],
        totalEntries: 0
      }
    });

    const refreshedFeed = await engine.refreshFeed(feed.id!);
    expect(refreshedFeed?.entries).toHaveLength(0);

    // Saved event remains intact and continues refreshing directly.
    const savedEvents = engine.getSnapshot().events;
    expect(savedEvents).toHaveLength(1);
    retrieval.setRefresh(goodDocUrl, {
      outcome: 'updated',
      status: 200,
      event: makeEvent({ status: 'cancelled', updated_at: '2026-10-30T10:35:00+08:00' }),
      provenance: makeProvenance({ documentUrl: goodDocUrl, validators: { etag: '"v3"' } }),
      relationshipWarnings: [],
      validationWarnings: []
    });

    const directRefresh = await engine.refreshEvent(goodEvent.id!);
    expect(directRefresh?.event.status).toBe('cancelled');
  });

  it('round-trips backup export/import and rejects malformed backups', async () => {
    const { engine } = setupEngine();
    await engine.init();
    await engine.saveEvent(makeResolved());
    await engine.updateSettings({ staleThresholdMinutes: 30 });

    const backup = engine.exportBackup();
    expect(backup.format).toBe('tapok-backup');
    expect(backup.version).toBe(1);

    const target = setupEngine();
    await target.engine.init();
    const imported = await target.engine.importBackup(JSON.stringify(backup));
    expect(imported.importedEvents).toBe(1);
    expect(target.engine.getSnapshot().events).toHaveLength(1);
    expect(target.engine.getSnapshot().settings.staleThresholdMinutes).toBe(30);

    await expect(target.engine.importBackup('not json')).rejects.toThrow(/valid JSON/);
    await expect(
      target.engine.importBackup(
        JSON.stringify({ format: 'wrong', version: 1, events: [], feeds: [] })
      )
    ).rejects.toThrow(/Unsupported backup/);

    const corruptBackup = {
      ...backup,
      events: [
        {
          ...backup.events[0],
          event: { ...backup.events[0].event, title: '' }
        }
      ]
    };
    await expect(
      target.engine.importBackup(JSON.stringify(corruptBackup))
    ).rejects.toThrow(/failed validation/);
  });

  it('deduplicates concurrent in-flight refreshEvent calls', async () => {
    const { storage, clock } = setupEngine();
    let releaseRefresh: () => void = () => {};
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    let refreshCallCount = 0;

    const baseRetrieval = createFakeRetrievalAdapter();
    const slowRetrieval = {
      ...baseRetrieval,
      async refresh(documentUrl: string, validators?: { etag?: string; lastModified?: string }) {
        refreshCallCount += 1;
        await refreshGate;
        return {
          outcome: 'updated' as const,
          status: 200 as const,
          event: makeEvent({
            title: 'DavaoJS Refreshed',
            updated_at: '2026-10-30T12:00:00+08:00'
          }),
          provenance: makeProvenance({ documentUrl, validators }),
          relationshipWarnings: [],
          validationWarnings: []
        };
      }
    };

    const engine = createReaderEngine({
      retrieval: slowRetrieval,
      storage,
      now: clock.now
    });
    await engine.init();
    const { record } = await engine.saveEvent(makeResolved());

    const p1 = engine.refreshEvent(record.id, { force: true });
    const p2 = engine.refreshEvent(record.id, { force: true });
    expect(refreshCallCount).toBe(1);

    releaseRefresh();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual(r2);
    expect(r1?.event.title).toBe('DavaoJS Refreshed');
    expect(r1?.revisions).toHaveLength(1);
  });

  it('preserves source_linked trust label on direct 200 refresh and quarantines unverified rediscovery', async () => {
    const { engine, retrieval } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    expect(record.sourceBinding.trustLabel).toBe('source_linked');

    // Direct 200 OK refresh reports viaDiscovery: false; trust label must stay source_linked.
    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'updated',
      status: 200,
      event: makeEvent({ updated_at: '2026-10-30T11:00:00+08:00' }),
      provenance: makeProvenance({ viaDiscovery: false, validators: { etag: '"v2"' } }),
      relationshipWarnings: [],
      validationWarnings: []
    });

    const directRefreshed = await engine.refreshEvent(record.id);
    expect(directRefreshed?.sourceBinding.trustLabel).toBe('source_linked');

    // 404 rediscovery with relationship warning must not silently demote source_linked.
    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'not_found',
      status: 404,
      provenance: {
        suppliedUrl: record.sourceBinding.documentUrl,
        finalFetchedUrl: record.sourceBinding.documentUrl,
        documentUrl: null,
        retrievedAt: NOW_ISO,
        sourceHost: 'davaojs.org',
        redirectHistory: [],
        httpStatus: 404,
        contentType: null,
        validators: {},
        conditionalRequestSent: true
      }
    });
    retrieval.setInspect(record.sourceBinding.htmlEventUrl!, {
      kind: 'event',
      suppliedUrl: record.sourceBinding.htmlEventUrl!,
      resolved: makeResolved(
        makeEvent({ updated_at: '2026-10-30T12:00:00+08:00' }),
        makeProvenance({ viaDiscovery: true }),
        ['Document origin matches but declared URL differs']
      ),
      discoveredFeeds: []
    });

    const rediscovered = await engine.refreshEvent(record.id, { force: true });
    expect(rediscovered?.sourceBinding.trustLabel).toBe('source_linked');
    expect(rediscovered?.conflict).not.toBeNull();
    expect(rediscovered?.conflict?.reason).toBe('rediscovery_origin_change');
  });

  it('clears stale conflict when the bound document returns 410 Gone', async () => {
    const { engine, retrieval } = setupEngine();
    await engine.init();

    const { record } = await engine.saveEvent(makeResolved());
    const conflictSave = await engine.saveEvent(
      makeResolved(
        makeEvent({ updated_at: '2026-10-30T12:00:00+08:00' }),
        makeProvenance({
          documentUrl: 'https://mirror.example/event.openajang.json',
          finalFetchedUrl: 'https://mirror.example/event.openajang.json',
          sourceHost: 'mirror.example',
          viaDiscovery: false
        })
      )
    );
    expect(conflictSave.record.conflict).not.toBeNull();

    retrieval.setRefresh(record.sourceBinding.documentUrl, {
      outcome: 'gone',
      status: 410,
      provenance: {
        suppliedUrl: record.sourceBinding.documentUrl,
        finalFetchedUrl: record.sourceBinding.documentUrl,
        documentUrl: null,
        retrievedAt: NOW_ISO,
        sourceHost: 'davaojs.org',
        redirectHistory: [],
        httpStatus: 410,
        contentType: null,
        validators: {},
        conditionalRequestSent: true
      }
    });

    const gone = await engine.refreshEvent(record.id, { force: true });
    expect(gone?.refreshState.availability).toBe('removed_410');
    expect(gone?.conflict).toBeNull();
  });

  it('re-keys on different_event_id switch_source, passes backup round-trip, and stops conflict loop', async () => {
    const { engine, retrieval, storage, clock } = setupEngine();
    await engine.init();

    const oldId = 'urn:lintas:luma:old-1';
    const newId = 'urn:uuid:33333333-3333-4333-8333-333333333333';
    const bridgeDocUrl = 'https://bridge.example/events/luma/old-1.json';
    const nativeDocUrl = 'https://davaojs.org/events/nov-meetup/event.openajang.json';
    const pageUrl = 'https://davaojs.org/events/nov-meetup/';

    const bridgedEvent = makeEvent({
      id: oldId,
      url: pageUrl,
      publisher: { name: 'lintas' }
    });
    const nativeEvent = makeEvent({
      id: newId,
      url: pageUrl,
      updated_at: '2026-10-30T12:00:00+08:00',
      publisher: { name: 'DavaoJS' }
    });

    const { record } = await engine.saveEvent({
      ...makeResolved(
        bridgedEvent,
        makeProvenance({
          suppliedUrl: bridgeDocUrl,
          finalFetchedUrl: bridgeDocUrl,
          documentUrl: bridgeDocUrl,
          declaredEventUrl: pageUrl,
          sourceHost: 'bridge.example',
          viaDiscovery: false
        })
      ),
      sourceRelationship: 'unverified'
    });
    expect(record.id).toBe(oldId);

    // Refresh returns a different_event_id candidate.
    retrieval.setRefresh(bridgeDocUrl, {
      outcome: 'updated',
      status: 200,
      event: nativeEvent,
      provenance: makeProvenance({
        suppliedUrl: pageUrl,
        finalFetchedUrl: nativeDocUrl,
        documentUrl: nativeDocUrl,
        declaredEventUrl: pageUrl,
        sourceHost: 'davaojs.org',
        viaDiscovery: true,
        validators: { etag: '"native-v1"' }
      }),
      sourceRelationship: 'source-linked',
      relationshipWarnings: [],
      validationWarnings: []
    });

    const quarantined = await engine.refreshEvent(oldId);
    expect(quarantined?.conflict?.reason).toBe('different_event_id');

    const switched = await engine.resolveConflict(oldId, 'switch_source');
    expect(switched?.id).toBe(newId);
    expect(switched?.event.id).toBe(newId);
    expect(switched?.sourceBinding.trustLabel).toBe('source_linked');
    expect(switched?.conflict).toBeNull();
    expect(switched?.revisions).toEqual([]);
    expect(switched?.sourceHistory).toHaveLength(1);
    expect(switched?.sourceHistory[0]?.fromDocumentUrl).toBe(bridgeDocUrl);
    expect(switched?.sourceHistory[0]?.toDocumentUrl).toBe(nativeDocUrl);
    expect(switched?.sourceHistory[0]?.reason).toContain(oldId);

    // Old ID slot is removed in both memory and storage.
    const stored = await storage.loadAll();
    expect(stored.events.map((e) => e.id)).toEqual([newId]);
    expect(engine.getSnapshot().events.map((e) => e.id)).toEqual([newId]);

    // Backup round-trip passes ID invariant validation.
    const backup = engine.exportBackup();
    const target = setupEngine();
    await target.engine.init();
    const imported = await target.engine.importBackup(JSON.stringify(backup));
    expect(imported.importedEvents).toBe(1);

    // Subsequent refresh succeeds with no conflict loop.
    clock.advanceMinutes(30);
    retrieval.setRefresh(nativeDocUrl, {
      outcome: 'updated',
      status: 200,
      event: makeEvent({
        id: newId,
        url: pageUrl,
        title: 'DavaoJS November Meetup Updated',
        updated_at: '2026-10-30T13:00:00+08:00'
      }),
      provenance: makeProvenance({
        suppliedUrl: nativeDocUrl,
        finalFetchedUrl: nativeDocUrl,
        documentUrl: nativeDocUrl,
        declaredEventUrl: pageUrl,
        sourceHost: 'davaojs.org',
        viaDiscovery: false,
        validators: { etag: '"native-v2"' }
      }),
      relationshipWarnings: [],
      validationWarnings: []
    });

    const refreshed = await engine.refreshEvent(switched!.id);
    expect(refreshed?.id).toBe(newId);
    expect(refreshed?.conflict).toBeNull();
    expect(refreshed?.sourceBinding.trustLabel).toBe('source_linked');
    expect(refreshed?.event.title).toBe('DavaoJS November Meetup Updated');
  });

  it('merges into an existing target record on different_event_id switch_source and never demotes a source_linked target', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const oldId = 'urn:lintas:luma:merge-old';
    const targetId = 'urn:uuid:44444444-4444-4444-8444-444444444444';
    const bridgeDocUrl = 'https://bridge.example/events/luma/merge-old.json';
    const nativeDocUrl = 'https://davaojs.org/events/merge-target/event.openajang.json';
    const pageUrl = 'https://davaojs.org/events/merge-target/';

    // Save the native target first at t0.
    const savedTarget = await engine.saveEvent({
      ...makeResolved(
        makeEvent({ id: targetId, url: pageUrl, title: 'Native Target' }),
        makeProvenance({
          suppliedUrl: pageUrl,
          finalFetchedUrl: nativeDocUrl,
          documentUrl: nativeDocUrl,
          declaredEventUrl: pageUrl,
          sourceHost: 'davaojs.org',
          viaDiscovery: true
        })
      ),
      sourceRelationship: 'source-linked'
    });
    expect(savedTarget.record.sourceBinding.trustLabel).toBe('source_linked');

    // Save an unverified copy under oldId later at t0 + 10m.
    clock.advanceMinutes(10);
    await engine.saveEvent({
      ...makeResolved(
        makeEvent({ id: oldId, url: pageUrl, title: 'Bridged Copy' }),
        makeProvenance({
          suppliedUrl: bridgeDocUrl,
          finalFetchedUrl: bridgeDocUrl,
          documentUrl: bridgeDocUrl,
          declaredEventUrl: pageUrl,
          sourceHost: 'bridge.example',
          viaDiscovery: false
        })
      ),
      sourceRelationship: 'unverified'
    });

    // Unverified candidate pointing to targetId triggers different_event_id conflict.
    retrieval.setRefresh(bridgeDocUrl, {
      outcome: 'updated',
      status: 200,
      event: makeEvent({ id: targetId, url: pageUrl, title: 'Unverified Mirror' }),
      provenance: makeProvenance({
        suppliedUrl: 'https://mirror.example/event.json',
        finalFetchedUrl: 'https://mirror.example/event.json',
        documentUrl: 'https://mirror.example/event.json',
        declaredEventUrl: pageUrl,
        sourceHost: 'mirror.example',
        viaDiscovery: false
      }),
      sourceRelationship: 'unverified',
      relationshipWarnings: [],
      validationWarnings: []
    });

    await engine.refreshEvent(oldId);
    const merged = await engine.resolveConflict(oldId, 'switch_source');

    // Old ID deleted; existing source_linked target preserved without demotion.
    expect(merged?.id).toBe(targetId);
    expect(merged?.savedAt).toBe(savedTarget.record.savedAt);
    expect(merged?.event.title).toBe('Native Target');
    expect(merged?.sourceBinding.trustLabel).toBe('source_linked');
    expect(merged?.sourceHistory.length).toBeGreaterThanOrEqual(1);
    expect(engine.getSnapshot().events.map((e) => e.id)).toEqual([targetId]);
  });

  it('probes declaredEventUrl on 410 Gone for unverified records: promotes in-place, re-keys safely, quarantines risky changes, and falls back when unverified', async () => {
    const pageUrl = 'https://davaojs.org/events/pycon-davao/';
    const bridgeDocUrl = 'https://bridge.example/events/pycon.json';
    const nativeDocUrl = 'https://davaojs.org/events/pycon-davao/event.openajang.json';
    const sharedId = 'urn:lintas:luma:pycon';
    const nativeId = 'urn:uuid:55555555-5555-4555-8555-555555555555';

    const saveBridged = async (engine: ReturnType<typeof createReaderEngine>) => {
      await engine.init();
      const { record } = await engine.saveEvent({
        ...makeResolved(
          makeEvent({ id: sharedId, url: pageUrl, publisher: { name: 'lintas' } }),
          makeProvenance({
            suppliedUrl: bridgeDocUrl,
            finalFetchedUrl: bridgeDocUrl,
            documentUrl: bridgeDocUrl,
            declaredEventUrl: pageUrl,
            sourceHost: 'bridge.example',
            viaDiscovery: false
          })
        ),
        sourceRelationship: 'unverified'
      });
      return record;
    };

    const goneResponse = {
      outcome: 'gone' as const,
      status: 410 as const,
      provenance: {
        suppliedUrl: bridgeDocUrl,
        finalFetchedUrl: bridgeDocUrl,
        documentUrl: null,
        retrievedAt: NOW_ISO,
        sourceHost: 'bridge.example',
        redirectHistory: [],
        httpStatus: 410,
        contentType: null,
        validators: {},
        conditionalRequestSent: true
      }
    };

    // 1. Same ID + source_linked -> auto-promotes in place and clears 410.
    {
      const { engine, retrieval } = setupEngine();
      await saveBridged(engine);
      retrieval.setRefresh(bridgeDocUrl, goneResponse);
      retrieval.setInspect(pageUrl, {
        kind: 'event',
        suppliedUrl: pageUrl,
        resolved: {
          ...makeResolved(
            makeEvent({ id: sharedId, url: pageUrl, publisher: { name: 'DavaoJS' } }),
            makeProvenance({
              suppliedUrl: pageUrl,
              finalFetchedUrl: nativeDocUrl,
              documentUrl: nativeDocUrl,
              declaredEventUrl: pageUrl,
              sourceHost: 'davaojs.org',
              viaDiscovery: true,
              validators: { etag: '"native-v1"' }
            })
          ),
          sourceRelationship: 'source-linked'
        },
        discoveredFeeds: []
      });

      const refreshed = await engine.refreshEvent(sharedId);
      expect(refreshed?.id).toBe(sharedId);
      expect(refreshed?.sourceBinding.trustLabel).toBe('source_linked');
      expect(refreshed?.sourceBinding.documentUrl).toBe(nativeDocUrl);
      expect(refreshed?.refreshState.availability).toBe('active');
      expect(refreshed?.refreshState.lastHttpStatus).toBe(200);
      expect(refreshed?.sourceHistory).toHaveLength(1);
    }

    // 2. Different ID + unchanged registration/tickets/dates -> safely re-keys.
    {
      const { engine, retrieval, storage } = setupEngine();
      await saveBridged(engine);
      retrieval.setRefresh(bridgeDocUrl, goneResponse);
      retrieval.setInspect(pageUrl, {
        kind: 'event',
        suppliedUrl: pageUrl,
        resolved: {
          ...makeResolved(
            makeEvent({ id: nativeId, url: pageUrl, publisher: { name: 'DavaoJS' } }),
            makeProvenance({
              suppliedUrl: pageUrl,
              finalFetchedUrl: nativeDocUrl,
              documentUrl: nativeDocUrl,
              declaredEventUrl: pageUrl,
              sourceHost: 'davaojs.org',
              viaDiscovery: true
            })
          ),
          sourceRelationship: 'source-linked'
        },
        discoveredFeeds: []
      });

      const refreshed = await engine.refreshEvent(sharedId);
      expect(refreshed?.id).toBe(nativeId);
      expect(refreshed?.sourceBinding.trustLabel).toBe('source_linked');
      expect(refreshed?.refreshState.availability).toBe('active');
      expect(refreshed?.sourceHistory[0]?.reason).toContain('410 Gone');
      expect((await storage.loadAll()).events.map((e) => e.id)).toEqual([nativeId]);
    }

    // 3. Different ID + changed registration URL -> quarantines conflict alongside removed_410.
    {
      const { engine, retrieval } = setupEngine();
      await saveBridged(engine);
      retrieval.setRefresh(bridgeDocUrl, goneResponse);
      retrieval.setInspect(pageUrl, {
        kind: 'event',
        suppliedUrl: pageUrl,
        resolved: {
          ...makeResolved(
            makeEvent({
              id: nativeId,
              url: pageUrl,
              registration: {
                required: true,
                status: 'open',
                url: 'https://checkout.davaojs.org/new-link'
              }
            }),
            makeProvenance({
              suppliedUrl: pageUrl,
              finalFetchedUrl: nativeDocUrl,
              documentUrl: nativeDocUrl,
              declaredEventUrl: pageUrl,
              sourceHost: 'davaojs.org',
              viaDiscovery: true
            })
          ),
          sourceRelationship: 'source-linked'
        },
        discoveredFeeds: []
      });

      const refreshed = await engine.refreshEvent(sharedId);
      expect(refreshed?.id).toBe(sharedId);
      expect(refreshed?.refreshState.availability).toBe('removed_410');
      expect(refreshed?.conflict?.reason).toBe('different_event_id');
      expect(refreshed?.conflict?.registrationUrlChanged).toBe(true);
      expect(refreshed?.conflict?.candidateSourceRelationship).toBe('source-linked');

      const switched = await engine.resolveConflict(sharedId, 'switch_source');
      expect(switched?.id).toBe(nativeId);
      expect(switched?.sourceBinding.trustLabel).toBe('source_linked');
    }

    // 4. Probe returns unverified -> settles normally on removed_410.
    {
      const { engine, retrieval } = setupEngine();
      await saveBridged(engine);
      retrieval.setRefresh(bridgeDocUrl, goneResponse);
      retrieval.setInspect(pageUrl, {
        kind: 'event',
        suppliedUrl: pageUrl,
        resolved: {
          ...makeResolved(
            makeEvent({ id: sharedId, url: pageUrl }),
            makeProvenance({
              suppliedUrl: pageUrl,
              finalFetchedUrl: 'https://other.example/event.json',
              documentUrl: 'https://other.example/event.json',
              declaredEventUrl: pageUrl,
              sourceHost: 'other.example',
              viaDiscovery: false
            })
          ),
          sourceRelationship: 'unverified'
        },
        discoveredFeeds: []
      });

      const refreshed = await engine.refreshEvent(sharedId);
      expect(refreshed?.refreshState.availability).toBe('removed_410');
      expect(refreshed?.conflict).toBeNull();
    }
  });

  it('probes declaredEventUrl on 404 Not Found and manual refresh (force: true) for unverified records', async () => {
    const pageUrl = 'https://davaojs.org/events/annual/';
    const bridgeDocUrl = 'https://bridge.example/events/annual.json';
    const nativeDocUrl = 'https://davaojs.org/events/annual/event.openajang.json';
    const oldId = 'urn:lintas:luma:annual';
    const newId = 'urn:uuid:66666666-6666-4666-8666-666666666666';

    const saveBridged = async (engine: ReturnType<typeof createReaderEngine>) => {
      await engine.init();
      await engine.saveEvent({
        ...makeResolved(
          makeEvent({ id: oldId, url: pageUrl, publisher: { name: 'lintas' } }),
          makeProvenance({
            suppliedUrl: bridgeDocUrl,
            finalFetchedUrl: bridgeDocUrl,
            documentUrl: bridgeDocUrl,
            declaredEventUrl: pageUrl,
            sourceHost: 'bridge.example',
            viaDiscovery: false
          })
        ),
        sourceRelationship: 'unverified'
      });
    };

    // 404 + different ID with changed dates (reused annual homepage) -> quarantine conflict alongside unavailable_404.
    {
      const { engine, retrieval } = setupEngine();
      await saveBridged(engine);
      retrieval.setRefresh(bridgeDocUrl, {
        outcome: 'not_found',
        status: 404,
        provenance: {
          suppliedUrl: bridgeDocUrl,
          finalFetchedUrl: bridgeDocUrl,
          documentUrl: null,
          retrievedAt: NOW_ISO,
          sourceHost: 'bridge.example',
          redirectHistory: [],
          httpStatus: 404,
          contentType: null,
          validators: {},
          conditionalRequestSent: true
        }
      });
      retrieval.setInspect(pageUrl, {
        kind: 'event',
        suppliedUrl: pageUrl,
        resolved: {
          ...makeResolved(
            makeEvent({
              id: newId,
              url: pageUrl,
              starts_at: '2027-11-14T18:00:00+08:00',
              ends_at: '2027-11-14T21:00:00+08:00'
            }),
            makeProvenance({
              suppliedUrl: pageUrl,
              finalFetchedUrl: nativeDocUrl,
              documentUrl: nativeDocUrl,
              declaredEventUrl: pageUrl,
              sourceHost: 'davaojs.org',
              viaDiscovery: true
            })
          ),
          sourceRelationship: 'source-linked'
        },
        discoveredFeeds: []
      });

      const refreshed = await engine.refreshEvent(oldId);
      expect(refreshed?.refreshState.availability).toBe('unavailable_404');
      expect(refreshed?.conflict?.reason).toBe('different_event_id');
      expect(refreshed?.conflict?.datesChanged).toBe(true);
    }

    // Manual refresh (force: true) promotes even when bridge still serves 200.
    {
      const { engine, retrieval } = setupEngine();
      await saveBridged(engine);
      retrieval.setRefresh(bridgeDocUrl, {
        outcome: 'unchanged',
        status: 304,
        provenance: {
          suppliedUrl: bridgeDocUrl,
          finalFetchedUrl: bridgeDocUrl,
          documentUrl: bridgeDocUrl,
          retrievedAt: NOW_ISO,
          sourceHost: 'bridge.example',
          redirectHistory: [],
          httpStatus: 304,
          contentType: null,
          validators: {},
          conditionalRequestSent: true
        }
      });
      retrieval.setInspect(pageUrl, {
        kind: 'event',
        suppliedUrl: pageUrl,
        resolved: {
          ...makeResolved(
            makeEvent({ id: oldId, url: pageUrl, publisher: { name: 'DavaoJS' } }),
            makeProvenance({
              suppliedUrl: pageUrl,
              finalFetchedUrl: nativeDocUrl,
              documentUrl: nativeDocUrl,
              declaredEventUrl: pageUrl,
              sourceHost: 'davaojs.org',
              viaDiscovery: true
            })
          ),
          sourceRelationship: 'source-linked'
        },
        discoveredFeeds: []
      });

      const promoted = await engine.refreshEvent(oldId, { force: true });
      expect(promoted?.sourceBinding.trustLabel).toBe('source_linked');
      expect(promoted?.sourceBinding.documentUrl).toBe(nativeDocUrl);
      expect(retrieval.calls.refresh).toHaveLength(0);
    }

    // Manual refresh falls back silently to normal bridge refresh when probe fails.
    {
      const { engine, retrieval } = setupEngine();
      await saveBridged(engine);
      retrieval.setInspect(pageUrl, async () => {
        throw new Error('offline');
      });
      retrieval.setRefresh(bridgeDocUrl, {
        outcome: 'unchanged',
        status: 304,
        provenance: {
          suppliedUrl: bridgeDocUrl,
          finalFetchedUrl: bridgeDocUrl,
          documentUrl: bridgeDocUrl,
          retrievedAt: NOW_ISO,
          sourceHost: 'bridge.example',
          redirectHistory: [],
          httpStatus: 304,
          contentType: null,
          validators: {},
          conditionalRequestSent: true
        }
      });

      const refreshed = await engine.refreshEvent(oldId, { force: true });
      expect(refreshed?.refreshState.lastOutcome).toBe('unchanged');
      expect(refreshed?.sourceBinding.trustLabel).toBe('unverified_source');
      expect(retrieval.calls.refresh).toHaveLength(1);
    }
  });

  it('auto-promotes unverified record on manual_save of source_linked doc and protects source_linked records from unverified overwrites', async () => {
    const { engine, retrieval } = setupEngine();
    await engine.init();

    const pageUrl = 'https://davaojs.org/events/nov-meetup/';
    const bridgeDocUrl = 'https://bridge.example/events/nov-meetup.json';
    const nativeDocUrl = 'https://davaojs.org/events/nov-meetup/event.openajang.json';
    const id = 'urn:uuid:77777777-7777-4777-8777-777777777777';

    // Start with an unverified bridge copy.
    await engine.saveEvent({
      ...makeResolved(
        makeEvent({ id, url: pageUrl, publisher: { name: 'lintas' } }),
        makeProvenance({
          suppliedUrl: bridgeDocUrl,
          finalFetchedUrl: bridgeDocUrl,
          documentUrl: bridgeDocUrl,
          declaredEventUrl: pageUrl,
          sourceHost: 'bridge.example',
          viaDiscovery: false
        })
      ),
      sourceRelationship: 'unverified'
    });

    // Manual save of source_linked native doc auto-promotes without conflict.
    const promoted = await engine.saveEvent({
      ...makeResolved(
        makeEvent({ id, url: pageUrl, publisher: { name: 'DavaoJS' } }),
        makeProvenance({
          suppliedUrl: pageUrl,
          finalFetchedUrl: nativeDocUrl,
          documentUrl: nativeDocUrl,
          declaredEventUrl: pageUrl,
          sourceHost: 'davaojs.org',
          viaDiscovery: true
        })
      ),
      sourceRelationship: 'source-linked'
    });
    expect(promoted.status).toBe('updated');
    expect(promoted.record.sourceBinding.trustLabel).toBe('source_linked');
    expect(promoted.record.sourceHistory).toHaveLength(1);

    // Same-origin manual_save of direct unverified JSON URL (same URLs, zero warnings) preserves source_linked.
    const directResave = await engine.saveEvent({
      ...makeResolved(
        makeEvent({ id, url: pageUrl, publisher: { name: 'DavaoJS' } }),
        makeProvenance({
          suppliedUrl: nativeDocUrl,
          finalFetchedUrl: nativeDocUrl,
          documentUrl: nativeDocUrl,
          declaredEventUrl: pageUrl,
          sourceHost: 'davaojs.org',
          viaDiscovery: false
        })
      ),
      sourceRelationship: 'unverified'
    });
    expect(directResave.status).toBe('updated');
    expect(directResave.record.sourceBinding.trustLabel).toBe('source_linked');

    // Same-origin manual_save with relationship warnings quarantines instead of demoting.
    const warningResave = await engine.saveEvent({
      ...makeResolved(
        makeEvent({ id, url: pageUrl }),
        makeProvenance({
          suppliedUrl: nativeDocUrl,
          finalFetchedUrl: nativeDocUrl,
          documentUrl: nativeDocUrl,
          declaredEventUrl: pageUrl,
          sourceHost: 'davaojs.org',
          viaDiscovery: false
        }),
        ['Declared event URL mismatch']
      ),
      sourceRelationship: 'unverified'
    });
    expect(warningResave.status).toBe('conflict');
    expect(warningResave.record.sourceBinding.trustLabel).toBe('source_linked');

    // source_linked record never probes declaredEventUrl or auto-replaces on 410.
    retrieval.setRefresh(nativeDocUrl, {
      outcome: 'gone',
      status: 410,
      provenance: {
        suppliedUrl: nativeDocUrl,
        finalFetchedUrl: nativeDocUrl,
        documentUrl: null,
        retrievedAt: NOW_ISO,
        sourceHost: 'davaojs.org',
        redirectHistory: [],
        httpStatus: 410,
        contentType: null,
        validators: {},
        conditionalRequestSent: true
      }
    });
    retrieval.setInspect(pageUrl, {
      kind: 'event',
      suppliedUrl: pageUrl,
      resolved: {
        ...makeResolved(
          makeEvent({ id: 'urn:uuid:88888888-8888-4888-8888-888888888888', url: pageUrl }),
          makeProvenance({
            suppliedUrl: pageUrl,
            finalFetchedUrl: nativeDocUrl,
            documentUrl: nativeDocUrl,
            declaredEventUrl: pageUrl,
            sourceHost: 'davaojs.org',
            viaDiscovery: true
          })
        ),
        sourceRelationship: 'source-linked'
      },
      discoveredFeeds: []
    });

    const gone = await engine.refreshEvent(id, { force: true });
    expect(gone?.id).toBe(id);
    expect(gone?.refreshState.availability).toBe('removed_410');
    expect(retrieval.calls.inspect).toHaveLength(0);
  });
});

describe('presentation helpers', () => {
  it('splits plain text paragraphs without HTML rendering', () => {
    const paragraphs = splitPlainTextParagraphs('Hello.\n\nBring <b>laptop</b>.');
    expect(paragraphs).toEqual(['Hello.', 'Bring <b>laptop</b>.']);
  });

  it('flags timezone offset mismatch while preserving the encoded instant', () => {
    const event = makeEvent({
      starts_at: '2026-11-14T18:00:00+09:00',
      ends_at: '2026-11-14T21:00:00+09:00',
      time_zone: 'Asia/Manila'
    });
    const display = formatDateRange(event);
    expect(display.timezoneMismatchNote).toContain('Asia/Manila');
    expect(display.timezoneMismatchNote).toContain('UTC+09:00');
    expect(display.primary).toContain('5:00 PM');
  });

  it('formats TBA, tentative, and hybrid locations conservatively', () => {
    const tba = formatLocation(
      makeEvent({
        location: {
          type: 'physical',
          physical: {
            status: 'to_be_announced',
            address: { locality: 'Quezon City', country: 'PH' }
          }
        }
      })
    );
    expect(tba.summary).toBe('Venue to be announced, Quezon City, Philippines');

    const hybrid = formatLocation(
      makeEvent({
        location: {
          type: 'hybrid',
          physical: { name: 'Example Hall', status: 'tentative' },
          virtual: {
            status: 'confirmed',
            platform: 'Livestream',
            url: 'https://davaojs.org/stream'
          }
        }
      })
    );
    expect(hybrid.physical?.headline).toBe('Example Hall (tentative)');
    expect(hybrid.virtual?.linkLabel).toBe('Online access details');
  });

  it('groups and sorts events deterministically across all buckets', async () => {
    const now = new Date('2026-10-30T10:00:00+08:00');
    const { engine } = setupEngine(now.toISOString());
    await engine.init();

    const save = async (event: OpenAjangEvent) => {
      const res = await engine.saveEvent(makeResolved(event));
      return res.record;
    };

    const ongoing = await save(
      makeEvent({
        id: 'urn:uuid:00000000-0000-4000-8000-000000000001',
        title: 'Ongoing',
        starts_at: '2026-10-30T09:00:00+08:00',
        ends_at: '2026-10-30T12:00:00+08:00'
      })
    );
    const upcomingLate = await save(
      makeEvent({
        id: 'urn:uuid:00000000-0000-4000-8000-000000000002',
        title: 'Upcoming Late',
        starts_at: '2026-11-20T18:00:00+08:00',
        ends_at: '2026-11-20T21:00:00+08:00'
      })
    );
    const upcomingEarly = await save(
      makeEvent({
        id: 'urn:uuid:00000000-0000-4000-8000-000000000003',
        title: 'Upcoming Early',
        starts_at: '2026-11-05T18:00:00+08:00',
        ends_at: '2026-11-05T21:00:00+08:00'
      })
    );
    const postponed = await save(
      makeEvent({
        id: 'urn:uuid:00000000-0000-4000-8000-000000000004',
        title: 'Postponed',
        status: 'postponed',
        starts_at: '2026-11-01T18:00:00+08:00'
      })
    );
    const pastOld = await save(
      makeEvent({
        id: 'urn:uuid:00000000-0000-4000-8000-000000000005',
        title: 'Past Old',
        starts_at: '2026-09-01T18:00:00+08:00',
        ends_at: '2026-09-01T21:00:00+08:00'
      })
    );
    const pastRecent = await save(
      makeEvent({
        id: 'urn:uuid:00000000-0000-4000-8000-000000000006',
        title: 'Cancelled Recent',
        status: 'cancelled',
        starts_at: '2026-10-15T18:00:00+08:00',
        ends_at: '2026-10-15T21:00:00+08:00'
      })
    );

    const grouped = groupAndSortEvents(
      [pastOld, upcomingLate, postponed, ongoing, pastRecent, upcomingEarly],
      now
    );

    expect(grouped.ongoing.map((m) => m.record.id)).toEqual([ongoing.id]);
    expect(grouped.upcoming.map((m) => m.record.id)).toEqual([
      upcomingEarly.id,
      upcomingLate.id
    ]);
    expect(grouped.postponed.map((m) => m.record.id)).toEqual([postponed.id]);
    expect(grouped.pastCancelled.map((m) => m.record.id)).toEqual([
      pastRecent.id,
      pastOld.id
    ]);
    expect(grouped.activeOrderedIds).toEqual([
      ongoing.id,
      upcomingEarly.id,
      upcomingLate.id,
      postponed.id
    ]);
  });

  it('classifies FeedEntryRecord states into a discriminated union', () => {
    const baseEntry = {
      index: 0,
      id: 'urn:uuid:11111111-1111-4111-8111-111111111111',
      idStatus: 'unverified' as const,
      title: 'Entry',
      updated: NOW_ISO,
      documentUrl: 'https://davaojs.org/event.openajang.json',
      categories: [],
      links: [],
      issues: [],
      usable: true
    };

    const baseRecord = {
      entry: baseEntry,
      resolvedEvent: null,
      resolvedProvenance: null,
      relationshipWarnings: [],
      validationWarnings: [],
      resolveError: null,
      idMismatchError: null,
      lastResolvedAt: NOW_ISO
    };

    expect(classifyFeedEntryState(baseRecord)).toEqual({ kind: 'unresolved' });

    expect(
      classifyFeedEntryState({
        ...baseRecord,
        resolvedEvent: makeEvent(),
        resolvedProvenance: makeProvenance()
      }).kind
    ).toBe('resolved');

    expect(
      classifyFeedEntryState({
        ...baseRecord,
        idMismatchError: 'Event ID mismatch'
      })
    ).toEqual({ kind: 'id_mismatch', error: 'Event ID mismatch' });

    expect(
      classifyFeedEntryState({
        ...baseRecord,
        entry: {
          ...baseEntry,
          usable: false,
          issues: [
            {
              code: 'ambiguous_document_link',
              severity: 'error' as const,
              message: 'Multiple OpenAjang document links.'
            }
          ]
        }
      }).kind
    ).toBe('ambiguous_links');

    expect(
      classifyFeedEntryState({
        ...baseRecord,
        resolveError: 'HTTP 500'
      })
    ).toEqual({ kind: 'resolve_error', error: 'HTTP 500' });
  });

  it('uses batch hydratedEntries in subscribeFeed and refreshFeed without per-entry inspect calls', async () => {
    const { engine, retrieval, clock } = setupEngine();
    await engine.init();

    const ev = makeEvent();
    const docUrl = 'https://davaojs.org/events/nov-meetup/event.openajang.json';
    const feed: ParsedAtomFeed = {
      kind: 'atom',
      id: 'urn:uuid:batch-feed-1',
      title: 'Batch Davao Feed',
      updated: '2026-10-30T09:00:00+08:00',
      author: { name: 'DavaoJS' },
      selfUrl: 'https://davaojs.org/events.atom',
      alternateUrl: 'https://davaojs.org/',
      feedUrl: 'https://davaojs.org/events.atom',
      finalUrl: 'https://davaojs.org/events.atom',
      inferredRole: 'publisher',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: ev.id!,
          idStatus: 'origin-matched',
          title: ev.title,
          summary: ev.summary,
          updated: '2026-10-30T09:00:00+08:00',
          eventUrl: ev.url,
          documentUrl: docUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true
        }
      ]
    };

    retrieval.setFeed(feed.feedUrl, {
      outcome: 'updated',
      status: 200,
      fetchedAt: NOW_ISO,
      validators: { etag: '"batch-v1"' },
      feed,
      hydratedEntries: {
        [ev.id!]: {
          entryId: ev.id!,
          outcome: 'resolved',
          resolved: makeResolved(ev, makeProvenance({ documentUrl: docUrl }))
        }
      }
    });

    const subscribed = await engine.subscribeFeed(feed);
    expect(retrieval.calls.inspect).toHaveLength(0);
    expect(retrieval.calls.fetchFeed[0]?.options?.resolveEntries).toBe(true);
    expect(subscribed.entries[0]?.resolvedEvent?.title).toBe(ev.title);

    // Refresh with unchanged hydrated entry keeps cached event and still does 0 inspect calls.
    clock.advanceMinutes(30);
    retrieval.setFeed(feed.feedUrl, {
      outcome: 'updated',
      status: 200,
      fetchedAt: clock.now().toISOString(),
      validators: { etag: '"batch-v2"' },
      feed: { ...feed, updated: '2026-10-30T10:30:00+08:00' },
      hydratedEntries: {
        [ev.id!]: {
          entryId: ev.id!,
          outcome: 'unchanged'
        }
      }
    });

    const refreshed = await engine.refreshFeed(feed.id!);
    expect(retrieval.calls.inspect).toHaveLength(0);
    expect(retrieval.calls.fetchFeed[1]?.options?.knownEntries?.[ev.id!]?.updated).toBe(
      '2026-10-30T09:00:00+08:00'
    );
    expect(refreshed?.entries[0]?.resolvedEvent?.title).toBe(ev.title);
  });

  it('hardens importBackup against javascript: proxyBaseUrl and invalid feed entry events, and supports merge mode', async () => {
    const { engine } = setupEngine();
    await engine.init();

    const ev1 = makeEvent({
      id: 'urn:uuid:11111111-1111-4111-8111-111111111111',
      title: 'Existing Local Event'
    });
    const ev2 = makeEvent({
      id: 'urn:uuid:22222222-2222-4222-8222-222222222222',
      title: 'Imported Merge Event'
    });

    await engine.saveEvent(makeResolved(ev1));
    await engine.updateSettings({ staleThresholdMinutes: 45 });

    const baseBackup = engine.exportBackup();

    // Reject javascript: proxyBaseUrl.
    await expect(
      engine.importBackup(
        JSON.stringify({
          ...baseBackup,
          settings: { ...baseBackup.settings, proxyBaseUrl: 'javascript:alert(1)' }
        })
      )
    ).rejects.toThrow(/http or https/);

    // Reject invalid feeds[].entries[].resolvedEvent.
    const badFeedBackup = {
      ...baseBackup,
      feeds: [
        {
          feedId: 'urn:uuid:feed-bad',
          feedUrl: 'https://davaojs.org/bad.atom',
          title: 'Bad Feed',
          authorName: null,
          htmlUrl: null,
          selfUrl: null,
          sourceHost: 'davaojs.org',
          role: 'publisher',
          feedUpdated: NOW_ISO,
          subscribedAt: NOW_ISO,
          lastCheckedAt: NOW_ISO,
          lastAttemptAt: NOW_ISO,
          lastError: null,
          validators: {},
          entries: [
            {
              entry: {
                id: 'urn:uuid:bad-entry',
                title: 'Bad Entry',
                summary: null,
                updated: NOW_ISO,
                published: null,
                htmlUrl: null,
                documentUrl: 'https://davaojs.org/bad.json',
                ambiguousDocumentLinks: false
              },
              resolvedEvent: { ...ev1, title: '' },
              resolvedProvenance: null,
              relationshipWarnings: [],
              validationWarnings: [],
              resolveError: null,
              idMismatchError: null,
              lastResolvedAt: NOW_ISO
            }
          ]
        }
      ]
    };
    await expect(
      engine.importBackup(JSON.stringify(badFeedBackup))
    ).rejects.toThrow(/failed validation/);

    // Merge mode keeps existing event & settings, adds only missing event.
    const other = setupEngine();
    await other.engine.init();
    await other.engine.saveEvent(makeResolved(ev1));
    await other.engine.saveEvent(makeResolved(ev2));
    await other.engine.updateSettings({ staleThresholdMinutes: 99 });
    const incomingBackup = other.engine.exportBackup();

    const merged = await engine.importBackup(JSON.stringify(incomingBackup), {
      mode: 'merge'
    });
    expect(merged.importedEvents).toBe(1);
    expect(merged.importedFeeds).toBe(0);
    expect(engine.getSnapshot().events).toHaveLength(2);
    expect(engine.getSnapshot().settings.staleThresholdMinutes).toBe(45);
  });

  it('exports and imports OPML 2.0 with nested outlines, dedupe, unsafe URL filtering, and XXE rejection', async () => {
    const { engine, retrieval } = setupEngine();
    await engine.init();

    const feedA: ParsedAtomFeed = {
      kind: 'atom',
      id: 'urn:uuid:opml-feed-a',
      title: 'DavaoJS & Friends',
      updated: NOW_ISO,
      author: { name: 'DavaoJS' },
      selfUrl: 'https://davaojs.org/events.atom',
      alternateUrl: 'https://davaojs.org/',
      feedUrl: 'https://davaojs.org/events.atom',
      finalUrl: 'https://davaojs.org/events.atom',
      inferredRole: 'publisher',
      entries: [],
      totalEntries: 0,
      truncated: false,
      omittedEntries: 0,
      issues: []
    };

    const feedB: ParsedAtomFeed = {
      kind: 'atom',
      id: 'urn:uuid:opml-feed-b',
      title: 'Davao Makers',
      updated: NOW_ISO,
      author: { name: 'Makers' },
      selfUrl: 'https://makers.example/events.atom',
      alternateUrl: 'https://makers.example/',
      feedUrl: 'https://makers.example/events.atom',
      finalUrl: 'https://makers.example/events.atom',
      inferredRole: 'publisher',
      entries: [],
      totalEntries: 0,
      truncated: false,
      omittedEntries: 0,
      issues: []
    };

    await engine.subscribeFeed(feedA);

    const opml = engine.exportOpml();
    expect(opml).toContain('<opml version="2.0">');
    expect(opml).toContain('text="DavaoJS &amp; Friends"');
    expect(opml).toContain('xmlUrl="https://davaojs.org/events.atom"');

    retrieval.setInspect(feedB.feedUrl, {
      kind: 'feed',
      suppliedUrl: feedB.feedUrl,
      fetchedAt: NOW_ISO,
      validators: {},
      feed: feedB
    });

    const importXml = `<?xml version="1.0" encoding="UTF-8"?>
    <opml version="2.0">
      <head><title>Community Lists</title></head>
      <body>
        <outline text="Davao">
          <outline text="DavaoJS" type="rss" xmlUrl="https://davaojs.org/events.atom" />
          <outline text="Makers" type="rss" xmlUrl="https://makers.example/events.atom" />
          <outline text="Unsafe" type="rss" xmlUrl="javascript:alert(1)" />
        </outline>
      </body>
    </opml>`;

    const result = await engine.importOpml(importXml);
    expect(result).toEqual({ addedFeeds: 1, skippedFeeds: 1, failedFeeds: 0 });
    expect(engine.getSnapshot().feeds.map((f) => f.feedId)).toEqual([
      feedA.id,
      feedB.id
    ]);

    const xxeOpml = `<?xml version="1.0"?>
    <!DOCTYPE opml [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
    <opml version="2.0"><body></body></opml>`;
    await expect(engine.importOpml(xxeOpml)).rejects.toThrow(/DOCTYPE|ENTITY/i);
  });

  it('validates and loads community directory manifests with built-in fallback', async () => {
    const builtIn = getBuiltInDirectoryManifest();
    expect(builtIn.version).toBe(1);
    expect(builtIn.feeds.length).toBeGreaterThanOrEqual(2);
    expect(builtIn.feeds.every((f) => f.tags.includes('Sample'))).toBe(true);

    expect(parseDirectoryManifest({ version: 2, feeds: [] })).toBeNull();
    expect(
      parseDirectoryManifest({
        version: 1,
        title: 'Bad Feed',
        updated_at: NOW_ISO,
        feeds: [
          {
            id: 'x',
            title: 'Bad URL',
            description: '',
            feedUrl: 'javascript:alert(1)',
            tags: [],
            role: 'publisher',
            isSample: false
          }
        ]
      })
    ).toBeNull();

    const validRemote = {
      version: 1,
      title: 'Davao Directory',
      updated_at: NOW_ISO,
      feeds: [
        {
          id: 'davao-oss',
          title: 'Davao OSS',
          description: 'Open source meetups',
          feedUrl: 'https://davao-oss.example/events.atom',
          websiteUrl: 'https://davao-oss.example/',
          tags: ['Davao', 'FOSS', 'davao'],
          role: 'community',
          isSample: false
        }
      ]
    };

    const fetched = await fetchCommunityDirectory(
      'https://directory.example/feeds.json',
      async () =>
        new Response(JSON.stringify(validRemote), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
    );
    expect(fetched.title).toBe('Davao Directory');
    expect(fetched.feeds[0]?.tags).toEqual(['Davao', 'FOSS']);

    // Offline failure falls back cleanly to cached manifest (or built-in).
    const fallback = await fetchCommunityDirectory(
      'https://directory.example/feeds.json',
      async () => {
        throw new Error('offline');
      }
    );
    expect(fallback.version).toBe(1);
    expect(fallback.feeds.length).toBeGreaterThan(0);
  });
});
