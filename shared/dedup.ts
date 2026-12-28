import { isSafeHttpUrl } from './directory.js';

export interface DedupCandidate<T> {
  /** Caller-owned payload preserved on the winning group result. */
  value: T;
  /** Canonical event identifier (e.g. `eventId(event)`). */
  eventId: string;
  /** Event's declared canonical URL (`event.url`), if any. */
  url?: string | null;
  /** Protocol-declared cross-links (`event.same_as`), if any. */
  sameAs?: readonly string[] | null;
  /** Display title of the source feed, used to populate `alsoInFeedTitles`. */
  feedTitle: string;
}

export interface DedupGroupResult<T> {
  /** Highest-priority candidate in the group according to `comparePriority`. */
  winner: T;
  /** Distinct feed titles from non-winning candidates (excluding the winner's `feedTitle`), sorted deterministically. */
  alsoInFeedTitles: string[];
  /** All candidates in the group sorted by `comparePriority` (winner is index 0). */
  members: T[];
}

export interface DeduplicateOptions<T> {
  /**
   * Winner priority comparator (negative means `a` has higher priority than `b`).
   */
  comparePriority: (a: T, b: T) => number;
}

function compareStrings(a: string, b: string): number {
  const lowerA = a.toLowerCase();
  const lowerB = b.toLowerCase();
  if (lowerA < lowerB) return -1;
  if (lowerA > lowerB) return 1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Normalizes a safe HTTP(S) URL for deterministic protocol cross-link comparison:
 * - rejects non-http(s) URLs, malformed URLs, and URLs with embedded credentials
 * - lowercases hostname and strips leading `www.`
 * - strips hash fragment
 * - strips trailing slash(es) on non-root pathnames
 */
export function normalizeDedupUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!isSafeHttpUrl(trimmed)) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  let hostname = parsed.hostname.toLowerCase();
  if (hostname.startsWith('www.') && hostname.length > 4) {
    hostname = hostname.slice(4);
  }

  const port = parsed.port ? `:${parsed.port}` : '';
  const pathname =
    parsed.pathname === '/' ? '/' : parsed.pathname.replace(/\/+$/, '') || '/';

  return `${parsed.protocol}//${hostname}${port}${pathname}${parsed.search}`;
}

class DisjointSet {
  private readonly parent: number[];
  private readonly rank: number[];

  constructor(size: number) {
    this.parent = Array.from({ length: size }, (_, i) => i);
    this.rank = new Array<number>(size).fill(0);
  }

  find(index: number): number {
    let root = index;
    while (this.parent[root] !== root) {
      root = this.parent[root];
    }
    let current = index;
    while (this.parent[current] !== root) {
      const next = this.parent[current];
      this.parent[current] = root;
      current = next;
    }
    return root;
  }

  union(a: number, b: number): void {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA === rootB) return;

    if (this.rank[rootA] < this.rank[rootB]) {
      this.parent[rootA] = rootB;
    } else if (this.rank[rootA] > this.rank[rootB]) {
      this.parent[rootB] = rootA;
    } else {
      this.parent[rootB] = rootA;
      this.rank[rootA] += 1;
    }
  }
}

/**
 * Deterministically groups protocol-linked event candidates using:
 * 1. Exact canonical `eventId` match.
 * 2. Safe HTTP(S) `same_as` cross-link reconciliation (matching normalized
 *    `same_as` against another candidate's normalized `url`, `eventId`, or
 *    `same_as`, closed transitively via union-find).
 *
 * Strictly never performs fuzzy matching on title, time, or venue.
 */
export function deduplicateEventCandidates<T>(
  candidates: readonly DedupCandidate<T>[],
  options: DeduplicateOptions<T>,
): DedupGroupResult<T>[] {
  const count = candidates.length;
  if (count === 0) return [];

  const uf = new DisjointSet(count);

  // Pass 1: exact canonical eventId matches.
  const firstByEventId = new Map<string, number>();
  for (let i = 0; i < count; i += 1) {
    const id = candidates[i].eventId;
    if (!id) continue;
    const existing = firstByEventId.get(id);
    if (existing !== undefined) {
      uf.union(existing, i);
    } else {
      firstByEventId.set(id, i);
    }
  }

  // Pass 2: collect normalized safe HTTP(S) `same_as` links and union any
  // candidates declaring the same normalized `same_as` URL.
  const firstBySameAs = new Map<string, number>();
  for (let i = 0; i < count; i += 1) {
    const links = candidates[i].sameAs;
    if (!links || links.length === 0) continue;
    for (const rawLink of links) {
      const normalized = normalizeDedupUrl(rawLink);
      if (!normalized) continue;
      const existing = firstBySameAs.get(normalized);
      if (existing !== undefined) {
        uf.union(existing, i);
      } else {
        firstBySameAs.set(normalized, i);
      }
    }
  }

  // Pass 3: connect any candidate whose normalized `url` or normalized HTTP(S)
  // `eventId` appears in another candidate's `same_as`.
  if (firstBySameAs.size > 0) {
    for (let i = 0; i < count; i += 1) {
      const normalizedUrl = normalizeDedupUrl(candidates[i].url);
      if (normalizedUrl) {
        const linked = firstBySameAs.get(normalizedUrl);
        if (linked !== undefined) {
          uf.union(linked, i);
        }
      }

      const normalizedEventIdUrl = normalizeDedupUrl(candidates[i].eventId);
      if (normalizedEventIdUrl) {
        const linked = firstBySameAs.get(normalizedEventIdUrl);
        if (linked !== undefined) {
          uf.union(linked, i);
        }
      }
    }
  }

  // Materialize groups preserving first-seen root order.
  const grouped = new Map<number, DedupCandidate<T>[]>();
  for (let i = 0; i < count; i += 1) {
    const root = uf.find(i);
    const list = grouped.get(root);
    if (list) {
      list.push(candidates[i]);
    } else {
      grouped.set(root, [candidates[i]]);
    }
  }

  const results: DedupGroupResult<T>[] = [];
  for (const group of grouped.values()) {
    group.sort((a, b) => options.comparePriority(a.value, b.value));
    const winner = group[0];
    const alsoSet = new Set<string>();
    for (let i = 1; i < group.length; i += 1) {
      const otherTitle = group[i].feedTitle;
      if (otherTitle && otherTitle !== winner.feedTitle) {
        alsoSet.add(otherTitle);
      }
    }

    results.push({
      winner: winner.value,
      alsoInFeedTitles: Array.from(alsoSet).sort(compareStrings),
      members: group.map((entry) => entry.value),
    });
  }

  return results;
}
