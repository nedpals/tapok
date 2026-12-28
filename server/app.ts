import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import type { HttpValidators, Transport } from '@openajang/resolver/node';
import type { FeedFetchOptions, KnownFeedEntryState } from '../shared/contracts.js';
import { isSafeHttpUrl } from '../shared/directory.js';
import { createDemoApp } from './demo.js';
import { createDiscoverService } from './discover.js';
import type { DiscoverService } from './discover.js';
import { createEventMetaService, injectEventMetaTags } from './ogMeta.js';
import type { EventMetaService } from './ogMeta.js';
import { createRetrievalService } from './retrieval.js';
import type { RetrievalService } from './retrieval.js';

export interface AppOptions {
  retrieval?: RetrievalService;
  discover?: DiscoverService;
  eventMeta?: EventMetaService;
  directoryUrl?: string;
  transport?: Transport;
  allowPrivateIps?: boolean;
  demoBaseOrigin?: string;
  staticDir?: string;
  rateLimitMaxRequests?: number;
  rateLimitWindowMs?: number;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

function createSlidingWindowRateLimiter(
  maxRequests: number,
  windowMs: number,
  maxBuckets = 5000
) {
  const buckets = new Map<string, number[]>();

  return function check(ip: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (buckets.get(ip) ?? []).filter((t) => t > cutoff);

    // Refresh insertion order so LRU eviction drops the oldest idle IP first.
    buckets.delete(ip);

    if (timestamps.length >= maxRequests) {
      const oldest = timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      buckets.set(ip, timestamps);
      return { allowed: false, retryAfterSec };
    }

    timestamps.push(now);
    buckets.set(ip, timestamps);

    // Opportunistic cleanup + hard cap to keep memory bounded under IP churn.
    if (buckets.size > 1000) {
      for (const [key, list] of buckets.entries()) {
        if (list.every((t) => t <= cutoff)) {
          buckets.delete(key);
        }
      }
      while (buckets.size > maxBuckets) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey === undefined) break;
        buckets.delete(oldestKey);
      }
    }

    return { allowed: true, retryAfterSec: 0 };
  };
}

function getPublicOrigin(req: Request): string {
  const url = new URL(req.url);
  const rawProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const proto = rawProto === 'https' || rawProto === 'http' ? `${rawProto}:` : url.protocol;
  const rawHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const candidateHost = rawHost || req.headers.get('host')?.trim() || url.host;
  try {
    const parsed = new URL(`${proto}//${candidateHost}`);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !parsed.username &&
      !parsed.password &&
      parsed.pathname === '/' &&
      !parsed.search &&
      !parsed.hash
    ) {
      return parsed.origin;
    }
  } catch {
    // Fall back to request URL origin when forwarded host headers are malformed.
  }
  return `${proto}//${url.host}`;
}

function getClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get('x-real-ip')?.trim();
  return realIp || 'local';
}

function parseValidators(input: unknown): HttpValidators | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const obj = input as Record<string, unknown>;
  const out: HttpValidators = {};
  if (typeof obj.etag === 'string' && obj.etag.length > 0) {
    out.etag = obj.etag;
  }
  if (typeof obj.lastModified === 'string' && obj.lastModified.length > 0) {
    out.lastModified = obj.lastModified;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseKnownEntries(
  input: unknown
): Record<string, KnownFeedEntryState> | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return undefined;
  }
  const obj = input as Record<string, unknown>;
  const out: Record<string, KnownFeedEntryState> = Object.create(null) as Record<
    string,
    KnownFeedEntryState
  >;
  let count = 0;

  for (const [key, value] of Object.entries(obj)) {
    if (!key || !value || typeof value !== 'object' || Array.isArray(value)) {
      continue;
    }
    const raw = value as Record<string, unknown>;
    if (typeof raw.updated !== 'string' || raw.updated.length === 0) {
      continue;
    }
    const entry: KnownFeedEntryState = {
      updated: raw.updated
    };
    if (typeof raw.documentUrl === 'string' && raw.documentUrl.length > 0) {
      entry.documentUrl = raw.documentUrl;
    } else if (raw.documentUrl === null) {
      entry.documentUrl = null;
    }
    const validators = parseValidators(raw.validators);
    if (validators) {
      entry.validators = validators;
    }
    out[key] = entry;
    count += 1;
  }

  return count > 0 ? out : undefined;
}

