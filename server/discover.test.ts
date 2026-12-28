import { describe, expect, it, vi } from 'vitest';
import { MEDIA_TYPE } from '@openajang/core';
import type { OpenAjangEvent } from '@openajang/core';
import { renderAtomFeed } from '@openajang/feeds/pure';
import type {
  Transport,
  TransportRequest,
  TransportResponse
} from '@openajang/resolver/node';
import type {
  DiscoverResponse,
  DirectoryManifestV1
} from '../shared/contracts.js';
import { createApp } from './app.js';
import { createDiscoverService } from './discover.js';
import { createRetrievalService } from './retrieval.js';
import type { RetrievalService } from './retrieval.js';

type RouteHandler = (req: TransportRequest) => TransportResponse | Promise<TransportResponse>;

function createMockTransport(routes: Record<string, RouteHandler>): {
  transport: Transport;
  requests: TransportRequest[];
} {
  const requests: TransportRequest[] = [];
  const transport: Transport = {
    async request(req) {
      requests.push(req);
      const handler = routes[req.url.toString()];
      if (!handler) {
        return {
          status: 404,
          headers: { 'content-type': 'text/plain' },
          text: `Not found: ${req.url.toString()}`
        };
      }
      return handler(req);
    }
  };
  return { transport, requests };
}

function makeEvent(overrides: Partial<OpenAjangEvent> = {}): OpenAjangEvent {
  return {
    openajang: '0.1',
    type: 'event',
    id: 'urn:example:shared-event-1',
    url: 'https://native.example/events/shared-event-1/',
    title: 'Shared Open Web Meetup',
    summary: 'Monthly community gathering.',
    status: 'scheduled',
    starts_at: '2027-05-15T18:00:00+08:00',
    time_zone: 'Asia/Manila',
    location: {
      type: 'physical',
      physical: {
        status: 'confirmed',
        name: 'Community Hub',
        address: { locality: 'Davao City', country: 'PH' }
      }
    },
    organizer: { name: 'Davao Open Web' },
    updated_at: '2027-04-01T10:00:00Z',
    ...overrides
  };
}

function makeFeedXml(feedUrl: string, title: string, events: Array<{ event: OpenAjangEvent; docUrl: string }>) {
  return renderAtomFeed({
    config: {
      id: feedUrl,
      title,
      author: { name: title },
      selfUrl: feedUrl,
      updatedAt: '2027-04-01T10:00:00Z'
    },
    entries: events.map(({ event, docUrl }) => ({
      event,
      documentUrl: docUrl,
      publishedAt: '2027-03-01T00:00:00Z',
      updatedAt: event.updated_at,
      summary: event.summary
    }))
  }).xml;
}

