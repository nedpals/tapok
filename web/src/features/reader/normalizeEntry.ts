import type { FeedIssue, ParsedAtomEntry } from '@openajang/feeds/pure';
import type { SubscribedFeedRecord } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns true when a parsed Atom entry reports an ambiguous document link issue. */
export function isAmbiguousDocumentLink(entry: ParsedAtomEntry): boolean {
  return entry.issues.some((issue) => issue.code === 'ambiguous_document_link');
}

/** Derives a hostname for display from a feed's URL. */
export function feedSourceHost(feed: {
  feedUrl: string;
  finalUrl?: string;
}): string {
  const raw = feed.finalUrl || feed.feedUrl;
  try {
    return new URL(raw).hostname;
  } catch {
    return '';
  }
}

/**
 * Normalizes either a current `@openajang/feeds` `ParsedAtomEntry` or a legacy
 * Tapok `FeedEntrySummary` (from IndexedDB or `TapokBackupV1`) into a valid
 * `ParsedAtomEntry`.
 */
export function normalizeFeedEntry(raw: unknown, index = 0): ParsedAtomEntry {
  if (!isRecord(raw)) {
    return {
      index,
      id: null,
      idStatus: 'missing',
      categories: [],
      links: [],
      issues: [],
      usable: false,
    };
  }

  // Already in ParsedAtomEntry shape.
  if (
    Array.isArray(raw.issues) &&
    typeof raw.idStatus === 'string' &&
    Array.isArray(raw.links)
  ) {
    const entry = raw as unknown as ParsedAtomEntry;
    return typeof entry.index === 'number' ? entry : { ...entry, index };
  }

  // Legacy FeedEntrySummary shape:
  // { id, title, summary, updated, published, htmlUrl, documentUrl, ambiguousDocumentLinks }
  const id = typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : null;
  const title = typeof raw.title === 'string' ? raw.title : undefined;
  const summary = typeof raw.summary === 'string' ? raw.summary : undefined;
  const updated = typeof raw.updated === 'string' ? raw.updated : undefined;
  const published =
    typeof raw.published === 'string' ? raw.published : undefined;
  const documentUrl =
    typeof raw.documentUrl === 'string' && raw.documentUrl.length > 0
      ? raw.documentUrl
      : undefined;
  const eventUrl =
    typeof raw.eventUrl === 'string' && raw.eventUrl.length > 0
      ? raw.eventUrl
      : typeof raw.htmlUrl === 'string' && raw.htmlUrl.length > 0
        ? raw.htmlUrl
        : undefined;
  const ambiguous = raw.ambiguousDocumentLinks === true;

  const issues: FeedIssue[] = ambiguous
    ? [
        {
          code: 'ambiguous_document_link',
          severity: 'error',
          message:
            'Feed entry declares multiple distinct OpenAjang document links.',
        },
      ]
    : [];

  return {
    index,
    id,
    idStatus: id ? 'unverified' : 'missing',
    ...(title !== undefined ? { title } : {}),
    ...(summary !== undefined ? { summary } : {}),
    ...(updated !== undefined ? { updated } : {}),
    ...(published !== undefined ? { published } : {}),
    ...(documentUrl !== undefined ? { documentUrl } : {}),
    ...(eventUrl !== undefined ? { eventUrl } : {}),
    categories: [],
    links: [],
    issues,
    usable: Boolean(id && documentUrl && !ambiguous),
  };
}

/**
 * Normalizes all entries inside a `SubscribedFeedRecord` loaded from IndexedDB
 * or imported from a `TapokBackupV1` file.
 */
export function normalizeSubscribedFeed(
  feed: SubscribedFeedRecord
): SubscribedFeedRecord {
  if (!Array.isArray(feed.entries)) {
    return { ...feed, entries: [] };
  }
  return {
    ...feed,
    entries: feed.entries.map((item, idx) => ({
      ...item,
      entry: normalizeFeedEntry(item.entry, idx),
    })),
  };
}
