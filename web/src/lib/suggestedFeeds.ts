import {
  buildBuiltInDirectoryFeeds,
  buildBuiltInDirectoryManifest,
  isSafeHttpUrl,
  parseDirectoryManifest,
  type DirectoryFeedEntry,
  type DirectoryFeedRole,
  type DirectoryManifestV1,
} from '@shared/directory';
import { getDemoOrigin } from './samples';

export {
  parseDirectoryManifest,
  type DirectoryFeedEntry,
  type DirectoryFeedRole,
  type DirectoryManifestV1,
};

export type SuggestedFeed = DirectoryFeedEntry;

const DIRECTORY_CACHE_STORAGE_KEY = 'tapok:directory-cache:v1';
const memoryDirectoryCache = new Map<string, DirectoryManifestV1>();

export function getSuggestedFeeds(): DirectoryFeedEntry[] {
  return buildBuiltInDirectoryFeeds(getDemoOrigin());
}

export function getBuiltInDirectoryManifest(): DirectoryManifestV1 {
  return buildBuiltInDirectoryManifest(getDemoOrigin());
}

function canUseLocalStorage(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  );
}

function resolveConfiguredDirectoryUrl(
  directoryUrl?: string | null,
): string | null {
  const candidate =
    directoryUrl !== undefined
      ? directoryUrl
      : (import.meta.env?.VITE_DIRECTORY_URL as string | undefined) ?? null;
  if (!candidate) return null;
  const trimmed = candidate.trim();
  return isSafeHttpUrl(trimmed) ? trimmed : null;
}

export function hasConfiguredDirectoryUrl(
  directoryUrl?: string | null,
): boolean {
  return resolveConfiguredDirectoryUrl(directoryUrl) !== null;
}

export function readCachedDirectoryManifest(
  directoryUrl?: string | null,
): DirectoryManifestV1 | null {
  if (canUseLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(DIRECTORY_CACHE_STORAGE_KEY);
      if (!raw) return null;
      return parseDirectoryManifest(JSON.parse(raw));
    } catch {
      // Fall through to in-memory cache if localStorage is blocked (e.g. private mode).
    }
  }
  const resolvedUrl = resolveConfiguredDirectoryUrl(directoryUrl);
  return resolvedUrl ? (memoryDirectoryCache.get(resolvedUrl) ?? null) : null;
}

function writeCachedDirectoryManifest(
  manifest: DirectoryManifestV1,
  resolvedUrl: string,
): void {
  if (canUseLocalStorage()) {
    try {
      window.localStorage.setItem(
        DIRECTORY_CACHE_STORAGE_KEY,
        JSON.stringify(manifest),
      );
      return;
    } catch {
      // Fall through to in-memory cache if storage fails (private mode, quota exceeded).
    }
  }
  memoryDirectoryCache.set(resolvedUrl, manifest);
}

export async function fetchCommunityDirectory(
  directoryUrl?: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<DirectoryManifestV1> {
  const resolvedUrl = resolveConfiguredDirectoryUrl(directoryUrl);
  if (!resolvedUrl) {
    return getBuiltInDirectoryManifest();
  }

  try {
    const response = await fetchImpl(resolvedUrl, {
      method: 'GET',
      headers: {
        accept: 'application/json',
      },
    });
    if (!response.ok) {
      throw new Error(`Directory request failed with status ${response.status}`);
    }
    const json: unknown = await response.json();
    const parsed = parseDirectoryManifest(json);
    if (!parsed) {
      throw new Error('Directory manifest failed validation.');
    }
    writeCachedDirectoryManifest(parsed, resolvedUrl);
    return parsed;
  } catch (error) {
    const cached = readCachedDirectoryManifest(resolvedUrl);
    if (cached) {
      return cached;
    }
    throw error;
  }
}
