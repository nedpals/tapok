import { describe, expect, it } from 'vitest';
import {
  hasDemoDataInSnapshot,
  isDemoEventId,
  isDemoEventRecord,
  isDemoFeedRecord,
  isDemoUrl,
} from './demo.js';

describe('isDemoUrl', () => {
  it('detects absolute and relative /demo paths', () => {
    expect(isDemoUrl('https://tapok.davao/demo')).toBe(true);
    expect(isDemoUrl('https://tapok.davao/demo/')).toBe(true);
    expect(isDemoUrl('https://tapok.davao/demo/events.atom')).toBe(true);
    expect(isDemoUrl('http://localhost:4321/demo/events/davao-build-night-2027/')).toBe(
      true,
    );
    expect(isDemoUrl('https://tapok.davao/DEMO/events.atom?v=1#top')).toBe(true);
    expect(isDemoUrl('/demo')).toBe(true);
    expect(isDemoUrl('/demo/events.atom')).toBe(true);
    expect(isDemoUrl('  /demo?ref=1  ')).toBe(true);
    expect(isDemoUrl('https://tapok.davao/a/../demo/events.atom')).toBe(true);
  });

  it('rejects non-demo paths, partial prefix collisions, and invalid or non-http values', () => {
    expect(isDemoUrl(null)).toBe(false);
    expect(isDemoUrl(undefined)).toBe(false);
    expect(isDemoUrl('')).toBe(false);
    expect(isDemoUrl('   ')).toBe(false);
    expect(isDemoUrl('not-a-url')).toBe(false);
    expect(isDemoUrl('https://tapok.davao/demonstration')).toBe(false);
    expect(isDemoUrl('https://tapok.davao/demo-night/events.atom')).toBe(false);
    expect(isDemoUrl('https://tapok.davao/events/demo/')).toBe(false);
    expect(isDemoUrl('https://davaojs.org/events.atom')).toBe(false);
    expect(isDemoUrl('urn:openajang:demo:davao-build-night-2027')).toBe(false);
    expect(isDemoUrl('javascript:/demo/events.atom')).toBe(false);
  });
});

describe('isDemoEventId', () => {
  it('matches urn:openajang:demo: ids case-insensitively and /demo/ URLs', () => {
    expect(isDemoEventId('urn:openajang:demo:davao-build-night-2027')).toBe(true);
    expect(isDemoEventId('  URN:OpenAjang:Demo:Weekend-Ship-Club  ')).toBe(true);
    expect(isDemoEventId('https://tapok.davao/demo/events/davao-build-night-2027/')).toBe(
      true,
    );
    expect(isDemoEventId('/demo/events/davao-build-night-2027/')).toBe(true);
  });

  it('rejects real event ids and bare /demo or colliding prefixes', () => {
    expect(isDemoEventId(null)).toBe(false);
    expect(isDemoEventId(undefined)).toBe(false);
    expect(isDemoEventId('')).toBe(false);
    expect(isDemoEventId('urn:openajang:davao:meetup-1')).toBe(false);
    expect(isDemoEventId('https://davaojs.org/events/nov-meetup')).toBe(false);
    expect(isDemoEventId('https://tapok.davao/demo')).toBe(false);
    expect(isDemoEventId('https://tapok.davao/demo-day/events/1')).toBe(false);
  });
});

describe('isDemoEventRecord', () => {
  it('detects demo events via isSample, id, event.url, sourceBinding, and feedProvenance', () => {
    expect(isDemoEventRecord({ isSample: true })).toBe(true);
    expect(
      isDemoEventRecord({ id: 'urn:openajang:demo:davao-build-night-2027' }),
    ).toBe(true);
    expect(
      isDemoEventRecord({ url: 'https://tapok.davao/demo/events/x/' }),
    ).toBe(true);
    expect(
      isDemoEventRecord({ documentUrl: 'https://tapok.davao/demo/events/x/event.json' }),
    ).toBe(true);
    expect(
      isDemoEventRecord({ feedUrl: 'https://tapok.davao/demo/events.atom' }),
    ).toBe(true);
    expect(
      isDemoEventRecord({
        id: 'https://example.org/custom-id',
        event: { url: 'http://localhost:4321/demo/events/x/' },
      }),
    ).toBe(true);
    expect(
      isDemoEventRecord({
        id: 'https://example.org/custom-id',
        sourceBinding: {
          documentUrl: 'http://localhost:4321/demo/events/x/event.openajang.json',
          suppliedUrl: 'https://example.org/redirect',
        },
      }),
    ).toBe(true);
    expect(
      isDemoEventRecord({
        id: 'https://example.org/custom-id',
        sourceBinding: {
          documentUrl: 'https://example.org/event.json',
          suppliedUrl: 'http://localhost:4321/demo/events/x/',
        },
      }),
    ).toBe(true);
    expect(
      isDemoEventRecord({
        id: 'https://example.org/custom-id',
        feedProvenance: {
          feedUrl: 'http://localhost:4321/demo/indie-makers.atom',
        },
      }),
    ).toBe(true);
  });

  it('returns false for real community events and empty inputs', () => {
    expect(isDemoEventRecord(null)).toBe(false);
    expect(isDemoEventRecord(undefined)).toBe(false);
    expect(
      isDemoEventRecord({
        id: 'https://www.meetup.com/durianpy/events/123/',
        isSample: false,
        event: {
          id: 'https://www.meetup.com/durianpy/events/123/',
          url: 'https://www.meetup.com/durianpy/events/123/',
        },
        sourceBinding: {
          documentUrl: 'https://feeds.davao.org/events/durianpy-123.json',
          suppliedUrl: 'https://feeds.davao.org/events/durianpy-123.json',
        },
        feedProvenance: {
          feedId: 'https://feeds.davao.org/durianpy.atom',
          feedUrl: 'https://feeds.davao.org/durianpy.atom',
        },
      }),
    ).toBe(false);
  });
});

