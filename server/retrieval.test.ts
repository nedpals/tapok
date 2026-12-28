import { describe, expect, it } from 'vitest';
import { MEDIA_TYPE, validate } from '@openajang/core';
import type { OpenAjangEvent } from '@openajang/core';
import type { Transport, TransportRequest, TransportResponse } from '@openajang/resolver/node';
import type {
  FeedFetchResponse,
  InspectResponse,
  ParsedAtomFeed
} from '../shared/contracts.js';
import { createApp } from './app.js';
import { DEMO_EVENT_DEFINITIONS, INDIE_MAKERS_EVENT_DEFINITIONS } from './demo.js';
import { createRetrievalService, refineInferredFeedRole } from './retrieval.js';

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

function makeSampleEvent(overrides: Partial<OpenAjangEvent> = {}): OpenAjangEvent {
  return {
    openajang: '0.1',
    type: 'event',
    id: 'urn:example:davao-js-2027',
    url: 'https://davaojs.example/events/meetup-2027/',
    title: 'DavaoJS Meetup 2027',
    summary: 'Monthly JavaScript gathering.',
    status: 'scheduled',
    starts_at: '2027-05-15T18:00:00+08:00',
    time_zone: 'Asia/Manila',
    location: {
      type: 'physical',
      physical: {
        status: 'confirmed',
        name: 'Coffee Spot',
        address: {
          locality: 'Davao City',
          country: 'PH'
        }
      }
    },
    organizer: {
      name: 'DavaoJS'
    },
    updated_at: '2027-04-01T10:00:00Z',
    ...overrides
  };
}

