import { classifyPricing } from '@openajang/core';
import type { OpenAjangEvent } from '@openajang/core';
import { isSafeHttpUrl } from '../shared/directory.js';
import type { RetrievalService } from './retrieval.js';

const DEFAULT_TIMEOUT_MS = 2500;
const DEFAULT_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_MAX_CACHE_ENTRIES = 200;
const MAX_DESCRIPTION_CHARS = 200;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface EventMetaTags {
  title: string;
  ogTitle: string;
  description: string;
  canonicalUrl: string;
  imageUrl?: string;
  imageAlt?: string;
  siteName?: string;
}

export interface EventMetaServiceOptions {
  retrieval: RetrievalService;
  timeoutMs?: number;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
  now?: () => Date;
}

export interface EventMetaService {
  resolveMeta(eventUrl: string, canonicalOrigin: string): Promise<EventMetaTags | null>;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizePlainText(raw: string): string {
  return raw
    .replace(/\u2014/g, ' - ')
    .replace(/\u2013/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(text: string, maxChars: number): string {
  const clean = sanitizePlainText(text);
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 3);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxChars * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[\s,;.:·-]+$/, '')}...`;
}

function formatEventDate(event: OpenAjangEvent): string | null {
  const raw = event.starts_at?.trim();
  if (!raw) return null;

  if (DATE_ONLY_PATTERN.test(raw)) {
    const parsed = new Date(`${raw}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return null;
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(parsed);
    } catch {
      return raw;
    }
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;

  const baseOptions: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  };

  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      ...baseOptions,
      ...(event.time_zone ? { timeZone: event.time_zone } : {})
    });
    const formatted = formatter.format(parsed);
    return event.time_zone ? `${formatted} (${event.time_zone})` : formatted;
  } catch {
    try {
      return new Intl.DateTimeFormat('en-US', {
        ...baseOptions,
        timeZone: 'UTC'
      }).format(parsed);
    } catch {
      return raw;
    }
  }
}

function formatEventLocation(event: OpenAjangEvent): string | null {
  const location = event.location;
  if (!location) return null;

  if (location.type === 'virtual') {
    const platform = location.virtual?.platform?.trim();
    return platform ? `Online (${sanitizePlainText(platform)})` : 'Online';
  }

  const physical = location.physical;
  const locality = physical?.address?.locality?.trim();
  const venueName = physical?.name?.trim();

  let physicalLabel: string | null = null;
  if (physical?.status === 'to_be_announced') {
    physicalLabel = locality ? `Venue TBA, ${sanitizePlainText(locality)}` : 'Venue TBA';
  } else if (venueName && locality && !venueName.toLowerCase().includes(locality.toLowerCase())) {
    physicalLabel = `${sanitizePlainText(venueName)}, ${sanitizePlainText(locality)}`;
  } else if (venueName) {
    physicalLabel = sanitizePlainText(venueName);
  } else if (locality) {
    physicalLabel = sanitizePlainText(locality);
  }

  if (location.type === 'hybrid') {
    return physicalLabel ? `${physicalLabel} and online` : 'In person and online';
  }

  return physicalLabel;
}

function formatPricingNote(event: OpenAjangEvent): string | null {
  const pricing = classifyPricing(event);
  if (pricing === 'free') return 'Free';
  if (pricing === 'mixed') return 'Free and paid tickets';
  return null;
}

function buildDescription(event: OpenAjangEvent): string {
  const parts: string[] = [];

  if (event.status === 'cancelled') {
    parts.push('Cancelled');
  } else if (event.status === 'postponed') {
    parts.push('Postponed');
  }

  const dateText = formatEventDate(event);
  if (dateText) parts.push(dateText);

  const locationText = formatEventLocation(event);
  if (locationText) parts.push(locationText);

  const organizerName = event.organizer?.name?.trim();
  if (organizerName) parts.push(sanitizePlainText(organizerName));

  const pricingNote = formatPricingNote(event);
  if (pricingNote) parts.push(pricingNote);

  const metaLine = parts.join(' · ');
  const summary = event.summary ? sanitizePlainText(event.summary) : '';

  if (metaLine && summary) {
    const combined = `${metaLine} - ${summary}`;
    return truncateText(combined, MAX_DESCRIPTION_CHARS);
  }
  if (metaLine) {
    return truncateText(metaLine, MAX_DESCRIPTION_CHARS);
  }
  if (summary) {
    return truncateText(summary, MAX_DESCRIPTION_CHARS);
  }

  return 'OpenAjang event announcement opened in Tapok.';
}

export function buildEventMetaTags(
  event: OpenAjangEvent,
  canonicalUrl: string
): EventMetaTags {
  const cleanTitle = sanitizePlainText(event.title || 'Event');
  const imageUrl = isSafeHttpUrl(event.image?.url) ? event.image.url.trim() : undefined;
  const imageAlt =
    imageUrl && typeof event.image?.alt === 'string' && event.image.alt.trim().length > 0
      ? sanitizePlainText(event.image.alt)
      : undefined;

  return {
    title: `${cleanTitle} | Tapok`,
    ogTitle: cleanTitle,
    description: buildDescription(event),
    canonicalUrl,
    ...(imageUrl ? { imageUrl } : {}),
    ...(imageAlt ? { imageAlt } : {}),
    siteName: 'Tapok'
  };
}

