import { eventId } from '@openajang/core';
import {
  createNodeTransport,
  fetchAtomFeed,
  FeedFetchError,
  FeedParseError,
  hydrateFeedEntries,
  inspectUrl,
  type HydratedFeedEntry as SdkHydratedFeedEntry,
  type HttpValidators,
  type ParsedAtomEntry,
  type ParsedAtomFeed,
  type Transport,
  type TransportRequest,
  type TransportResponse
} from '@openajang/feeds/node';
import {
  assertSafeUrl,
  refreshOpenAjang,
  resolveOpenAjang,
  ResolverSecurityError,
  type RefreshOutcome,
  type ResolvedEvent
} from '@openajang/resolver/node';
import type {
  FeedFetchOptions,
  FeedFetchResponse,
  HydratedFeedEntry,
  InspectResponse,
  KnownFeedEntryState,
  RefreshResponse,
  ResolvedEventPayload
} from '../shared/contracts.js';

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 1_048_576; // 1 MiB
const DEFAULT_MAX_REDIRECTS = 5;
const FEED_HYDRATION_CONCURRENCY = 4;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export type DemoHandler = (req: Request) => Promise<Response>;

export interface RetrievalServiceOptions {
  transport?: Transport;
  allowPrivateIps?: boolean;
  demoBaseOrigin?: string;
  demoHandler?: DemoHandler;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

export interface RetrievalService {
  inspect(url: string): Promise<InspectResponse>;
  refresh(documentUrl: string, validators?: HttpValidators): Promise<RefreshResponse>;
  fetchFeed(
    url: string,
    validators?: HttpValidators,
    options?: FeedFetchOptions
  ): Promise<FeedFetchResponse>;
}

function isDemoUrl(urlString: string, demoBaseOrigin?: string): boolean {
  if (!demoBaseOrigin) return false;
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return parsed.origin === demoBaseOrigin && parsed.pathname.startsWith('/demo/');
  } catch {
    return false;
  }
}