function parseFeedFetchOptions(
  obj: Record<string, unknown>
): FeedFetchOptions | undefined {
  const resolveEntries = obj.resolveEntries === true;
  if (!resolveEntries) return undefined;
  const knownEntries = parseKnownEntries(obj.knownEntries);
  return {
    resolveEntries: true,
    ...(knownEntries ? { knownEntries } : {})
  };
}

export function createApp(options: AppOptions = {}): Hono {
  const app = new Hono();
  const demoApp = createDemoApp();

  const rateLimitMax = options.rateLimitMaxRequests ?? 60;
  const rateLimitWindow = options.rateLimitWindowMs ?? 60_000;
  const checkRateLimit = createSlidingWindowRateLimiter(rateLimitMax, rateLimitWindow);

  const demoHandler = (req: Request) => {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/demo/')) {
      url.pathname = url.pathname.slice('/demo'.length);
    }
    return Promise.resolve(
      demoApp.fetch(
        new Request(url.toString(), {
          method: req.method,
          headers: req.headers,
          signal: req.signal
        })
      )
    );
  };

  const MAX_ORIGIN_SERVICES = 32;
  const discoverServices = new Map<string, DiscoverService>();
  const eventMetaServices = new Map<string, EventMetaService>();

  function getRetrieval(requestOrigin: string): RetrievalService {
    if (options.retrieval) return options.retrieval;
    return createRetrievalService({
      transport: options.transport,
      allowPrivateIps: options.allowPrivateIps,
      demoBaseOrigin: options.demoBaseOrigin ?? requestOrigin,
      demoHandler
    });
  }

  function getDiscover(requestOrigin: string): DiscoverService {
    if (options.discover) return options.discover;
    const effectiveOrigin = options.demoBaseOrigin ?? requestOrigin;
    const existing = discoverServices.get(effectiveOrigin);
    if (existing) {
      discoverServices.delete(effectiveOrigin);
      discoverServices.set(effectiveOrigin, existing);
      return existing;
    }

    if (discoverServices.size >= MAX_ORIGIN_SERVICES) {
      const oldestKey = discoverServices.keys().next().value;
      if (oldestKey !== undefined) {
        discoverServices.delete(oldestKey);
      }
    }

    const service = createDiscoverService({
      retrieval: getRetrieval(effectiveOrigin),
      origin: effectiveOrigin,
      directoryUrl: options.directoryUrl,
      transport: options.transport,
      allowPrivateIps: options.allowPrivateIps
    });
    discoverServices.set(effectiveOrigin, service);
    return service;
  }

  function getEventMeta(requestOrigin: string): EventMetaService {
    if (options.eventMeta) return options.eventMeta;
    const effectiveOrigin = options.demoBaseOrigin ?? requestOrigin;
    const existing = eventMetaServices.get(effectiveOrigin);
    if (existing) {
      eventMetaServices.delete(effectiveOrigin);
      eventMetaServices.set(effectiveOrigin, existing);
      return existing;
    }

    if (eventMetaServices.size >= MAX_ORIGIN_SERVICES) {
      const oldestKey = eventMetaServices.keys().next().value;
      if (oldestKey !== undefined) {
        eventMetaServices.delete(oldestKey);
      }
    }

    const service = createEventMetaService({
      retrieval: getRetrieval(effectiveOrigin)
    });
    eventMetaServices.set(effectiveOrigin, service);
    return service;
  }

  app.use('/api/*', async (c, next) => {
    c.header('Access-Control-Allow-Origin', '*');
    c.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    c.header('Access-Control-Allow-Headers', 'Content-Type, Accept');
    c.header('Access-Control-Max-Age', '86400');

    if (c.req.method === 'OPTIONS') {
      return c.body(null, 204);
    }

    const isRefreshDiscover =
      c.req.path === '/api/discover' &&
      c.req.method === 'GET' &&
      c.req.query('refresh') === '1';

    if ((c.req.path !== '/api/health' && c.req.method === 'POST') || isRefreshDiscover) {
      const result = checkRateLimit(getClientIp(c.req.raw.headers));
      if (!result.allowed) {
        c.header('Retry-After', String(result.retryAfterSec));
        return c.json({ error: 'Rate limit exceeded. Try again shortly.' }, 429);
      }
    }
    await next();
  });

  app.get('/api/health', (c) => {
    return c.json({ ok: true, service: 'tapok' });
  });

  app.get('/api/discover', async (c) => {
    const origin = getPublicOrigin(c.req.raw);
    const force = c.req.query('refresh') === '1';
    const response = await getDiscover(origin).discover({ force });
    return c.json(response);
  });

  app.post('/api/inspect', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON request body' }, 400);
    }

    const url =
      body && typeof body === 'object' ? (body as Record<string, unknown>).url : undefined;
    if (typeof url !== 'string' || url.trim().length === 0) {
      return c.json({ error: 'Missing required "url" string' }, 400);
    }

    const origin = getPublicOrigin(c.req.raw);
    const response = await getRetrieval(origin).inspect(url);
    return c.json(response);
  });

  app.post('/api/refresh', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON request body' }, 400);
    }

    const obj = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    if (typeof obj.documentUrl !== 'string' || obj.documentUrl.trim().length === 0) {
      return c.json({ error: 'Missing required "documentUrl" string' }, 400);
    }

    const origin = getPublicOrigin(c.req.raw);
    const response = await getRetrieval(origin).refresh(
      obj.documentUrl,
      parseValidators(obj.validators)
    );
    return c.json(response);
  });

  app.post('/api/feed', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON request body' }, 400);
    }

    const obj = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    if (typeof obj.url !== 'string' || obj.url.trim().length === 0) {
      return c.json({ error: 'Missing required "url" string' }, 400);
    }

    const origin = getPublicOrigin(c.req.raw);
    const response = await getRetrieval(origin).fetchFeed(
      obj.url,
      parseValidators(obj.validators),
      parseFeedFetchOptions(obj)
    );
    return c.json(response);
  });

  app.route('/demo', demoApp);

  if (options.staticDir) {
    const resolvedStaticDir = path.resolve(options.staticDir);
    const indexPath = path.join(resolvedStaticDir, 'index.html');

    app.get('*', async (c) => {
      const reqPath = c.req.path;
      if (reqPath.startsWith('/api/') || reqPath.startsWith('/demo/')) {
        return c.notFound();
      }

      const safeRelative = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^[/\\]+/, '');
      const candidate = path.resolve(resolvedStaticDir, safeRelative);

      if (
        (candidate === resolvedStaticDir ||
          candidate.startsWith(`${resolvedStaticDir}${path.sep}`)) &&
        existsSync(candidate) &&
        statSync(candidate).isFile()
      ) {
        const ext = path.extname(candidate).toLowerCase();
        const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
        const data = readFileSync(candidate);
        const isNoCacheAsset =
          reqPath === '/sw.js' ||
          reqPath === '/registerSW.js' ||
          reqPath === '/manifest.webmanifest' ||
          ext === '.html';
        const cacheControl = isNoCacheAsset
          ? 'no-cache, no-store, must-revalidate'
          : reqPath.startsWith('/assets/')
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=3600';
        return c.body(data, 200, {
          'Content-Type': contentType,
          'Cache-Control': cacheControl
        });
      }

      if (existsSync(indexPath)) {
        let html = readFileSync(indexPath, 'utf8');
        const normalizedPath = reqPath.replace(/\/+$/, '');
        if (normalizedPath === '/event') {
          const targetUrl = c.req.query('url');
          if (targetUrl && isSafeHttpUrl(targetUrl)) {
            const origin = getPublicOrigin(c.req.raw);
            const meta = await getEventMeta(origin).resolveMeta(targetUrl, origin);
            if (meta) {
              html = injectEventMetaTags(html, meta);
            }
          }
        }
        return c.html(html, 200, {
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
      }

      return c.notFound();
    });
  }

  return app;
}