describe('Tapok discovery service', () => {
  it('loads built-in /demo feeds via Hono GET /api/discover with CORS headers', async () => {
    const app = createApp();
    const res = await app.request('https://tapok.example/api/discover');
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');

    const data = (await res.json()) as DiscoverResponse;
    expect(data.cached).toBe(false);
    expect(data.feeds).toHaveLength(2);
    expect(data.feeds.every((f) => f.outcome === 'ok')).toBe(true);
    expect(data.events).toHaveLength(5);
    expect(data.events.every((e) => e.alsoInFeedTitles.length === 0)).toBe(true);

    const cachedRes = await app.request('https://tapok.example/api/discover');
    const cachedData = (await cachedRes.json()) as DiscoverResponse;
    expect(cachedData.cached).toBe(true);
    expect(cachedData.events).toHaveLength(5);
  });

  it('supports cache hit/miss, TTL expiry, and force refresh', async () => {
    let clockMs = Date.parse('2027-04-01T12:00:00Z');
    const now = () => new Date(clockMs);

    const manifest: DirectoryManifestV1 = {
      version: 1,
      title: 'Test Directory',
      updated_at: '2027-04-01T00:00:00Z',
      feeds: [
        {
          id: 'feed-a',
          title: 'Feed A',
          description: 'Primary feed',
          feedUrl: 'https://feed-a.example/events.atom',
          host: 'feed-a.example',
          tags: ['test'],
          role: 'publisher',
          isSample: false
        }
      ]
    };

    const event = makeEvent({ id: 'urn:example:ev-a', title: 'Event A' });
    const feedXml = makeFeedXml('https://feed-a.example/events.atom', 'Feed A', [
      { event, docUrl: 'https://feed-a.example/events/a.json' }
    ]);

    const { transport, requests } = createMockTransport({
      'https://dir.example/manifest.json': () => ({
        status: 200,
        headers: { 'content-type': 'application/json' },
        text: JSON.stringify(manifest)
      }),
      'https://feed-a.example/events.atom': () => ({
        status: 200,
        headers: { 'content-type': 'application/atom+xml' },
        text: feedXml
      }),
      'https://feed-a.example/events/a.json': () => ({
        status: 200,
        headers: { 'content-type': MEDIA_TYPE },
        text: JSON.stringify(event)
      })
    });

    const retrieval = createRetrievalService({ transport });
    const service = createDiscoverService({
      retrieval,
      origin: 'https://tapok.example',
      directoryUrl: 'https://dir.example/manifest.json',
      transport,
      cacheTtlMs: 60_000,
      now
    });

    const first = await service.discover();
    expect(first.cached).toBe(false);
    expect(first.manifestTitle).toBe('Test Directory');
    expect(first.events).toHaveLength(1);
    const countAfterFirst = requests.length;

    clockMs += 30_000;
    const second = await service.discover();
    expect(second.cached).toBe(true);
    expect(requests.length).toBe(countAfterFirst);

    clockMs += 31_000;
    const third = await service.discover();
    expect(third.cached).toBe(false);
    expect(requests.length).toBeGreaterThan(countAfterFirst);

    const countAfterThird = requests.length;
    const fourth = await service.discover({ force: true });
    expect(fourth.cached).toBe(false);
    expect(requests.length).toBeGreaterThan(countAfterThird);
  });

  it('coalesces concurrent cold requests so upstream is fetched only once', async () => {
    const manifest: DirectoryManifestV1 = {
      version: 1,
      title: 'Concurrent Dir',
      updated_at: '2027-04-01T00:00:00Z',
      feeds: [
        {
          id: 'feed-a',
          title: 'Feed A',
          description: '',
          feedUrl: 'https://feed-a.example/events.atom',
          host: 'feed-a.example',
          tags: [],
          role: 'publisher',
          isSample: false
        }
      ]
    };

    const event = makeEvent({ id: 'urn:example:ev-c', title: 'Coalesced Event' });
    const feedXml = makeFeedXml('https://feed-a.example/events.atom', 'Feed A', [
      { event, docUrl: 'https://feed-a.example/events/c.json' }
    ]);

    let manifestHits = 0;
    let feedHits = 0;

    const { transport } = createMockTransport({
      'https://dir.example/manifest.json': async () => {
        manifestHits += 1;
        await new Promise((r) => setTimeout(r, 20));
        return {
          status: 200,
          headers: { 'content-type': 'application/json' },
          text: JSON.stringify(manifest)
        };
      },
      'https://feed-a.example/events.atom': () => {
        feedHits += 1;
        return {
          status: 200,
          headers: { 'content-type': 'application/atom+xml' },
          text: feedXml
        };
      },
      'https://feed-a.example/events/c.json': () => ({
        status: 200,
        headers: { 'content-type': MEDIA_TYPE },
        text: JSON.stringify(event)
      })
    });

    const service = createDiscoverService({
      retrieval: createRetrievalService({ transport }),
      origin: 'https://tapok.example',
      directoryUrl: 'https://dir.example/manifest.json',
      transport
    });

    const [a, b, c] = await Promise.all([
      service.discover(),
      service.discover(),
      service.discover()
    ]);

    expect(manifestHits).toBe(1);
    expect(feedHits).toBe(1);
    expect(a.events).toHaveLength(1);
    expect(b.events).toHaveLength(1);
    expect(c.events).toHaveLength(1);
  });

  it('keeps an event with the same ID in every publishing feed', async () => {
    const sharedEvent = makeEvent({ id: 'urn:example:shared', title: 'Shared Summit' });
    const manifest: DirectoryManifestV1 = {
      version: 1,
      title: 'Shared events directory',
      updated_at: '2027-04-01T00:00:00Z',
      feeds: [
        {
          id: 'bridge-feed',
          title: 'Meetup Bridge',
          description: '',
          feedUrl: 'https://bridge.example/events.atom',
          host: 'bridge.example',
          tags: [],
          role: 'converter',
          sourcePlatform: 'Meetup',
          isSample: false
        },
        {
          id: 'dir-feed',
          title: 'City Directory',
          description: '',
          feedUrl: 'https://citydir.example/events.atom',
          host: 'citydir.example',
          tags: [],
          role: 'directory',
          isSample: false
        },
        {
          id: 'community-feed',
          title: 'Alpha Community',
          description: '',
          feedUrl: 'https://community.example/events.atom',
          host: 'community.example',
          tags: [],
          role: 'community',
          isSample: false
        },
        {
          id: 'native-feed',
          title: 'Zeta Official',
          description: '',
          feedUrl: 'https://native.example/events.atom',
          host: 'native.example',
          tags: [],
          role: 'publisher',
          isSample: false
        }
      ]
    };

    const routes: Record<string, RouteHandler> = {
      'https://dir.example/manifest.json': () => ({
        status: 200,
        headers: { 'content-type': 'application/json' },
        text: JSON.stringify(manifest)
      })
    };

    for (const feed of manifest.feeds) {
      const docUrl = `https://${feed.host}/events/shared.json`;
      routes[feed.feedUrl] = () => ({
        status: 200,
        headers: { 'content-type': 'application/atom+xml' },
        text: makeFeedXml(feed.feedUrl, feed.title, [{ event: sharedEvent, docUrl }])
      });
      routes[docUrl] = () => ({
        status: 200,
        headers: { 'content-type': MEDIA_TYPE },
        text: JSON.stringify(sharedEvent)
      });
    }

    const { transport } = createMockTransport(routes);
    const service = createDiscoverService({
      retrieval: createRetrievalService({ transport }),
      origin: 'https://tapok.example',
      directoryUrl: 'https://dir.example/manifest.json',
      transport
    });

    const result = await service.discover();
    expect(result.events).toHaveLength(manifest.feeds.length);
    for (const feed of result.feeds) {
      const listings = result.events.filter((event) => event.feedId === feed.feedId);
      expect(feed.eventCount).toBe(1);
      expect(listings).toEqual([
        expect.objectContaining({ eventId: sharedEvent.id, feedRole: feed.role })
      ]);
    }
  });

  it('keeps both native and bridged listings when the events are cross-linked via same_as', async () => {
    const nativeEvent = makeEvent({
      id: 'urn:webdavao:event:sept-2027',
      url: 'https://webdavao.org/events/sept-2027/',
      title: 'WebDavao September Meetup',
      same_as: ['https://luma.com/event/evt-123']
    });
    const bridgedLumaEvent = makeEvent({
      id: 'urn:lintas:luma:event:evt-123',
      url: 'https://www.luma.com/event/evt-123/#register',
      title: 'WebDavao September Meetup'
    });

    const manifest: DirectoryManifestV1 = {
      version: 1,
      title: 'Cross-Link Dir',
      updated_at: '2027-04-01T00:00:00Z',
      feeds: [
        {
          id: 'luma-feed',
          title: 'Luma Bridge',
          description: '',
          feedUrl: 'https://bridge.example/luma.atom',
          host: 'bridge.example',
          tags: [],
          role: 'converter',
          sourcePlatform: 'Luma',
          isSample: false
        },
        {
          id: 'webdavao-native',
          title: 'WebDavao',
          description: '',
          feedUrl: 'https://webdavao.org/events.atom',
          host: 'webdavao.org',
          tags: [],
          role: 'publisher',
          isSample: false
        }
      ]
    };

    const { transport } = createMockTransport({
      'https://dir.example/manifest.json': () => ({
        status: 200,
        headers: { 'content-type': 'application/json' },
        text: JSON.stringify(manifest)
      }),
      'https://bridge.example/luma.atom': () => ({
        status: 200,
        headers: { 'content-type': 'application/atom+xml' },
        text: makeFeedXml('https://bridge.example/luma.atom', 'Luma Bridge', [
          {
            event: bridgedLumaEvent,
            docUrl: 'https://bridge.example/events/evt-123.json'
          }
        ])
      }),
      'https://bridge.example/events/evt-123.json': () => ({
        status: 200,
        headers: { 'content-type': MEDIA_TYPE },
        text: JSON.stringify(bridgedLumaEvent)
      }),
      'https://webdavao.org/events.atom': () => ({
        status: 200,
        headers: { 'content-type': 'application/atom+xml' },
        text: makeFeedXml('https://webdavao.org/events.atom', 'WebDavao', [
          {
            event: nativeEvent,
            docUrl: 'https://webdavao.org/events/sept-2027.json'
          }
        ])
      }),
      'https://webdavao.org/events/sept-2027.json': () => ({
        status: 200,
        headers: { 'content-type': MEDIA_TYPE },
        text: JSON.stringify(nativeEvent)
      })
    });

    const service = createDiscoverService({
      retrieval: createRetrievalService({ transport }),
      origin: 'https://tapok.example',
      directoryUrl: 'https://dir.example/manifest.json',
      transport
    });

    const result = await service.discover();
    expect(result.events).toHaveLength(2);
    expect(result.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ feedId: 'luma-feed', eventId: bridgedLumaEvent.id }),
      expect.objectContaining({ feedId: 'webdavao-native', eventId: nativeEvent.id })
    ]));
  });

  it('keeps distinct co-hosted Meetup listings separate when they have no same_as link', async () => {
    const awsUgEvent = makeEvent({
      id: 'urn:lintas:meetup:event:317822242',
      url: 'https://www.meetup.com/aws-user-group-davao/events/317822242/',
      title: 'AWS Community Day Davao',
      starts_at: '2026-12-19T09:00:00+08:00',
      ends_at: '2026-12-19T17:00:00+08:00',
      organizer: { name: 'AWS User Group Davao' }
    });
    const awsSbgEvent = makeEvent({
      id: 'urn:lintas:meetup:event:317822173',
      url: 'https://www.meetup.com/aws-sbg-up-mindanao/events/317822173/',
      title: 'AWS Community Day Davao',
      starts_at: '2026-12-19T09:00:00+08:00',
      ends_at: '2026-12-19T17:00:00+08:00',
      organizer: { name: 'AWS SBG UP Mindanao' }
    });

    const manifest: DirectoryManifestV1 = {
      version: 1,
      title: 'Co-hosted Meetup Dir',
      updated_at: '2026-12-01T00:00:00Z',
      feeds: [
        {
          id: 'aws-ug-davao',
          title: 'AWS User Group Davao',
          description: '',
          feedUrl: 'https://lintas.example/aws-ug.atom',
          host: 'lintas.example',
          tags: [],
          role: 'converter',
          sourcePlatform: 'Meetup',
          isSample: false
        },
        {
          id: 'aws-sbg-upmin',
          title: 'AWS SBG UP Mindanao',
          description: '',
          feedUrl: 'https://lintas.example/aws-sbg.atom',
          host: 'lintas.example',
          tags: [],
          role: 'converter',
          sourcePlatform: 'Meetup',
          isSample: false
        }
      ]
    };

    const { transport } = createMockTransport({
      'https://dir.example/manifest.json': () => ({
        status: 200,
        headers: { 'content-type': 'application/json' },
        text: JSON.stringify(manifest)
      }),
      'https://lintas.example/aws-ug.atom': () => ({
        status: 200,
        headers: { 'content-type': 'application/atom+xml' },
        text: makeFeedXml('https://lintas.example/aws-ug.atom', 'AWS User Group Davao', [
          {
            event: awsUgEvent,
            docUrl: 'https://lintas.example/events/317822242.json'
          }
        ])
      }),
      'https://lintas.example/events/317822242.json': () => ({
        status: 200,
        headers: { 'content-type': MEDIA_TYPE },
        text: JSON.stringify(awsUgEvent)
      }),
      'https://lintas.example/aws-sbg.atom': () => ({
        status: 200,
        headers: { 'content-type': 'application/atom+xml' },
        text: makeFeedXml('https://lintas.example/aws-sbg.atom', 'AWS SBG UP Mindanao', [
          {
            event: awsSbgEvent,
            docUrl: 'https://lintas.example/events/317822173.json'
          }
        ])
      }),
      'https://lintas.example/events/317822173.json': () => ({
        status: 200,
        headers: { 'content-type': MEDIA_TYPE },
        text: JSON.stringify(awsSbgEvent)
      })
    });

    const service = createDiscoverService({
      retrieval: createRetrievalService({ transport }),
      origin: 'https://tapok.example',
      directoryUrl: 'https://dir.example/manifest.json',
      transport
    });

    const result = await service.discover();
    expect(result.events).toHaveLength(2);
    expect(result.events.map((e) => e.eventId).sort()).toEqual([
      'urn:lintas:meetup:event:317822173',
      'urn:lintas:meetup:event:317822242'
    ]);
    expect(result.events.every((e) => e.alsoInFeedTitles.length === 0)).toBe(true);
  });

  it('survives partial upstream feed failures and records per-feed status', async () => {
    const manifest: DirectoryManifestV1 = {
      version: 1,
      title: 'Partial Dir',
      updated_at: '2027-04-01T00:00:00Z',
      feeds: [
        {
          id: 'good-feed',
          title: 'Good Feed',
          description: '',
          feedUrl: 'https://good.example/events.atom',
          host: 'good.example',
          tags: [],
          role: 'publisher',
          isSample: false
        },
        {
          id: 'bad-feed',
          title: 'Bad Feed',
          description: '',
          feedUrl: 'https://bad.example/events.atom',
          host: 'bad.example',
          tags: [],
          role: 'converter',
          sourcePlatform: 'Meetup',
          isSample: false
        }
      ]
    };

    const goodEvent = makeEvent({ id: 'urn:example:good', title: 'Working Event' });
    const { transport } = createMockTransport({
      'https://dir.example/manifest.json': () => ({
        status: 200,
        headers: { 'content-type': 'application/json' },
        text: JSON.stringify(manifest)
      }),
      'https://good.example/events.atom': () => ({
        status: 200,
        headers: { 'content-type': 'application/atom+xml' },
        text: makeFeedXml('https://good.example/events.atom', 'Good Feed', [
          { event: goodEvent, docUrl: 'https://good.example/events/good.json' }
        ])
      }),
      'https://good.example/events/good.json': () => ({
        status: 200,
        headers: { 'content-type': MEDIA_TYPE },
        text: JSON.stringify(goodEvent)
      }),
      'https://bad.example/events.atom': () => ({
        status: 502,
        headers: { 'content-type': 'text/plain' },
        text: 'Bad Gateway'
      })
    });

    const service = createDiscoverService({
      retrieval: createRetrievalService({ transport }),
      origin: 'https://tapok.example',
      directoryUrl: 'https://dir.example/manifest.json',
      transport
    });

    const result = await service.discover();
    expect(result.events).toHaveLength(1);
    expect(result.feeds).toHaveLength(2);
    expect(result.feeds.find((f) => f.feedId === 'good-feed')).toMatchObject({
      outcome: 'ok',
      eventCount: 1
    });
    const badStatus = result.feeds.find((f) => f.feedId === 'bad-feed');
    expect(badStatus?.outcome).toBe('failed');
    expect(badStatus?.eventCount).toBe(0);
    expect(badStatus?.error).toBeTruthy();
  });

  it('uses stale-while-error fallback when upstream manifest fails after warm cache', async () => {
    let clockMs = Date.parse('2027-04-01T12:00:00Z');
    let manifestUp = true;
    const manifest: DirectoryManifestV1 = {
      version: 1,
      title: 'Remote Dir',
      updated_at: '2027-04-01T00:00:00Z',
      feeds: [
        {
          id: 'feed-a',
          title: 'Feed A',
          description: '',
          feedUrl: 'https://feed-a.example/events.atom',
          host: 'feed-a.example',
          tags: [],
          role: 'publisher',
          isSample: false
        }
      ]
    };

    const event = makeEvent({ id: 'urn:example:ev-stale', title: 'Stale Safe Event' });
    const { transport } = createMockTransport({
      'https://dir.example/manifest.json': () => {
        if (!manifestUp) {
          return { status: 503, headers: { 'content-type': 'text/plain' }, text: 'Down' };
        }
        return {
          status: 200,
          headers: { 'content-type': 'application/json' },
          text: JSON.stringify(manifest)
        };
      },
      'https://feed-a.example/events.atom': () => ({
        status: 200,
        headers: { 'content-type': 'application/atom+xml' },
        text: makeFeedXml('https://feed-a.example/events.atom', 'Feed A', [
          { event, docUrl: 'https://feed-a.example/events/s.json' }
        ])
      }),
      'https://feed-a.example/events/s.json': () => ({
        status: 200,
        headers: { 'content-type': MEDIA_TYPE },
        text: JSON.stringify(event)
      })
    });

    const service = createDiscoverService({
      retrieval: createRetrievalService({ transport }),
      origin: 'https://tapok.example',
      directoryUrl: 'https://dir.example/manifest.json',
      transport,
      cacheTtlMs: 1000,
      now: () => new Date(clockMs)
    });

    const first = await service.discover();
    expect(first.cached).toBe(false);
    expect(first.events[0].resolved.event.title).toBe('Stale Safe Event');

    manifestUp = false;
    clockMs += 5000;
    const second = await service.discover();
    expect(second.cached).toBe(true);
    expect(second.events).toHaveLength(1);
    expect(second.events[0].resolved.event.title).toBe('Stale Safe Event');
  });

  it('falls back to built-in manifest when remote manifest fails or is SSRF-blocked on cold start', async () => {
    const fetchFeed = vi.fn<RetrievalService['fetchFeed']>().mockResolvedValue({
      outcome: 'failed',
      status: 404,
      code: 'http_error',
      message: 'not mocked',
      retrievedAt: '2027-04-01T00:00:00Z'
    });
    const retrieval: RetrievalService = {
      inspect: vi.fn(),
      refresh: vi.fn(),
      fetchFeed
    };

    const service = createDiscoverService({
      retrieval,
      origin: 'https://tapok.example',
      directoryUrl: 'http://127.0.0.1/secret-manifest.json',
      allowPrivateIps: false
    });

    const result = await service.discover();
    expect(result.manifestTitle).toBe('Davao Tech Communities');
    expect(result.feeds.every((f) => f.isSample)).toBe(true);
  });

  it('rate-limits GET /api/discover?refresh=1 while allowing normal GET /api/discover', async () => {
    const discover = vi.fn(async (opts?: { force?: boolean }) => ({
      manifestTitle: 'Dir',
      manifestUpdatedAt: '2027-04-01T00:00:00Z',
      fetchedAt: '2027-04-01T00:00:00Z',
      cached: !opts?.force,
      events: [],
      feeds: []
    }));

    const app = createApp({
      discover: { discover },
      rateLimitMaxRequests: 1,
      rateLimitWindowMs: 60_000
    });

    const r1 = await app.request('https://tapok.example/api/discover');
    expect(r1.status).toBe(200);
    const r2 = await app.request('https://tapok.example/api/discover');
    expect(r2.status).toBe(200);

    const refresh1 = await app.request('https://tapok.example/api/discover?refresh=1');
    expect(refresh1.status).toBe(200);
    expect(discover).toHaveBeenLastCalledWith({ force: true });

    const refresh2 = await app.request('https://tapok.example/api/discover?refresh=1');
    expect(refresh2.status).toBe(429);
    expect(refresh2.headers.get('retry-after')).toBeTruthy();
  });
});
