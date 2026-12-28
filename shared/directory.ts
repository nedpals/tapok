export type DirectoryFeedRole =
  | 'publisher'
  | 'converter'
  | 'directory'
  | 'community';

export interface DirectoryFeedEntry {
  id: string;
  title: string;
  description: string;
  feedUrl: string;
  websiteUrl?: string;
  host: string;
  tags: string[];
  role: DirectoryFeedRole;
  /** Optional upstream platform name for bridged/converted feeds (e.g. "Meetup", "GDG", "Luma"). */
  sourcePlatform?: string;
  isSample: boolean;
}

export interface DirectoryManifestV1 {
  version: 1;
  title: string;
  updated_at: string;
  feeds: DirectoryFeedEntry[];
}

const VALID_ROLES = new Set<DirectoryFeedRole>([
  'publisher',
  'converter',
  'directory',
  'community',
]);

function getHostFromUrl(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.trim().length === 0) return false;
  try {
    const parsed = new URL(raw);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function buildBuiltInDirectoryFeeds(origin: string): DirectoryFeedEntry[] {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const openWebUrl = `${cleanOrigin}/demo/events.atom`;
  const indieMakersUrl = `${cleanOrigin}/demo/indie-makers.atom`;

  return [
    {
      id: 'davao-open-web',
      title: 'Davao Open Web',
      description:
        'Community meetups, workshops, and open web gatherings in Davao.',
      feedUrl: openWebUrl,
      host: getHostFromUrl(openWebUrl),
      tags: ['Davao', 'Sample'],
      role: 'publisher',
      isSample: true,
    },
    {
      id: 'davao-indie-makers',
      title: 'Davao Indie Makers',
      description: 'Weekend build sessions and open source show-and-tells.',
      feedUrl: indieMakersUrl,
      host: getHostFromUrl(indieMakersUrl),
      tags: ['Davao', 'Sample'],
      role: 'publisher',
      isSample: true,
    },
  ];
}

export function buildBuiltInDirectoryManifest(origin: string): DirectoryManifestV1 {
  return {
    version: 1,
    title: 'Davao Tech Communities',
    updated_at: '2026-12-26T00:00:00Z',
    feeds: buildBuiltInDirectoryFeeds(origin),
  };
}

export function parseDirectoryManifest(raw: unknown): DirectoryManifestV1 | null {
  if (!isRecord(raw)) return null;
  if (raw.version !== 1) return null;
  if (!Array.isArray(raw.feeds)) return null;

  const title =
    typeof raw.title === 'string' && raw.title.trim().length > 0
      ? raw.title.trim()
      : 'Community Directory';
  const updated_at =
    typeof raw.updated_at === 'string' && raw.updated_at.trim().length > 0
      ? raw.updated_at.trim()
      : new Date().toISOString();

  const feeds: DirectoryFeedEntry[] = [];
  for (const item of raw.feeds) {
    if (!isRecord(item)) return null;
    if (typeof item.id !== 'string' || item.id.trim().length === 0) return null;
    if (typeof item.title !== 'string' || item.title.trim().length === 0) return null;
    if (!isSafeHttpUrl(item.feedUrl)) return null;
    if (item.websiteUrl !== undefined && !isSafeHttpUrl(item.websiteUrl)) {
      return null;
    }

    const role =
      typeof item.role === 'string' && VALID_ROLES.has(item.role as DirectoryFeedRole)
        ? (item.role as DirectoryFeedRole)
        : 'publisher';

    const host =
      typeof item.host === 'string' && item.host.trim().length > 0
        ? item.host.trim()
        : getHostFromUrl(item.feedUrl);

    const description =
      typeof item.description === 'string' ? item.description.trim() : '';

    const sourcePlatform =
      typeof item.sourcePlatform === 'string' && item.sourcePlatform.trim().length > 0
        ? item.sourcePlatform.trim()
        : undefined;

    const isSample = typeof item.isSample === 'boolean' ? item.isSample : false;

    const entry: DirectoryFeedEntry = {
      id: item.id.trim(),
      title: item.title.trim(),
      description,
      feedUrl: item.feedUrl.trim(),
      ...(typeof item.websiteUrl === 'string'
        ? { websiteUrl: item.websiteUrl.trim() }
        : {}),
      host,
      tags: normalizeTags(item.tags),
      role,
      ...(sourcePlatform ? { sourcePlatform } : {}),
      isSample,
    };

    feeds.push(entry);
  }

  return {
    version: 1,
    title,
    updated_at,
    feeds,
  };
}