function buildMetaBlock(meta: EventMetaTags): string {
  const siteName = meta.siteName || 'Tapok';
  const twitterCard = meta.imageUrl ? 'summary_large_image' : 'summary';

  const lines = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:title" content="${escapeHtml(meta.ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />`,
    `<meta property="og:site_name" content="${escapeHtml(siteName)}" />`
  ];

  if (meta.imageUrl) {
    lines.push(`<meta property="og:image" content="${escapeHtml(meta.imageUrl)}" />`);
    if (meta.imageAlt) {
      lines.push(`<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}" />`);
    }
  }

  lines.push(`<meta name="twitter:card" content="${escapeHtml(twitterCard)}" />`);
  lines.push(`<meta name="twitter:title" content="${escapeHtml(meta.ogTitle)}" />`);
  lines.push(`<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`);

  if (meta.imageUrl) {
    lines.push(`<meta name="twitter:image" content="${escapeHtml(meta.imageUrl)}" />`);
  }

  return lines.join('\n    ');
}

const EXISTING_TITLE_RE = /<title\b[^>]*>[\s\S]*?<\/title>\s*/gi;
const EXISTING_DESCRIPTION_RE =
  /<meta\b(?=[^>]*\bname\s*=\s*(?:"description"|'description'))[^>]*>\s*/gi;
const EXISTING_OG_RE =
  /<meta\b(?=[^>]*\bproperty\s*=\s*(?:"og:[^"]*"|'og:[^']*'))[^>]*>\s*/gi;
const EXISTING_TWITTER_RE =
  /<meta\b(?=[^>]*\bname\s*=\s*(?:"twitter:[^"]*"|'twitter:[^']*'))[^>]*>\s*/gi;
const HEAD_CLOSE_RE = /<\/head>/i;

export function injectEventMetaTags(html: string, meta: EventMetaTags): string {
  const stripped = html
    .replace(EXISTING_TITLE_RE, '')
    .replace(EXISTING_DESCRIPTION_RE, '')
    .replace(EXISTING_OG_RE, '')
    .replace(EXISTING_TWITTER_RE, '');

  const block = buildMetaBlock(meta);
  if (HEAD_CLOSE_RE.test(stripped)) {
    return stripped.replace(HEAD_CLOSE_RE, () => `    ${block}\n  </head>`);
  }
  return `${block}\n${stripped}`;
}

export function createEventMetaService(
  options: EventMetaServiceOptions
): EventMetaService {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const maxCacheEntries = Math.max(1, options.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES);
  const now = options.now ?? (() => new Date());

  const cache = new Map<string, { event: OpenAjangEvent; cachedAtMs: number }>();
  const inFlight = new Map<string, Promise<OpenAjangEvent | null>>();

  function setCached(key: string, event: OpenAjangEvent, cachedAtMs: number): void {
    if (cache.has(key)) {
      cache.delete(key);
    } else if (cache.size >= maxCacheEntries) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(key, { event, cachedAtMs });
  }

  async function resolveMeta(
    eventUrl: string,
    canonicalOrigin: string
  ): Promise<EventMetaTags | null> {
    if (!isSafeHttpUrl(eventUrl)) {
      return null;
    }

    const trimmedUrl = eventUrl.trim();
    const cleanOrigin = canonicalOrigin.replace(/\/+$/, '');
    const canonicalUrl = `${cleanOrigin}/event?url=${encodeURIComponent(trimmedUrl)}`;
    const nowMs = now().getTime();

    const cached = cache.get(trimmedUrl);
    if (cached) {
      if (nowMs - cached.cachedAtMs < cacheTtlMs) {
        // Refresh insertion order for true LRU eviction.
        cache.delete(trimmedUrl);
        cache.set(trimmedUrl, cached);
        return buildEventMetaTags(cached.event, canonicalUrl);
      }
      cache.delete(trimmedUrl);
    }

    let pending = inFlight.get(trimmedUrl);
    if (!pending) {
      pending = (async (): Promise<OpenAjangEvent | null> => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const result = await Promise.race([
            options.retrieval.inspect(trimmedUrl),
            new Promise<null>((resolve) => {
              timer = setTimeout(() => resolve(null), timeoutMs);
            })
          ]);

          if (!result || result.kind !== 'event') {
            return null;
          }

          setCached(trimmedUrl, result.resolved.event, now().getTime());
          return result.resolved.event;
        } catch {
          return null;
        } finally {
          if (timer !== undefined) {
            clearTimeout(timer);
          }
          inFlight.delete(trimmedUrl);
        }
      })();
      inFlight.set(trimmedUrl, pending);
    }

    const event = await pending;
    return event ? buildEventMetaTags(event, canonicalUrl) : null;
  }

  return { resolveMeta };
}
