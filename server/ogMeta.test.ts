import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OpenAjangEvent } from '@openajang/core';
import type { InspectResponse } from '../shared/contracts.js';
import { createApp } from './app.js';
import {
  buildEventMetaTags,
  createEventMetaService,
  injectEventMetaTags
} from './ogMeta.js';
import type { RetrievalService } from './retrieval.js';

const BASE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta
      name="description"
      content="Tapok is a local-first personal event reader for OpenAjang announcements and Atom feeds."
    />
    <title>Tapok</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

function makeEvent(overrides: Partial<OpenAjangEvent> = {}): OpenAjangEvent {
  return {
    openajang: '0.1',
    type: 'event',
    id: 'urn:example:og-1',
    url: 'https://events.example/meetup/',
    title: 'Davao Build Night',
    summary: 'Monthly evening meetup for builders.',
    status: 'scheduled',
    starts_at: '2027-03-18T18:00:00+08:00',
    ends_at: '2027-03-18T21:00:00+08:00',
    time_zone: 'Asia/Manila',
    location: {
      type: 'physical',
      physical: {
        status: 'confirmed',
        name: 'Davao Co-working Space',
        address: { locality: 'Davao City', country: 'PH' }
      }
    },
    organizer: { name: 'Davao Open Web' },
    updated_at: '2027-02-01T08:00:00Z',
    ...overrides
  };
}

function makeInspectEventResponse(event: OpenAjangEvent, url = event.url): InspectResponse {
  return {
    kind: 'event',
    suppliedUrl: url,
    discoveredFeeds: [],
    resolved: {
      event,
      provenance: {
        suppliedUrl: url,
        finalFetchedUrl: url,
        documentUrl: `${url}event.openajang.json`,
        declaredEventUrl: event.url,
        retrievedAt: '2027-02-01T08:00:00Z',
        sourceHost: 'events.example',
        redirectHistory: [],
        viaDiscovery: false,
        contentType: 'application/vnd.openajang+json',
        validators: {}
      },
      relationshipWarnings: [],
      validationWarnings: []
    }
  };
}