describe('isDemoFeedRecord', () => {
  it('detects demo feeds via directory isSample flag or any /demo URL field', () => {
    expect(
      isDemoFeedRecord(
        { feedUrl: 'https://real.example/feed.atom' },
        { isSample: true },
      ),
    ).toBe(true);
    expect(
      isDemoFeedRecord({ feedUrl: 'http://localhost:4321/demo/events.atom' }),
    ).toBe(true);
    expect(
      isDemoFeedRecord({
        feedUrl: 'https://redirect.example/feed',
        selfUrl: 'https://tapok.davao/demo/indie-makers.atom',
      }),
    ).toBe(true);
    expect(
      isDemoFeedRecord({
        feedUrl: 'https://example.org/feed.atom',
        htmlUrl: 'https://tapok.davao/demo/events/davao-build-night-2027/',
      }),
    ).toBe(true);
    expect(
      isDemoFeedRecord({
        feedId: 'https://tapok.davao/demo/events.atom',
      }),
    ).toBe(true);
  });

  it('returns false for real community feeds', () => {
    expect(isDemoFeedRecord(null)).toBe(false);
    expect(
      isDemoFeedRecord(
        {
          feedId: 'https://feeds.davao.org/durianpy.atom',
          feedUrl: 'https://feeds.davao.org/durianpy.atom',
          selfUrl: 'https://feeds.davao.org/durianpy.atom',
          htmlUrl: 'https://www.meetup.com/durianpy/',
        },
        { isSample: false },
      ),
    ).toBe(false);
  });
});

describe('hasDemoDataInSnapshot', () => {
  it('counts demo events and demo feeds accurately, including via directory selfUrl lookup', () => {
    const directoryByFeedUrl = new Map([
      ['https://sample.example/canonical.atom', { isSample: true }],
      ['https://feeds.davao.org/durianpy.atom', { isSample: false }],
    ]);

    const summary = hasDemoDataInSnapshot(
      {
        events: [
          { id: 'urn:openajang:demo:davao-build-night-2027' },
          { id: 'https://www.meetup.com/durianpy/events/1/' },
          {
            id: 'https://example.org/custom',
            feedProvenance: { feedUrl: 'http://localhost:4321/demo/events.atom' },
          },
        ],
        feeds: [
          {
            feedId: 'http://localhost:4321/demo/events.atom',
            feedUrl: 'http://localhost:4321/demo/events.atom',
          },
          {
            feedId: 'sample-redirect',
            feedUrl: 'https://sample.example/redirect',
            selfUrl: 'https://sample.example/canonical.atom',
          },
          {
            feedId: 'durianpy',
            feedUrl: 'https://feeds.davao.org/durianpy.atom',
          },
        ],
      },
      directoryByFeedUrl,
    );

    expect(summary).toEqual({
      hasDemo: true,
      demoEventCount: 2,
      demoFeedCount: 2,
    });
  });

  it('reports hasDemo: false when snapshot contains only real data or is empty', () => {
    expect(hasDemoDataInSnapshot({ events: [], feeds: [] })).toEqual({
      hasDemo: false,
      demoEventCount: 0,
      demoFeedCount: 0,
    });

    expect(
      hasDemoDataInSnapshot({
        events: [{ id: 'https://www.meetup.com/durianpy/events/1/' }],
        feeds: [{ feedUrl: 'https://feeds.davao.org/durianpy.atom' }],
      }),
    ).toEqual({
      hasDemo: false,
      demoEventCount: 0,
      demoFeedCount: 0,
    });
  });
});