async function postJson<T>(
  app: ReturnType<typeof createApp>,
  path: string,
  body: unknown,
  headers: Record<string, string> = {}
): Promise<{ status: number; data: T }> {
  const res = await app.request(`https://tapok.example${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

describe('Tapok retrieval proxy (Module 1)', () => {
  it('returns health check status', async () => {
    const app = createApp();
    const res = await app.request('https://tapok.example/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, service: 'tapok' });
  });

  describe('inspect', () => {
    it('inspects a direct valid OpenAjang JSON document', async () => {
      const event = makeSampleEvent();
      const { transport } = createMockTransport({
        'https://davaojs.example/events/meetup-2027/event.openajang.json': () => ({
          status: 200,
          headers: {
            'content-type': `${MEDIA_TYPE}; charset=utf-8`,
            etag: '"v1"',
            'last-modified': 'Thu, 01 Apr 2027 10:00:00 GMT'
          },
          text: JSON.stringify(event)
        })
      });

      const app = createApp({ transport });
      const { status, data } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://davaojs.example/events/meetup-2027/event.openajang.json'
      });

      expect(status).toBe(200);
      expect(data.kind).toBe('event');
      if (data.kind === 'event') {
        expect(data.resolved.event.title).toBe('DavaoJS Meetup 2027');
        expect(data.resolved.provenance.viaDiscovery).toBe(false);
        expect(data.resolved.provenance.validators.etag).toBe('"v1"');
        expect(data.discoveredFeeds).toEqual([]);
      }
    });

    it('rejects an invalid direct OpenAjang JSON document', async () => {
      const { transport } = createMockTransport({
        'https://davaojs.example/bad.openajang.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE },
          text: JSON.stringify({ openajang: '0.1', type: 'event' })
        })
      });

      const app = createApp({ transport });
      const { data } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://davaojs.example/bad.openajang.json'
      });

      expect(data.kind).toBe('unsupported');
      if (data.kind === 'unsupported') {
        expect(data.code).toBe('invalid_document');
        expect(data.diagnostics?.length).toBeGreaterThan(0);
      }
    });

    it('discovers both OpenAjang event and Atom feed links from an HTML event page', async () => {
      const event = makeSampleEvent();
      const { transport } = createMockTransport({
        'https://davaojs.example/events/meetup-2027/': () => ({
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
          text: `<!doctype html><html><head>
            <link rel="alternate" type="${MEDIA_TYPE}" href="event.openajang.json">
            <link rel="alternate" type="application/atom+xml" href="/events.atom" title="DavaoJS Events">
            <template><link rel="alternate" type="application/atom+xml" href="/fake.atom"></template>
            <!-- <link rel="alternate" type="application/atom+xml" href="/commented.atom"> -->
          </head><body></body></html>`
        }),
        'https://davaojs.example/events/meetup-2027/event.openajang.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE },
          text: JSON.stringify(event)
        })
      });

      const app = createApp({ transport });
      const { data } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://davaojs.example/events/meetup-2027/'
      });

      expect(data.kind).toBe('event');
      if (data.kind === 'event') {
        expect(data.resolved.provenance.viaDiscovery).toBe(true);
        expect(data.resolved.event.id).toBe(event.id);
        expect(data.discoveredFeeds).toEqual([
          { url: 'https://davaojs.example/events.atom', title: 'DavaoJS Events' }
        ]);
      }
    });

    it('does NOT fall back to Atom feed when an advertised OpenAjang document is invalid', async () => {
      const { transport } = createMockTransport({
        'https://davaojs.example/events/broken/': () => ({
          status: 200,
          headers: { 'content-type': 'text/html' },
          text: `<!doctype html><html><head>
            <link rel="alternate" type="${MEDIA_TYPE}" href="/events/broken/event.openajang.json">
            <link rel="alternate" type="application/atom+xml" href="/events.atom">
          </head><body></body></html>`
        }),
        'https://davaojs.example/events/broken/event.openajang.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE },
          text: JSON.stringify({ openajang: '0.1', title: 'Missing required fields' })
        }),
        'https://davaojs.example/events.atom': () => ({
          status: 200,
          headers: { 'content-type': 'application/atom+xml' },
          text: `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
            <id>https://davaojs.example/events.atom</id>
            <title>Should Not Be Used</title>
            <updated>2027-04-01T10:00:00Z</updated>
          </feed>`
        })
      });

      const app = createApp({ transport });
      const { data } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://davaojs.example/events/broken/'
      });

      expect(data.kind).toBe('unsupported');
      if (data.kind === 'unsupported') {
        expect(data.code).toBe('invalid_document');
      }
    });

    it('falls back to discovered Atom feed on a homepage with no OpenAjang event link', async () => {
      const { transport } = createMockTransport({
        'https://davaojs.example/': () => ({
          status: 200,
          headers: { 'content-type': 'text/html' },
          text: `<!doctype html><html><head>
            <title>DavaoJS</title>
            <link rel="alternate" type="application/atom+xml" href="/events.atom" title="DavaoJS Events">
          </head><body><h1>Welcome</h1></body></html>`
        }),
        'https://davaojs.example/events.atom': () => ({
          status: 200,
          headers: { 'content-type': 'application/atom+xml', etag: '"feed-1"' },
          text: `<?xml version="1.0" encoding="utf-8"?>
          <feed xmlns="http://www.w3.org/2005/Atom">
            <id>https://davaojs.example/events.atom</id>
            <title>DavaoJS Events</title>
            <updated>2027-04-01T10:00:00Z</updated>
            <author><name>DavaoJS</name></author>
            <link rel="self" href="https://davaojs.example/events.atom" />
            <link rel="alternate" type="text/html" href="https://davaojs.example/" />
            <entry>
              <id>urn:example:davao-js-2027</id>
              <title>DavaoJS Meetup 2027</title>
              <summary>May 15 in Davao City</summary>
              <updated>2027-04-01T10:00:00Z</updated>
              <link rel="alternate" type="text/html" href="/events/meetup-2027/" />
              <link rel="alternate" type="${MEDIA_TYPE}" href="/events/meetup-2027/event.openajang.json" />
            </entry>
          </feed>`
        })
      });

      const app = createApp({ transport });
      const { data } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://davaojs.example/'
      });

      expect(data.kind).toBe('feed');
      if (data.kind === 'feed') {
        expect(data.feed.title).toBe('DavaoJS Events');
        expect(data.feed.inferredRole).toBe('publisher');
        expect(data.validators.etag).toBe('"feed-1"');
        expect(data.feed.entries).toHaveLength(1);
        expect(data.feed.entries[0].documentUrl).toBe(
          'https://davaojs.example/events/meetup-2027/event.openajang.json'
        );
      }
    });
  });

  describe('refresh & feed conditional requests', () => {
    it('handles 304 Not Modified, 200 updated, 404, 410, and invalid 200 JSON', async () => {
      const updatedEvent = makeSampleEvent({ title: 'DavaoJS Meetup 2027 (Updated)' });
      const { transport } = createMockTransport({
        'https://davaojs.example/e-304.json': (req) => ({
          status: req.headers['If-None-Match'] === '"v1"' ? 304 : 200,
          headers: { etag: '"v1"', 'content-type': MEDIA_TYPE },
          text: ''
        }),
        'https://davaojs.example/e-200.json': () => ({
          status: 200,
          headers: { etag: '"v2"', 'content-type': MEDIA_TYPE },
          text: JSON.stringify(updatedEvent)
        }),
        'https://davaojs.example/e-404.json': () => ({
          status: 404,
          headers: { 'content-type': 'text/plain' },
          text: 'Not found'
        }),
        'https://davaojs.example/e-410.json': () => ({
          status: 410,
          headers: { 'content-type': 'text/plain' },
          text: 'Gone'
        }),
        'https://davaojs.example/e-bad.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE },
          text: '{ not valid json'
        })
      });

      const service = createRetrievalService({ transport });

      const r304 = await service.refresh('https://davaojs.example/e-304.json', { etag: '"v1"' });
      expect(r304.outcome).toBe('unchanged');
      expect(r304.status).toBe(304);

      const r200 = await service.refresh('https://davaojs.example/e-200.json', { etag: '"v1"' });
      expect(r200.outcome).toBe('updated');
      if (r200.outcome === 'updated') {
        expect(r200.event.title).toBe('DavaoJS Meetup 2027 (Updated)');
        expect(r200.provenance.validators.etag).toBe('"v2"');
      }

      const r404 = await service.refresh('https://davaojs.example/e-404.json');
      expect(r404.outcome).toBe('not_found');

      const r410 = await service.refresh('https://davaojs.example/e-410.json');
      expect(r410.outcome).toBe('gone');

      const rBad = await service.refresh('https://davaojs.example/e-bad.json');
      expect(rBad.outcome).toBe('failed');
      if (rBad.outcome === 'failed') {
        expect(rBad.reason).toBe('invalid-document');
      }
    });

    it('supports conditional 304 feed refresh', async () => {
      const { transport } = createMockTransport({
        'https://davaojs.example/events.atom': (req) => ({
          status: req.headers['If-None-Match'] === '"etag-42"' ? 304 : 200,
          headers: { etag: '"etag-42"', 'content-type': 'application/atom+xml' },
          text: ''
        })
      });

      const service = createRetrievalService({ transport });
      const res = await service.fetchFeed('https://davaojs.example/events.atom', {
        etag: '"etag-42"'
      });
      expect(res.outcome).toBe('unchanged');
      if (res.outcome === 'unchanged') {
        expect(res.validators.etag).toBe('"etag-42"');
      }
    });
  });

  describe('demo redirect boundary', () => {
    it('blocks redirects out of /demo/ to private IP destinations', async () => {
      const service = createRetrievalService({
        transport: {
          async request() {
            throw new Error('Should not invoke external transport');
          }
        },
        demoBaseOrigin: 'https://tapok.example',
        demoHandler: async () =>
          new Response(null, {
            status: 302,
            headers: { location: 'http://127.0.0.1:9000/secret.json' }
          })
      });

      const res = await service.inspect('https://tapok.example/demo/redirect.json');
      expect(res.kind).toBe('unsupported');
      if (res.kind === 'unsupported') {
        expect(res.code).toBe('security_blocked');
      }
    });
  });

  describe('built-in /demo/ publisher', () => {
    it('serves valid OpenAjang 0.1 documents with ETag/304 support and resolves end-to-end', async () => {
      const app = createApp();

      for (const def of DEMO_EVENT_DEFINITIONS) {
        const jsonRes = await app.request(
          `https://tapok.example/demo/events/${def.slug}/event.openajang.json`
        );
        expect(jsonRes.status).toBe(200);
        expect(jsonRes.headers.get('content-type')).toContain(MEDIA_TYPE);
        const etag = jsonRes.headers.get('etag');
        expect(etag).toBeTruthy();

        const body = await jsonRes.json();
        // Throws if invalid; proves every demo document passes strict @openajang/core validation.
        const validated = validate(body);
        expect(validated.openajang).toBe('0.1');

        const condRes = await app.request(
          `https://tapok.example/demo/events/${def.slug}/event.openajang.json`,
          { headers: { 'If-None-Match': etag! } }
        );
        expect(condRes.status).toBe(304);
      }

      // Inspect the demo Atom feed through POST /api/inspect (in-process demoHandler).
      const { data: feedInspect } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://tapok.example/demo/events.atom'
      });
      expect(feedInspect.kind).toBe('feed');
      if (feedInspect.kind === 'feed') {
        expect(feedInspect.feed.inferredRole).toBe('publisher');
        expect(feedInspect.feed.entries).toHaveLength(3);
      }

      // Inspect a demo HTML event page and verify both event and feed are discovered.
      const { data: eventInspect } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://tapok.example/demo/events/davao-build-night-2027/'
      });
      expect(eventInspect.kind).toBe('event');
      if (eventInspect.kind === 'event') {
        expect(eventInspect.resolved.event.title).toBe('Davao Build Night 2027');
        expect(eventInspect.discoveredFeeds[0]?.url).toBe('https://tapok.example/demo/events.atom');
      }

      // Demo Atom feed supports 304 conditional refresh.
      const rawFeed = await app.request('https://tapok.example/demo/events.atom');
      const feedEtag = rawFeed.headers.get('etag');
      expect(feedEtag).toBeTruthy();
      const condFeed = await app.request('https://tapok.example/demo/events.atom', {
        headers: { 'If-None-Match': feedEtag! }
      });
      expect(condFeed.status).toBe(304);
    });

    it('serves /demo/indie-makers.atom with 2 valid OpenAjang 0.1 events and ETag/304 support', async () => {
      const app = createApp();

      for (const def of INDIE_MAKERS_EVENT_DEFINITIONS) {
        const jsonRes = await app.request(
          `https://tapok.example/demo/events/${def.slug}/event.openajang.json`
        );
        expect(jsonRes.status).toBe(200);
        expect(jsonRes.headers.get('content-type')).toContain(MEDIA_TYPE);
        const etag = jsonRes.headers.get('etag');
        expect(etag).toBeTruthy();
        expect(jsonRes.headers.get('last-modified')).toBeTruthy();

        const body = await jsonRes.json();
        const validated = validate(body);
        expect(validated.openajang).toBe('0.1');

        const condRes = await app.request(
          `https://tapok.example/demo/events/${def.slug}/event.openajang.json`,
          { headers: { 'If-None-Match': etag! } }
        );
        expect(condRes.status).toBe(304);
      }

      const { data: feedInspect } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://tapok.example/demo/indie-makers.atom'
      });
      expect(feedInspect.kind).toBe('feed');
      if (feedInspect.kind === 'feed') {
        expect(feedInspect.feed.title).toBe('Davao Indie Makers Demo');
        expect(feedInspect.feed.inferredRole).toBe('publisher');
        expect(feedInspect.feed.entries).toHaveLength(2);
      }

      const { data: eventInspect } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://tapok.example/demo/events/weekend-ship-club-2027/'
      });
      expect(eventInspect.kind).toBe('event');
      if (eventInspect.kind === 'event') {
        expect(eventInspect.resolved.event.title).toBe('Weekend Ship Club Davao');
        expect(eventInspect.discoveredFeeds[0]?.url).toBe('https://tapok.example/demo/indie-makers.atom');
      }

      const { data: virtualInspect } = await postJson<InspectResponse>(app, '/api/inspect', {
        url: 'https://tapok.example/demo/events/open-source-show-and-tell-2027/'
      });
      expect(virtualInspect.kind).toBe('event');
      if (virtualInspect.kind === 'event') {
        expect(virtualInspect.resolved.event.title).toBe('Open Source Show and Tell');
        expect(virtualInspect.discoveredFeeds[0]?.url).toBe('https://tapok.example/demo/indie-makers.atom');
      }

      const rawFeed = await app.request('https://tapok.example/demo/indie-makers.atom');
      const feedEtag = rawFeed.headers.get('etag');
      expect(feedEtag).toBeTruthy();
      expect(rawFeed.headers.get('last-modified')).toBeTruthy();
      const condFeed = await app.request('https://tapok.example/demo/indie-makers.atom', {
        headers: { 'If-None-Match': feedEtag! }
      });
      expect(condFeed.status).toBe(304);
    });

    it('serves SVG cover posters with 200/404 and validates rich OpenAjang 0.1 fields across all 5 demo events', async () => {
      const app = createApp();
      const expectedPosters = [
        { slug: 'davao-build-night-2027', width: 720, height: 720 },
        { slug: 'weekend-ship-club-2027', width: 720, height: 720 },
        { slug: 'open-source-show-and-tell-2027', width: 720, height: 720 }
      ];

      for (const poster of expectedPosters) {
        const res = await app.request(`https://tapok.example/demo/posters/${poster.slug}.svg`);
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('image/svg+xml');
        expect(res.headers.get('cache-control')).toContain('max-age=3600');
        const svg = await res.text();
        expect(svg).toContain('<svg');
        expect(svg).toContain(`width="${poster.width}" height="${poster.height}"`);
        expect(svg).toContain(`viewBox="0 0 ${poster.width} ${poster.height}"`);
        expect(svg).not.toMatch(/<text\b/i);
      }

      const missing = await app.request('https://tapok.example/demo/posters/unknown.svg');
      expect(missing.status).toBe(404);

      const allDefs = [...DEMO_EVENT_DEFINITIONS, ...INDIE_MAKERS_EVENT_DEFINITIONS];
      expect(allDefs).toHaveLength(5);

      const eventsBySlug = new Map<string, OpenAjangEvent>();
      for (const def of allDefs) {
        const res = await app.request(
          `https://tapok.example/demo/events/${def.slug}/event.openajang.json`
        );
        expect(res.status).toBe(200);
        const parsed = validate(await res.json());
        eventsBySlug.set(def.slug, parsed);
      }

      const buildNight = eventsBySlug.get('davao-build-night-2027')!;
      expect(buildNight.image?.url).toBe(
        'https://tapok.example/demo/posters/davao-build-night-2027.svg'
      );
      expect(buildNight.image?.width).toBe(720);
      expect(buildNight.image?.height).toBe(720);
      expect(buildNight.series?.title).toBe('Davao Build Night');
      expect(buildNight.same_as).toEqual(['https://lu.ma/example-davao-build-night']);
      expect(buildNight.registration?.opens_at).toBe('2027-02-15T09:00:00+08:00');
      expect(buildNight.registration?.closes_at).toBe('2027-03-18T17:00:00+08:00');
      expect(buildNight.tickets?.[1]?.sales_end).toBe('2027-03-17T23:59:00+08:00');
      expect(buildNight.location.physical?.url).toBe('https://coworking.example.org/davao');
      expect(buildNight.organizer?.email).toBe('hello@davaoopenweb.example.org');

      const shipClub = eventsBySlug.get('weekend-ship-club-2027')!;
      expect(shipClub.image?.url).toBe(
        'https://tapok.example/demo/posters/weekend-ship-club-2027.svg'
      );
      expect(shipClub.image?.width).toBe(720);
      expect(shipClub.image?.height).toBe(720);
      expect(shipClub.series?.title).toBe('Weekend Ship Club');
      expect(shipClub.location.physical?.url).toBe('https://kapehan.example.org/barrio');
      expect(shipClub.organizer?.email).toBe('makers@davaoindie.example.org');

      const showAndTell = eventsBySlug.get('open-source-show-and-tell-2027')!;
      expect(showAndTell.image?.url).toBe(
        'https://tapok.example/demo/posters/open-source-show-and-tell-2027.svg'
      );
      expect(showAndTell.image?.width).toBe(720);
      expect(showAndTell.image?.height).toBe(720);

      const mindanao = eventsBySlug.get('mindanao-open-web-2027')!;
      expect(mindanao.image).toBeUndefined();
      expect(mindanao.publisher?.name).toBe('Mindanao Civic Tech Collective');

      const hackDay = eventsBySlug.get('davao-hack-day-2027')!;
      expect(hackDay.image).toBeUndefined();
    });
  });

  describe('rate limiting', () => {
    it('returns 429 when per-IP limit is exceeded', async () => {
      const { transport } = createMockTransport({});
      const app = createApp({
        transport,
        rateLimitMaxRequests: 2,
        rateLimitWindowMs: 60_000
      });

      const h = { 'x-forwarded-for': '203.0.113.10' };
      const r1 = await postJson(app, '/api/inspect', { url: 'http://127.0.0.1/' }, h);
      const r2 = await postJson(app, '/api/inspect', { url: 'http://127.0.0.1/' }, h);
      const r3 = await postJson(app, '/api/inspect', { url: 'http://127.0.0.1/' }, h);

      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(r3.status).toBe(429);
    });
  });

  describe('batch feed-entry hydration', () => {
    it('hydrates entries server-side, skips unchanged knownEntries, flags id_mismatch and ambiguous links, and preserves backwards compat', async () => {
      const validEvent = makeSampleEvent({
        id: 'urn:example:ev-valid',
        title: 'Hydrated Valid Event',
        url: 'https://davaojs.example/events/valid/'
      });
      const unchangedEvent = makeSampleEvent({
        id: 'urn:example:ev-unchanged',
        title: 'Unchanged Event',
        url: 'https://davaojs.example/events/unchanged/'
      });
      const wrongIdEvent = makeSampleEvent({
        id: 'urn:example:ev-wrong-actual',
        title: 'Mismatched Event',
        url: 'https://davaojs.example/events/mismatch/'
      });

      const atomXml = `<?xml version="1.0" encoding="utf-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <id>https://davaojs.example/events.atom</id>
        <title>DavaoJS Batch Feed</title>
        <updated>2027-04-02T10:00:00Z</updated>
        <entry>
          <id>urn:example:ev-valid</id>
          <title>Hydrated Valid Event</title>
          <updated>2027-04-02T10:00:00Z</updated>
          <link rel="alternate" type="${MEDIA_TYPE}" href="https://davaojs.example/events/valid/event.openajang.json" />
        </entry>
        <entry>
          <id>urn:example:ev-unchanged</id>
          <title>Unchanged Event</title>
          <updated>2027-04-01T10:00:00Z</updated>
          <link rel="alternate" type="${MEDIA_TYPE}" href="https://davaojs.example/events/unchanged/event.openajang.json" />
        </entry>
        <entry>
          <id>urn:example:ev-mismatch-expected</id>
          <title>Mismatch Entry</title>
          <updated>2027-04-02T09:00:00Z</updated>
          <link rel="alternate" type="${MEDIA_TYPE}" href="https://davaojs.example/events/mismatch/event.openajang.json" />
        </entry>
        <entry>
          <id>urn:example:ev-ambiguous</id>
          <title>Ambiguous Entry</title>
          <updated>2027-04-02T08:00:00Z</updated>
          <link rel="alternate" type="${MEDIA_TYPE}" href="https://davaojs.example/events/a.json" />
          <link rel="alternate" type="${MEDIA_TYPE}" href="https://davaojs.example/events/b.json" />
        </entry>
      </feed>`;

      const { transport, requests } = createMockTransport({
        'https://davaojs.example/events.atom': () => ({
          status: 200,
          headers: { 'content-type': 'application/atom+xml', etag: '"feed-batch-1"' },
          text: atomXml
        }),
        'https://davaojs.example/events/valid/event.openajang.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE, etag: '"v1"' },
          text: JSON.stringify(validEvent)
        }),
        'https://davaojs.example/events/unchanged/event.openajang.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE },
          text: JSON.stringify(unchangedEvent)
        }),
        'https://davaojs.example/events/mismatch/event.openajang.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE },
          text: JSON.stringify(wrongIdEvent)
        })
      });

      const app = createApp({ transport });

      // Backwards compatible: omit resolveEntries -> no hydratedEntries returned.
      const compat = await postJson<FeedFetchResponse>(app, '/api/feed', {
        url: 'https://davaojs.example/events.atom'
      });
      expect(compat.status).toBe(200);
      expect(compat.data.outcome).toBe('updated');
      if (compat.data.outcome === 'updated') {
        expect(compat.data.hydratedEntries).toBeUndefined();
      }
      expect(requests).toHaveLength(1);

      requests.length = 0;

      // Batch hydration enabled with one unchanged entry.
      const batch = await postJson<FeedFetchResponse>(app, '/api/feed', {
        url: 'https://davaojs.example/events.atom',
        resolveEntries: true,
        knownEntries: {
          'urn:example:ev-unchanged': {
            updated: '2027-04-01T10:00:00Z',
            documentUrl: 'https://davaojs.example/events/unchanged/event.openajang.json'
          }
        }
      });

      expect(batch.status).toBe(200);
      expect(batch.data.outcome).toBe('updated');
      if (batch.data.outcome === 'updated') {
        const hydrated = batch.data.hydratedEntries;
        expect(hydrated).toBeDefined();
        expect(hydrated?.['urn:example:ev-valid']?.outcome).toBe('resolved');
        expect(hydrated?.['urn:example:ev-valid']?.resolved?.event.title).toBe('Hydrated Valid Event');
        expect(hydrated?.['urn:example:ev-unchanged']?.outcome).toBe('unchanged');
        expect(hydrated?.['urn:example:ev-mismatch-expected']?.outcome).toBe('id_mismatch');
        expect(hydrated?.['urn:example:ev-mismatch-expected']?.error).toContain('Event ID mismatch');
        expect(hydrated?.['urn:example:ev-ambiguous']?.outcome).toBe('error');
        expect(hydrated?.['urn:example:ev-ambiguous']?.error).toMatch(/more than one|multiple|ambiguous/i);
      }

      // The unchanged entry URL must NOT have been fetched.
      const fetchedUrls = requests.map((r) => r.url.toString());
      expect(fetchedUrls).not.toContain(
        'https://davaojs.example/events/unchanged/event.openajang.json'
      );
    });
  });

  describe('CORS headers and OPTIONS preflight', () => {
    it('adds CORS headers on /api/* responses and handles OPTIONS with 204 before rate limiting', async () => {
      const { transport } = createMockTransport({});
      const app = createApp({
        transport,
        rateLimitMaxRequests: 1,
        rateLimitWindowMs: 60_000
      });

      const preflight = await app.request('https://tapok.example/api/feed', {
        method: 'OPTIONS',
        headers: { 'x-forwarded-for': '203.0.113.99' }
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get('access-control-allow-origin')).toBe('*');
      expect(preflight.headers.get('access-control-allow-methods')).toContain('OPTIONS');
      expect(preflight.headers.get('access-control-allow-headers')).toContain('Content-Type');
      expect(preflight.headers.get('access-control-max-age')).toBe('86400');

      const health = await app.request('https://tapok.example/api/health');
      expect(health.status).toBe(200);
      expect(health.headers.get('access-control-allow-origin')).toBe('*');

      const inspectRes = await app.request('https://tapok.example/api/inspect', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '203.0.113.99'
        },
        body: JSON.stringify({ url: 'http://127.0.0.1/' })
      });
      expect(inspectRes.status).toBe(200);
      expect(inspectRes.headers.get('access-control-allow-origin')).toBe('*');

      // Second POST hits rate limit, still carries CORS header.
      const limited = await app.request('https://tapok.example/api/feed', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '203.0.113.99'
        },
        body: JSON.stringify({ url: 'https://davaojs.example/events.atom' })
      });
      expect(limited.status).toBe(429);
      expect(limited.headers.get('access-control-allow-origin')).toBe('*');

      // OPTIONS after rate limit still returns 204.
      const preflightAfterLimit = await app.request('https://tapok.example/api/feed', {
        method: 'OPTIONS',
        headers: { 'x-forwarded-for': '203.0.113.99' }
      });
      expect(preflightAfterLimit.status).toBe(204);
    });
  });

  describe('demo redirect SSRF defenses and knownEntries unusable guard', () => {
    it('blocks /demo/ redirects to IPv4-mapped IPv6 and reserved IPs and downgrades allowPrivateIps on non-demo hops', async () => {
      const seenAllowPrivate: Array<{ url: string; allowPrivateIps: boolean }> = [];
      const baseTransport: Transport = {
        async request(req: TransportRequest): Promise<TransportResponse> {
          seenAllowPrivate.push({
            url: req.url.toString(),
            allowPrivateIps: req.allowPrivateIps
          });
          return {
            status: 200,
            headers: { 'content-type': 'application/atom+xml' },
            text: `<?xml version="1.0" encoding="utf-8"?>
              <feed xmlns="http://www.w3.org/2005/Atom">
                <id>https://public.example/events.atom</id>
                <title>Public Feed</title>
                <updated>2027-04-01T00:00:00Z</updated>
              </feed>`
          };
        }
      };

      const redirectMap: Record<string, string> = {
        '/demo/to-mapped.atom': 'http://[::ffff:127.0.0.1]/secret',
        '/demo/to-reserved.atom': 'http://192.0.2.1/secret',
        '/demo/to-public.atom': 'https://public.example/events.atom'
      };

      const service = createRetrievalService({
        transport: baseTransport,
        demoBaseOrigin: 'http://localhost:3000',
        demoHandler: async (req) => {
          const target = redirectMap[new URL(req.url).pathname];
          return new Response(null, { status: 302, headers: { location: target } });
        }
      });

      const mapped = await service.fetchFeed('http://localhost:3000/demo/to-mapped.atom');
      expect(mapped.outcome).toBe('failed');
      if (mapped.outcome === 'failed') expect(mapped.code).toBe('security_blocked');

      const reserved = await service.fetchFeed('http://localhost:3000/demo/to-reserved.atom');
      expect(reserved.outcome).toBe('failed');
      if (reserved.outcome === 'failed') expect(reserved.code).toBe('security_blocked');

      const pub = await service.fetchFeed('http://localhost:3000/demo/to-public.atom');
      expect(pub.outcome).toBe('updated');
      expect(seenAllowPrivate).toEqual([
        { url: 'https://public.example/events.atom', allowPrivateIps: false }
      ]);
    });

    it('does not short-circuit ambiguous or missing-link entries as unchanged via legacy knownEntries', async () => {
      const atomXml = `<?xml version="1.0" encoding="utf-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom">
          <id>https://davaojs.example/events.atom</id>
          <title>DavaoJS</title>
          <updated>2027-04-02T10:00:00Z</updated>
          <entry>
            <id>urn:example:ambiguous-known</id>
            <title>Ambiguous</title>
            <updated>2027-04-02T10:00:00Z</updated>
            <link rel="alternate" type="${MEDIA_TYPE}" href="https://davaojs.example/a.json" />
            <link rel="alternate" type="${MEDIA_TYPE}" href="https://davaojs.example/b.json" />
          </entry>
        </feed>`;

      const { transport } = createMockTransport({
        'https://davaojs.example/events.atom': () => ({
          status: 200,
          headers: { 'content-type': 'application/atom+xml' },
          text: atomXml
        })
      });

      const service = createRetrievalService({ transport });
      const res = await service.fetchFeed('https://davaojs.example/events.atom', undefined, {
        resolveEntries: true,
        knownEntries: {
          'urn:example:ambiguous-known': { updated: '2027-04-02T10:00:00Z' }
        }
      });

      expect(res.outcome).toBe('updated');
      if (res.outcome === 'updated') {
        expect(res.hydratedEntries?.['urn:example:ambiguous-known']?.outcome).toBe('error');
      }
    });
  });

  describe('feed role classification (refineInferredFeedRole)', () => {
    it('keeps native same-origin publisher feeds and built-in /demo/events.atom as publisher', async () => {
      const nativeEvent = makeSampleEvent({
        id: 'https://davaojs.example/events/meetup-2027/',
        url: 'https://davaojs.example/events/meetup-2027/'
      });
      const nativeAtom = `<?xml version="1.0" encoding="utf-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom">
          <id>https://davaojs.example/events.atom</id>
          <title>DavaoJS Events</title>
          <updated>2027-04-01T10:00:00Z</updated>
          <link rel="self" type="application/atom+xml" href="https://davaojs.example/events.atom" />
          <link rel="alternate" type="text/html" href="https://davaojs.example/" />
          <entry>
            <id>https://davaojs.example/events/meetup-2027/</id>
            <title>DavaoJS Meetup 2027</title>
            <updated>2027-04-01T10:00:00Z</updated>
            <link rel="alternate" type="text/html" href="https://davaojs.example/events/meetup-2027/" />
            <link rel="alternate" type="${MEDIA_TYPE}" href="https://davaojs.example/events/meetup-2027/event.openajang.json" />
          </entry>
        </feed>`;

      const { transport } = createMockTransport({
        'https://davaojs.example/events.atom': () => ({
          status: 200,
          headers: { 'content-type': 'application/atom+xml' },
          text: nativeAtom
        }),
        'https://davaojs.example/events/meetup-2027/event.openajang.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE },
          text: JSON.stringify(nativeEvent)
        })
      });

      const service = createRetrievalService({ transport });

      const inspected = await service.inspect('https://davaojs.example/events.atom');
      expect(inspected.kind).toBe('feed');
      if (inspected.kind === 'feed') {
        expect(inspected.feed.inferredRole).toBe('publisher');
      }

      const fetched = await service.fetchFeed('https://davaojs.example/events.atom');
      expect(fetched.outcome).toBe('updated');
      if (fetched.outcome === 'updated') {
        expect(fetched.feed.inferredRole).toBe('publisher');
      }

      const hydrated = await service.fetchFeed('https://davaojs.example/events.atom', undefined, {
        resolveEntries: true
      });
      expect(hydrated.outcome).toBe('updated');
      if (hydrated.outcome === 'updated') {
        expect(hydrated.feed.inferredRole).toBe('publisher');
        expect(hydrated.hydratedEntries?.[nativeEvent.id]?.outcome).toBe('resolved');
      }

      // Built-in /demo/events.atom stays publisher across inspect and fetchFeed (with hydration).
      const app = createApp();
      const { data: demoFeed } = await postJson<FeedFetchResponse>(app, '/api/feed', {
        url: 'https://tapok.example/demo/events.atom',
        resolveEntries: true
      });
      expect(demoFeed.outcome).toBe('updated');
      if (demoFeed.outcome === 'updated') {
        expect(demoFeed.feed.inferredRole).toBe('publisher');
      }
    });

    it('classifies bridge-style converter feeds with cross-origin alternateUrl or entry eventUrl as directory', async () => {
      const eventId = 'https://bridge.example/events/gdg-devfest-2027.openajang.json';
      const bridgedEvent = makeSampleEvent({
        id: eventId,
        url: 'https://gdg.community.dev/events/details/gdg-davao-devfest-2027/'
      });

      const makeBridgeAtom = (opts: { includeAlternate?: boolean; includeEntryHtml?: boolean }) => `<?xml version="1.0" encoding="utf-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom">
          <id>https://bridge.example/feeds/gdg-davao.atom</id>
          <title>GDG Davao</title>
          <updated>2027-04-01T10:00:00Z</updated>
          <link rel="self" type="application/atom+xml" href="https://bridge.example/feeds/gdg-davao.atom" />
          ${opts.includeAlternate ? '<link rel="alternate" type="text/html" href="https://gdg.community.dev/gdg-davao/" />' : ''}
          <entry>
            <id>${eventId}</id>
            <title>GDG Davao DevFest 2027</title>
            <updated>2027-04-01T10:00:00Z</updated>
            ${opts.includeEntryHtml ? '<link rel="alternate" type="text/html" href="https://gdg.community.dev/events/details/gdg-davao-devfest-2027/" />' : ''}
            <link rel="alternate" type="${MEDIA_TYPE}" href="${eventId}" />
          </entry>
        </feed>`;

      const cases: Array<{
        name: string;
        feedUrl: string;
        includeAlternate: boolean;
        includeEntryHtml: boolean;
        expectUnresolvedRole: 'publisher' | 'directory';
        expectHydratedRole: 'directory';
      }> = [
        {
          name: 'cross-origin alternateUrl and entry html link',
          feedUrl: 'https://bridge.example/feeds/both.atom',
          includeAlternate: true,
          includeEntryHtml: true,
          expectUnresolvedRole: 'directory',
          expectHydratedRole: 'directory'
        },
        {
          name: 'cross-origin alternateUrl only',
          feedUrl: 'https://bridge.example/feeds/alt-only.atom',
          includeAlternate: true,
          includeEntryHtml: false,
          expectUnresolvedRole: 'directory',
          expectHydratedRole: 'directory'
        },
        {
          name: 'cross-origin entry html link only',
          feedUrl: 'https://bridge.example/feeds/entry-html-only.atom',
          includeAlternate: false,
          includeEntryHtml: true,
          expectUnresolvedRole: 'directory',
          expectHydratedRole: 'directory'
        },
        {
          name: 'cross-origin hydrated event.url only',
          feedUrl: 'https://bridge.example/feeds/hydrated-only.atom',
          includeAlternate: false,
          includeEntryHtml: false,
          expectUnresolvedRole: 'publisher',
          expectHydratedRole: 'directory'
        }
      ];

      const routes: Record<string, RouteHandler> = {
        [eventId]: () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE },
          text: JSON.stringify(bridgedEvent)
        })
      };
      for (const c of cases) {
        routes[c.feedUrl] = () => ({
          status: 200,
          headers: { 'content-type': 'application/atom+xml' },
          text: makeBridgeAtom(c)
        });
      }

      const { transport } = createMockTransport(routes);
      const service = createRetrievalService({ transport });

      for (const c of cases) {
        const inspected = await service.inspect(c.feedUrl);
        expect(inspected.kind, c.name).toBe('feed');
        if (inspected.kind === 'feed') {
          expect(inspected.feed.inferredRole, `${c.name} inspect`).toBe(c.expectUnresolvedRole);
        }

        const fetched = await service.fetchFeed(c.feedUrl);
        expect(fetched.outcome, c.name).toBe('updated');
        if (fetched.outcome === 'updated') {
          expect(fetched.feed.inferredRole, `${c.name} fetchFeed`).toBe(c.expectUnresolvedRole);
        }

        const hydrated = await service.fetchFeed(c.feedUrl, undefined, { resolveEntries: true });
        expect(hydrated.outcome, c.name).toBe('updated');
        if (hydrated.outcome === 'updated') {
          expect(hydrated.feed.inferredRole, `${c.name} fetchFeed(resolveEntries)`).toBe(
            c.expectHydratedRole
          );
          expect(hydrated.hydratedEntries?.[eventId]?.outcome).toBe('resolved');
        }
      }
    });

    it('classifies an empty feed with same-origin selfUrl and cross-origin alternateUrl as directory', async () => {
      const feedUrl = 'https://bridge.example/feeds/empty-gdg.atom';
      const emptyAtom = `<?xml version="1.0" encoding="utf-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom">
          <id>${feedUrl}</id>
          <title>GDG Davao (Empty)</title>
          <updated>2027-04-01T10:00:00Z</updated>
          <link rel="self" type="application/atom+xml" href="${feedUrl}" />
          <link rel="alternate" type="text/html" href="https://gdg.community.dev/gdg-davao/" />
        </feed>`;

      const { transport } = createMockTransport({
        [feedUrl]: () => ({
          status: 200,
          headers: { 'content-type': 'application/atom+xml' },
          text: emptyAtom
        })
      });

      const service = createRetrievalService({ transport });

      const inspected = await service.inspect(feedUrl);
      expect(inspected.kind).toBe('feed');
      if (inspected.kind === 'feed') {
        expect(inspected.feed.entries).toHaveLength(0);
        expect(inspected.feed.inferredRole).toBe('directory');
      }

      const fetched = await service.fetchFeed(feedUrl);
      expect(fetched.outcome).toBe('updated');
      if (fetched.outcome === 'updated') {
        expect(fetched.feed.inferredRole).toBe('directory');
      }
    });

    it('leaves already-directory and unknown feeds unchanged and does not mutate input feeds', () => {
      const baseFeed: ParsedAtomFeed = {
        kind: 'atom',
        feedUrl: 'https://directory.example/events.atom',
        finalUrl: 'https://directory.example/events.atom',
        selfUrl: 'https://directory.example/events.atom',
        alternateUrl: 'https://directory.example/',
        inferredRole: 'directory',
        entries: [],
        totalEntries: 0,
        truncated: false,
        omittedEntries: 0,
        issues: []
      };

      const unknownFeed: ParsedAtomFeed = {
        ...baseFeed,
        selfUrl: undefined,
        alternateUrl: undefined,
        inferredRole: 'unknown'
      };

      expect(refineInferredFeedRole(baseFeed).inferredRole).toBe('directory');
      expect(refineInferredFeedRole(unknownFeed).inferredRole).toBe('unknown');

      const publisherFeed: ParsedAtomFeed = {
        ...baseFeed,
        feedUrl: 'https://bridge.example/events.atom',
        finalUrl: 'https://bridge.example/events.atom',
        selfUrl: 'https://bridge.example/events.atom',
        alternateUrl: 'https://gdg.community.dev/gdg-davao/',
        inferredRole: 'publisher'
      };

      const refined = refineInferredFeedRole(publisherFeed);
      expect(refined).not.toBe(publisherFeed);
      expect(refined.inferredRole).toBe('directory');
      expect(publisherFeed.inferredRole).toBe('publisher');

      const sameOriginFeed: ParsedAtomFeed = {
        ...publisherFeed,
        alternateUrl: 'https://bridge.example/'
      };
      const withMismatch = refineInferredFeedRole(sameOriginFeed, {
        'urn:example:1': {
          entryId: 'urn:example:1',
          outcome: 'id_mismatch',
          error: 'mismatch',
          resolved: {
            event: makeSampleEvent({ url: 'https://gdg.community.dev/events/other/' }),
            provenance: {
              suppliedUrl: 'https://bridge.example/e.json',
              finalUrl: 'https://bridge.example/e.json',
              viaDiscovery: false,
              discoveredFrom: null,
              retrievedAt: '2027-04-01T10:00:00Z',
              validators: {},
              sourceHost: 'bridge.example'
            },
            relationshipWarnings: [],
            validationWarnings: []
          }
        }
      });
      expect(withMismatch.inferredRole).toBe('publisher');
    });

    it('propagates sourceRelationship and rc.8 feed idStatus / eventUrl mismatch warnings', async () => {
      const event = makeSampleEvent({
        id: 'https://luma.com/event/evt-99',
        url: 'https://luma.com/actual-page'
      });

      const { transport } = createMockTransport({
        'https://davaojs.example/events/meetup-2027/': () => ({
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
          text: `<!doctype html><html><head>
            <link rel="alternate" type="${MEDIA_TYPE}" href="event.openajang.json">
          </head><body></body></html>`
        }),
        'https://davaojs.example/events/meetup-2027/event.openajang.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE, etag: '"v1"' },
          text: JSON.stringify(makeSampleEvent())
        }),
        'https://bridge.example/feeds/luma.atom': () => ({
          status: 200,
          headers: { 'content-type': 'application/atom+xml' },
          text: `<?xml version="1.0" encoding="utf-8"?>
            <feed xmlns="http://www.w3.org/2005/Atom">
              <id>https://bridge.example/feeds/luma.atom</id>
              <title>Bridged Luma</title>
              <updated>2027-04-01T10:00:00Z</updated>
              <link rel="self" type="application/atom+xml" href="https://bridge.example/feeds/luma.atom" />
              <entry>
                <id>https://luma.com/event/evt-99</id>
                <title>Bridged Event</title>
                <updated>2027-04-01T10:00:00Z</updated>
                <link rel="alternate" type="text/html" href="https://luma.com/different-page" />
                <link rel="alternate" type="${MEDIA_TYPE}" href="https://bridge.example/events/luma/evt-99.json" />
              </entry>
            </feed>`
        }),
        'https://bridge.example/events/luma/evt-99.json': () => ({
          status: 200,
          headers: { 'content-type': MEDIA_TYPE, etag: '"b1"' },
          text: JSON.stringify(event)
        })
      });

      const service = createRetrievalService({ transport });

      // HTML discovery -> source-linked
      const discovered = await service.inspect('https://davaojs.example/events/meetup-2027/');
      expect(discovered.kind).toBe('event');
      if (discovered.kind === 'event') {
        expect(discovered.resolved.sourceRelationship).toBe('source-linked');
      }

      // Direct JSON inspect & refresh -> unverified
      const direct = await service.inspect(
        'https://davaojs.example/events/meetup-2027/event.openajang.json'
      );
      expect(direct.kind).toBe('event');
      if (direct.kind === 'event') {
        expect(direct.resolved.sourceRelationship).toBe('unverified');
      }

      const refreshed = await service.refresh(
        'https://davaojs.example/events/meetup-2027/event.openajang.json'
      );
      expect(refreshed.outcome).toBe('updated');
      if (refreshed.outcome === 'updated') {
        expect(refreshed.sourceRelationship).toBe('unverified');
      }

      // Hardened rc.8 feed check: converted bridge feed is directory, entry idStatus is
      // unverified (entry ID host luma.com != document host bridge.example), and eventUrl
      // mismatch adds a relationship warning while keeping sourceRelationship unverified.
      const feedRes = await service.fetchFeed('https://bridge.example/feeds/luma.atom', undefined, {
        resolveEntries: true
      });
      expect(feedRes.outcome).toBe('updated');
      if (feedRes.outcome === 'updated') {
        expect(feedRes.feed.inferredRole).toBe('directory');
        expect(feedRes.feed.entries[0]?.idStatus).toBe('unverified');
        const hydrated = feedRes.hydratedEntries?.['https://luma.com/event/evt-99'];
        expect(hydrated?.outcome).toBe('resolved');
        expect(hydrated?.resolved?.sourceRelationship).toBe('unverified');
        expect(hydrated?.resolved?.relationshipWarnings.length).toBeGreaterThan(0);
      }
    });
  });
});