describe('Tapok OG meta preview injection', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  function createStaticDir(html = BASE_HTML): string {
    const dir = mkdtempSync(path.join(tmpdir(), 'tapok-og-test-'));
    tempDirs.push(dir);
    writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
    return dir;
  }

  it('replaces existing title and description without duplicating tags and handles $& safely', () => {
    const meta = buildEventMetaTags(
      makeEvent({ title: 'Win $100 $& More' }),
      'https://tapok.example/event?url=https%3A%2F%2Fevents.example%2Fmeetup%2F'
    );
    const result = injectEventMetaTags(BASE_HTML, meta);

    expect(result.match(/<title>/g)).toHaveLength(1);
    expect(result.match(/name="description"/g)).toHaveLength(1);
    expect(result).toContain('<title>Win $100 $&amp; More | Tapok</title>');
    expect(result).toContain('<meta property="og:title" content="Win $100 $&amp; More" />');
    expect(result).toContain('<meta property="og:type" content="website" />');
    expect(result).toContain('<meta property="og:site_name" content="Tapok" />');
    expect(result).toContain(
      '<meta property="og:url" content="https://tapok.example/event?url=https%3A%2F%2Fevents.example%2Fmeetup%2F" />'
    );
    expect(result).not.toContain('Tapok is a local-first personal event reader');
  });

  it('escapes HTML/XSS characters strictly in all injected meta tags', () => {
    const malicious = `"><script>alert('xss')</script>& "quoted"`;
    const meta = buildEventMetaTags(
      makeEvent({
        title: malicious,
        summary: `Desc ${malicious}`,
        image: {
          url: 'https://cdn.example/poster.png?a=1&b=2',
          alt: `Alt ${malicious}`
        }
      }),
      'https://tapok.example/event?url=https%3A%2F%2Fevents.example%2F%3Fx%3D1%26y%3D2'
    );
    const result = injectEventMetaTags(BASE_HTML, meta);

    expect(result).not.toContain('<script>');
    expect(result).toContain('&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;');
    expect(result).toContain('&quot;quoted&quot;');
    expect(result).toContain('content="https://cdn.example/poster.png?a=1&amp;b=2"');
  });

  it('sets twitter:card based on valid http(s) image and rejects unsafe image schemes', () => {
    const withImage = injectEventMetaTags(
      BASE_HTML,
      buildEventMetaTags(
        makeEvent({
          image: {
            url: 'https://cdn.example/poster.jpg',
            alt: 'Event poster'
          }
        }),
        'https://tapok.example/event?url=https%3A%2F%2Fevents.example%2F'
      )
    );
    expect(withImage).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(withImage).toContain('<meta property="og:image" content="https://cdn.example/poster.jpg" />');
    expect(withImage).toContain('<meta property="og:image:alt" content="Event poster" />');
    expect(withImage).toContain('<meta name="twitter:image" content="https://cdn.example/poster.jpg" />');

    const unsafeImage = injectEventMetaTags(
      BASE_HTML,
      buildEventMetaTags(
        makeEvent({
          image: {
            url: 'javascript:alert(1)',
            alt: 'Bad image'
          }
        }),
        'https://tapok.example/event?url=https%3A%2F%2Fevents.example%2F'
      )
    );
    expect(unsafeImage).toContain('<meta name="twitter:card" content="summary" />');
    expect(unsafeImage).not.toContain('og:image');
    expect(unsafeImage).not.toContain('twitter:image');
  });

  it('builds honest descriptions without invented times, em dashes, or mislabeled mixed pricing', () => {
    const dateOnlyMixed = buildEventMetaTags(
      makeEvent({
        starts_at: '2027-06-12',
        time_zone: undefined,
        summary: 'Two-day event — lots of talks',
        tickets: [
          {
            id: 'free',
            name: 'Free Pass',
            price: { amount: '0.00', currency: 'PHP' },
            availability: 'available'
          },
          {
            id: 'paid',
            name: 'Workshop',
            price: { amount: '350.00', currency: 'PHP' },
            availability: 'limited'
          }
        ]
      }),
      'https://tapok.example/event?url=https%3A%2F%2Fevents.example%2F'
    );

    expect(dateOnlyMixed.description).toContain('Jun 12, 2027');
    expect(dateOnlyMixed.description).not.toMatch(/\d{1,2}:\d{2}/);
    expect(dateOnlyMixed.description).not.toContain('—');
    expect(dateOnlyMixed.description).toContain('Free and paid tickets');
    expect(dateOnlyMixed.description).not.toMatch(/·\s*Free\s*·/);

    const cancelledLong = buildEventMetaTags(
      makeEvent({
        status: 'cancelled',
        summary: 'A very long event description '.repeat(20)
      }),
      'https://tapok.example/event?url=https%3A%2F%2Fevents.example%2F'
    );
    expect(cancelledLong.description.startsWith('Cancelled')).toBe(true);
    expect(cancelledLong.description.length).toBeLessThanOrEqual(200);
  });

  it('caches resolved metadata with TTL expiry and bounded eviction', async () => {
    let clockMs = Date.parse('2027-04-01T12:00:00Z');
    const inspect = vi.fn<RetrievalService['inspect']>(async (url) =>
      makeInspectEventResponse(makeEvent({ title: `Event for ${url}`, url }), url)
    );
    const service = createEventMetaService({
      retrieval: { inspect, refresh: vi.fn(), fetchFeed: vi.fn() },
      cacheTtlMs: 60_000,
      maxCacheEntries: 2,
      now: () => new Date(clockMs)
    });

    await service.resolveMeta('https://e.example/1', 'https://tapok.example');
    await service.resolveMeta('https://e.example/1', 'https://tapok.example');
    expect(inspect).toHaveBeenCalledTimes(1);

    await service.resolveMeta('https://e.example/2', 'https://tapok.example');
    await service.resolveMeta('https://e.example/3', 'https://tapok.example');
    // Entry 1 should have been evicted when maxCacheEntries=2.
    await service.resolveMeta('https://e.example/1', 'https://tapok.example');
    expect(inspect).toHaveBeenCalledTimes(4);

    clockMs += 61_000;
    await service.resolveMeta('https://e.example/1', 'https://tapok.example');
    expect(inspect).toHaveBeenCalledTimes(5);
  });

  it('refreshes LRU order on cache hit and coalesces concurrent in-flight requests', async () => {
    const inspect = vi.fn<RetrievalService['inspect']>(async (url) => {
      await new Promise((r) => setTimeout(r, 15));
      return makeInspectEventResponse(makeEvent({ title: `Event for ${url}`, url }), url);
    });
    const service = createEventMetaService({
      retrieval: { inspect, refresh: vi.fn(), fetchFeed: vi.fn() },
      cacheTtlMs: 60_000,
      maxCacheEntries: 2
    });

    // Coalesce concurrent requests for the same URL.
    await Promise.all([
      service.resolveMeta('https://e.example/a', 'https://tapok.example'),
      service.resolveMeta('https://e.example/a', 'https://tapok.example')
    ]);
    expect(inspect).toHaveBeenCalledTimes(1);

    // Fill cache: [a, b], touch a -> [b, a], insert c -> evicts b, keeps a.
    await service.resolveMeta('https://e.example/b', 'https://tapok.example');
    await service.resolveMeta('https://e.example/a', 'https://tapok.example');
    await service.resolveMeta('https://e.example/c', 'https://tapok.example');
    expect(inspect).toHaveBeenCalledTimes(3);

    await service.resolveMeta('https://e.example/a', 'https://tapok.example');
    expect(inspect).toHaveBeenCalledTimes(3);
  });

  it('falls back to null on invalid URL, timeout, error, or non-event response', async () => {
    const inspect = vi.fn<RetrievalService['inspect']>();
    const service = createEventMetaService({
      retrieval: { inspect, refresh: vi.fn(), fetchFeed: vi.fn() },
      timeoutMs: 30
    });

    expect(await service.resolveMeta('javascript:alert(1)', 'https://tapok.example')).toBeNull();
    expect(await service.resolveMeta('ftp://example.org/ev', 'https://tapok.example')).toBeNull();
    expect(inspect).not.toHaveBeenCalled();

    inspect.mockImplementationOnce(
      () => new Promise(() => {
        // intentionally never resolves
      })
    );
    expect(await service.resolveMeta('https://e.example/slow', 'https://tapok.example')).toBeNull();

    inspect.mockRejectedValueOnce(new Error('network down'));
    expect(await service.resolveMeta('https://e.example/err', 'https://tapok.example')).toBeNull();

    inspect.mockResolvedValueOnce({
      kind: 'unsupported',
      suppliedUrl: 'https://e.example/plain',
      finalUrl: 'https://e.example/plain',
      sourceHost: 'e.example',
      code: 'not_openajang',
      message: 'not an event'
    });
    expect(await service.resolveMeta('https://e.example/plain', 'https://tapok.example')).toBeNull();
  });

  it('injects OG meta tags on Hono GET /event?url=... and falls back cleanly on errors', async () => {
    const staticDir = createStaticDir();
    const app = createApp({ staticDir });

    const demoRes = await app.request(
      'https://tapok.example/event?url=https%3A%2F%2Ftapok.example%2Fdemo%2Fevents%2Fdavao-build-night-2027%2F'
    );
    expect(demoRes.status).toBe(200);
    expect(demoRes.headers.get('cache-control')).toBe('no-cache, no-store, must-revalidate');
    const demoHtml = await demoRes.text();
    expect(demoHtml).toContain('<title>Davao Build Night 2027 | Tapok</title>');
    expect(demoHtml).toContain('property="og:image"');
    expect(demoHtml).toContain('content="summary_large_image"');

    // Trailing slash /event/ also injects OG meta tags.
    const trailingSlashRes = await app.request(
      'https://tapok.example/event/?url=https%3A%2F%2Ftapok.example%2Fdemo%2Fevents%2Fdavao-build-night-2027%2F'
    );
    expect(trailingSlashRes.status).toBe(200);
    expect(await trailingSlashRes.text()).toContain('<title>Davao Build Night 2027 | Tapok</title>');

    // Malformed x-forwarded-host falls back safely to request URL host.
    const malformedHostRes = await app.request(
      'https://tapok.example/event?url=https%3A%2F%2Ftapok.example%2Fdemo%2Fevents%2Fdavao-build-night-2027%2F',
      { headers: { 'x-forwarded-host': 'evil.example/inject"bad' } }
    );
    expect(malformedHostRes.status).toBe(200);
    const malformedHtml = await malformedHostRes.text();
    expect(malformedHtml).toContain(
      'content="https://tapok.example/event?url=https%3A%2F%2Ftapok.example%2Fdemo%2Fevents%2Fdavao-build-night-2027%2F"'
    );

    const badUrlRes = await app.request(
      'https://tapok.example/event?url=javascript%3Aalert(1)'
    );
    expect(badUrlRes.status).toBe(200);
    expect(await badUrlRes.text()).toBe(BASE_HTML);

    const noUrlRes = await app.request('https://tapok.example/event');
    expect(noUrlRes.status).toBe(200);
    expect(await noUrlRes.text()).toBe(BASE_HTML);
  });
});
