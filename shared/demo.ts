const DEMO_EVENT_ID_PREFIX = 'urn:openajang:demo:';

function extractHttpPathname(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = trimmed.startsWith('/')
      ? new URL(trimmed, 'http://tapok.local')
      : new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.pathname.toLowerCase();
  } catch {
    return null;
  }
}

export function isDemoUrl(url: string | null | undefined): boolean {
  const pathname = extractHttpPathname(url);
  if (!pathname) return false;
  return pathname === '/demo' || pathname.startsWith('/demo/');
}

export function isDemoEventId(id: string | null | undefined): boolean {
  if (typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase().startsWith(DEMO_EVENT_ID_PREFIX)) {
    return true;
  }
  const pathname = extractHttpPathname(trimmed);
  return pathname !== null && pathname.startsWith('/demo/');
}

export interface DemoEventCandidate {
  id?: string | null;
  url?: string | null;
  documentUrl?: string | null;
  feedUrl?: string | null;
  isSample?: boolean | null;
  event?: {
    id?: string | null;
    url?: string | null;
  } | null;
  sourceBinding?: {
    documentUrl?: string | null;
    suppliedUrl?: string | null;
    htmlEventUrl?: string | null;
    declaredEventUrl?: string | null;
  } | null;
  feedProvenance?: {
    feedId?: string | null;
    feedUrl?: string | null;
  } | null;
}

export function isDemoEventRecord(
  record: DemoEventCandidate | null | undefined,
): boolean {
  if (!record) return false;
  if (record.isSample === true) return true;

  return (
    isDemoEventId(record.id) ||
    isDemoEventId(record.event?.id) ||
    isDemoUrl(record.url) ||
    isDemoUrl(record.documentUrl) ||
    isDemoUrl(record.feedUrl) ||
    isDemoUrl(record.event?.url) ||
    isDemoUrl(record.sourceBinding?.documentUrl) ||
    isDemoUrl(record.sourceBinding?.suppliedUrl) ||
    isDemoUrl(record.sourceBinding?.htmlEventUrl) ||
    isDemoUrl(record.sourceBinding?.declaredEventUrl) ||
    isDemoUrl(record.feedProvenance?.feedUrl) ||
    isDemoUrl(record.feedProvenance?.feedId) ||
    isDemoEventId(record.feedProvenance?.feedId)
  );
}

export interface DemoFeedCandidate {
  feedUrl?: string | null;
  selfUrl?: string | null;
  htmlUrl?: string | null;
  feedId?: string | null;
}

export interface DemoDirectoryHint {
  isSample?: boolean | null;
}

export function isDemoFeedRecord(
  feed: DemoFeedCandidate | null | undefined,
  directoryEntry?: DemoDirectoryHint | null,
): boolean {
  if (directoryEntry?.isSample === true) return true;
  if (!feed) return false;

  return (
    isDemoUrl(feed.feedUrl) ||
    isDemoUrl(feed.selfUrl) ||
    isDemoUrl(feed.htmlUrl) ||
    isDemoUrl(feed.feedId) ||
    isDemoEventId(feed.feedId)
  );
}

export interface DemoSnapshotCandidate {
  events: readonly DemoEventCandidate[];
  feeds: readonly DemoFeedCandidate[];
}

export interface DemoSnapshotSummary {
  hasDemo: boolean;
  demoEventCount: number;
  demoFeedCount: number;
}

export function hasDemoDataInSnapshot(
  snapshot: DemoSnapshotCandidate,
  directoryByFeedUrl?: ReadonlyMap<string, DemoDirectoryHint>,
): DemoSnapshotSummary {
  let demoEventCount = 0;
  for (const event of snapshot.events) {
    if (isDemoEventRecord(event)) {
      demoEventCount += 1;
    }
  }

  let demoFeedCount = 0;
  for (const feed of snapshot.feeds) {
    const dirEntry =
      (feed.feedUrl ? directoryByFeedUrl?.get(feed.feedUrl) : undefined) ??
      (feed.selfUrl ? directoryByFeedUrl?.get(feed.selfUrl) : undefined);
    if (isDemoFeedRecord(feed, dirEntry)) {
      demoFeedCount += 1;
    }
  }

  return {
    hasDemo: demoEventCount > 0 || demoFeedCount > 0,
    demoEventCount,
    demoFeedCount,
  };
}