async function readDemoResponseText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new ResolverSecurityError('Response exceeds byte limit');
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new ResolverSecurityError('Response exceeds byte limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

function createDemoAwareTransport(
  baseTransport: Transport,
  demoBaseOrigin?: string,
  demoHandler?: DemoHandler,
  outerAllowPrivateIps = false
): Transport {
  if (!demoBaseOrigin || !demoHandler) return baseTransport;

  return {
    async request(req: TransportRequest): Promise<TransportResponse> {
      const urlString = req.url.toString();
      if (!isDemoUrl(urlString, demoBaseOrigin)) {
        return baseTransport.request(
          outerAllowPrivateIps ? req : { ...req, allowPrivateIps: false }
        );
      }

      const request = new Request(urlString, {
        method: 'GET',
        headers: req.headers,
        signal: req.signal
      });
      const response = await demoHandler(request);
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
      const text = REDIRECT_STATUSES.has(response.status)
        ? ''
        : await readDemoResponseText(response, req.maxBytes);

      return {
        status: response.status,
        headers,
        text
      };
    }
  };
}

function toResolvedPayload(resolved: ResolvedEvent): ResolvedEventPayload {
  return {
    event: resolved.event,
    provenance: resolved.provenance,
    sourceRelationship: resolved.sourceRelationship,
    relationshipWarnings: [...resolved.relationshipWarnings],
    validationWarnings: [...resolved.validationWarnings]
  };
}

function mapRefreshOutcome(outcome: RefreshOutcome): RefreshResponse {
  if (outcome.outcome === 'updated') {
    return {
      outcome: 'updated',
      status: 200,
      event: outcome.event,
      provenance: outcome.provenance,
      sourceRelationship: outcome.sourceRelationship,
      relationshipWarnings: outcome.relationshipWarnings,
      validationWarnings: outcome.validationWarnings
    };
  }
  if (outcome.outcome === 'unchanged') {
    return {
      outcome: 'unchanged',
      status: 304,
      provenance: outcome.provenance
    };
  }
  if (outcome.outcome === 'not_found') {
    return {
      outcome: 'not_found',
      status: 404,
      provenance: outcome.provenance
    };
  }
  if (outcome.outcome === 'gone') {
    return {
      outcome: 'gone',
      status: 410,
      provenance: outcome.provenance
    };
  }
  return {
    outcome: 'failed',
    status: outcome.status,
    reason: outcome.reason,
    message: outcome.message,
    ...(outcome.diagnostics ? { diagnostics: outcome.diagnostics } : {}),
    provenance: outcome.provenance
  };
}

function mapHydratedOutcome(item: SdkHydratedFeedEntry): HydratedFeedEntry {
  const entryId = item.entry.id ?? '';
  if (item.outcome === 'resolved') {
    return {
      entryId,
      outcome: 'resolved',
      resolved: toResolvedPayload(item.resolved)
    };
  }
  if (item.outcome === 'id_mismatch') {
    return {
      entryId,
      outcome: 'id_mismatch',
      resolved: toResolvedPayload(item.resolved),
      error: item.message
    };
  }
  return {
    entryId,
    outcome: 'error',
    error: item.message
  };
}

function extractHttpOrigin(urlString?: string): string | null {
  if (!urlString) return null;
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin === 'null' ? null : parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Refines `@openajang/feeds`'s same-origin `inferredRole` heuristic at the protocol level.
 *
 * A converter/directory bridge that serves both the Atom feed and hosted JSON documents
 * from one origin looks like a `'publisher'` to the SDK when only `documentUrl` origins
 * are checked. If the feed's `alternateUrl`, any entry's canonical `text/html` link
 * (`entry.eventUrl`), or any resolved hydrated document's `event.url` points to a
 * different origin, classify the feed as `'directory'` without mutating SDK internals.
 */
export function refineInferredFeedRole(
  feed: ParsedAtomFeed,
  hydratedEntries?: Record<string, HydratedFeedEntry>
): ParsedAtomFeed {
  if (feed.inferredRole !== 'publisher') {
    return feed;
  }

  const feedOrigin =
    extractHttpOrigin(feed.selfUrl) ??
    extractHttpOrigin(feed.finalUrl) ??
    extractHttpOrigin(feed.feedUrl);
  if (!feedOrigin) {
    return feed;
  }

  const alternateOrigin = extractHttpOrigin(feed.alternateUrl);
  if (alternateOrigin && alternateOrigin !== feedOrigin) {
    return { ...feed, inferredRole: 'directory' };
  }

  for (const entry of feed.entries) {
    const eventOrigin = extractHttpOrigin(entry.eventUrl);
    if (eventOrigin && eventOrigin !== feedOrigin) {
      return { ...feed, inferredRole: 'directory' };
    }
  }

  if (hydratedEntries) {
    for (const item of Object.values(hydratedEntries)) {
      if (item.outcome !== 'resolved') continue;
      const eventOrigin = extractHttpOrigin(item.resolved?.event.url);
      if (eventOrigin && eventOrigin !== feedOrigin) {
        return { ...feed, inferredRole: 'directory' };
      }
    }
  }

  return feed;
}

export function createRetrievalService(options: RetrievalServiceOptions = {}): RetrievalService {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const outerAllowPrivateIps = options.allowPrivateIps ?? false;
  const baseTransport = options.transport ?? createNodeTransport();
  const transport = createDemoAwareTransport(
    baseTransport,
    options.demoBaseOrigin,
    options.demoHandler,
    outerAllowPrivateIps
  );

  function allowPrivateFor(urlString: string): boolean {
    if (outerAllowPrivateIps) return true;
    return Boolean(options.demoHandler && isDemoUrl(urlString, options.demoBaseOrigin));
  }

  function makeRedirectValidator(allowPrivate: boolean) {
    return (_from: URL, to: URL) => {
      if (allowPrivate && !outerAllowPrivateIps && !isDemoUrl(to.toString(), options.demoBaseOrigin)) {
        assertSafeUrl(to.toString(), false);
      }
    };
  }

  async function hydrateWithKnownEntries(
    feed: ParsedAtomFeed,
    knownEntries?: Record<string, KnownFeedEntryState>
  ): Promise<Record<string, HydratedFeedEntry>> {
    const hydratedEntries: Record<string, HydratedFeedEntry> = {};
    const toHydrate: ParsedAtomEntry[] = [];

    for (const entry of feed.entries) {
      if (!entry.id) continue;
      const known =
        knownEntries && Object.prototype.hasOwnProperty.call(knownEntries, entry.id)
          ? knownEntries[entry.id]
          : undefined;

      if (
        known &&
        entry.usable &&
        entry.documentUrl &&
        entry.updated &&
        known.updated === entry.updated &&
        (known.documentUrl === undefined || known.documentUrl === entry.documentUrl)
      ) {
        hydratedEntries[entry.id] = {
          entryId: entry.id,
          outcome: 'unchanged'
        };
        continue;
      }

      toHydrate.push(entry);
    }

    if (toHydrate.length === 0) {
      return hydratedEntries;
    }

    const subsetFeed: ParsedAtomFeed = {
      ...feed,
      entries: toHydrate
    };

    // Per-entry conditional refresh when cached validators exist; otherwise
    // delegate straight to resolveOpenAjang via @openajang/feeds.
    const results = await hydrateFeedEntries(subsetFeed, {
      concurrency: FEED_HYDRATION_CONCURRENCY,
      transport,
      maxJsonBytes: maxBytes,
      maxHtmlBytes: maxBytes,
      maxRedirects,
      timeoutMs,
      validationMode: 'resilient',
      resolve: async (documentUrl, entry) => {
        const allowPrivate = allowPrivateFor(documentUrl);
        const known =
          entry.id && knownEntries && Object.prototype.hasOwnProperty.call(knownEntries, entry.id)
            ? knownEntries[entry.id]
            : undefined;
        const hasValidators = Boolean(
          known?.validators?.etag || known?.validators?.lastModified
        );

        if (hasValidators) {
          const outcome = await refreshOpenAjang(documentUrl, {
            transport,
            allowPrivateIps: allowPrivate,
            maxJsonBytes: maxBytes,
            maxHtmlBytes: maxBytes,
            maxRedirects,
            timeoutMs,
            validationMode: 'resilient',
            validateRedirect: makeRedirectValidator(allowPrivate),
            validators: known?.validators
          });
          if (outcome.outcome === 'unchanged') {
            throw { __tapokUnchanged: true, entryId: entry.id };
          }
          if (outcome.outcome === 'updated') {
            return {
              event: outcome.event,
              provenance: outcome.provenance,
              sourceRelationship: outcome.sourceRelationship,
              relationshipWarnings: outcome.relationshipWarnings,
              validationWarnings: outcome.validationWarnings
            };
          }
          if (outcome.outcome === 'not_found') {
            throw new Error('Feed entry document returned 404 Not Found.');
          }
          if (outcome.outcome === 'gone') {
            throw new Error('Feed entry document was removed (410 Gone).');
          }
          throw new Error(outcome.message);
        }

        return resolveOpenAjang(documentUrl, {
          transport,
          allowPrivateIps: allowPrivate,
          maxJsonBytes: maxBytes,
          maxHtmlBytes: maxBytes,
          maxRedirects,
          timeoutMs,
          validationMode: 'resilient',
          validateRedirect: makeRedirectValidator(allowPrivate)
        });
      }
    });

    for (const item of results) {
      if (!item.entry.id) continue;
      if (
        item.outcome === 'error' &&
        item.error &&
        typeof item.error === 'object' &&
        '__tapokUnchanged' in item.error
      ) {
        hydratedEntries[item.entry.id] = {
          entryId: item.entry.id,
          outcome: 'unchanged'
        };
        continue;
      }

      if (item.outcome === 'resolved' && item.entry.id !== eventId(item.resolved.event)) {
        const docId = eventId(item.resolved.event);
        hydratedEntries[item.entry.id] = {
          entryId: item.entry.id,
          outcome: 'id_mismatch',
          resolved: toResolvedPayload(item.resolved),
          error: `Event ID mismatch: feed entry declares "${item.entry.id}" but document has "${docId}".`
        };
        continue;
      }

      hydratedEntries[item.entry.id] = mapHydratedOutcome(item);
    }

    return hydratedEntries;
  }

  async function fetchFeed(
    url: string,
    validators?: HttpValidators,
    fetchOptions?: FeedFetchOptions
  ): Promise<FeedFetchResponse> {
    const retrievedAt = new Date().toISOString();
    const trimmed = url.trim();
    const allowPrivate = allowPrivateFor(trimmed);

    try {
      const result = await fetchAtomFeed(trimmed, {
        transport,
        allowPrivateIps: allowPrivate,
        maxBytes,
        maxRedirects,
        timeoutMs,
        validators,
        validateRedirect: makeRedirectValidator(allowPrivate)
      });

      if (result.status === 'not_modified') {
        return {
          outcome: 'unchanged',
          status: 304,
          retrievedAt: result.fetchedAt,
          validators: result.validators
        };
      }

      if (fetchOptions?.resolveEntries) {
        const hydratedEntries = await hydrateWithKnownEntries(
          result.feed,
          fetchOptions.knownEntries
        );
        return {
          outcome: 'updated',
          status: 200,
          feed: refineInferredFeedRole(result.feed, hydratedEntries),
          fetchedAt: result.fetchedAt,
          validators: result.validators,
          hydratedEntries
        };
      }

      return {
        outcome: 'updated',
        status: 200,
        feed: refineInferredFeedRole(result.feed),
        fetchedAt: result.fetchedAt,
        validators: result.validators
      };
    } catch (err) {
      if (err instanceof FeedParseError) {
        return {
          outcome: 'failed',
          status: 200,
          code: 'invalid_feed',
          message: err.message,
          retrievedAt
        };
      }
      if (err instanceof FeedFetchError) {
        const code =
          err.code === 'ERR_INVALID_FEED'
            ? 'invalid_feed'
            : err.code === 'ERR_INVALID_URL'
              ? 'security_blocked'
              : 'http_error';
        return {
          outcome: 'failed',
          status: err.status ?? null,
          code,
          message: err.message,
          retrievedAt
        };
      }
      if (err instanceof ResolverSecurityError) {
        return {
          outcome: 'failed',
          status: null,
          code: 'security_blocked',
          message: err.message,
          retrievedAt
        };
      }
      return {
        outcome: 'failed',
        status: null,
        code: 'network_error',
        message: err instanceof Error ? err.message : String(err),
        retrievedAt
      };
    }
  }

  async function inspect(suppliedUrl: string): Promise<InspectResponse> {
    const trimmedUrl = suppliedUrl.trim();
    const allowPrivate = allowPrivateFor(trimmedUrl);

    const result = await inspectUrl(trimmedUrl, {
      transport,
      allowPrivateIps: allowPrivate,
      maxBytes,
      maxJsonBytes: maxBytes,
      maxHtmlBytes: maxBytes,
      maxRedirects,
      timeoutMs,
      validationMode: 'resilient',
      validateRedirect: makeRedirectValidator(allowPrivate)
    });

    if (result.kind === 'event') {
      return {
        kind: 'event',
        suppliedUrl: trimmedUrl,
        resolved: toResolvedPayload(result.resolved),
        discoveredFeeds: [...result.discoveredFeeds]
      };
    }

    if (result.kind === 'feed') {
      return {
        kind: 'feed',
        suppliedUrl: trimmedUrl,
        feed: refineInferredFeedRole(result.feed),
        fetchedAt: result.fetchedAt,
        validators: result.validators
      };
    }

    return {
      kind: 'unsupported',
      suppliedUrl: trimmedUrl,
      finalUrl: result.finalUrl,
      sourceHost: result.sourceHost,
      code: result.code,
      message: result.message,
      ...(result.diagnostics ? { diagnostics: [...result.diagnostics] } : {})
    };
  }

  async function refresh(documentUrl: string, validators?: HttpValidators): Promise<RefreshResponse> {
    const trimmed = documentUrl.trim();
    const allowPrivate = allowPrivateFor(trimmed);
    const outcome = await refreshOpenAjang(trimmed, {
      transport,
      allowPrivateIps: allowPrivate,
      maxJsonBytes: maxBytes,
      maxHtmlBytes: maxBytes,
      maxRedirects,
      timeoutMs,
      validationMode: 'resilient',
      validateRedirect: makeRedirectValidator(allowPrivate),
      validators
    });
    return mapRefreshOutcome(outcome);
  }

  return { inspect, refresh, fetchFeed };
}
