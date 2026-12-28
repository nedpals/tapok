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

export function getSuggestedFeeds(): DirectoryFeedEntry[] {
  return buildBuiltInDirectoryFeeds(getDemoOrigin());
}

export function getBuiltInDirectoryManifest(): DirectoryManifestV1 {
  return buildBuiltInDirectoryManifest(getDemoOrigin());
}

function readCachedDirectoryManifest(): DirectoryManifestV1 | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DIRECTORY_CACHE_STORAGE_KEY);
    if (!raw) return null;
    return parseDirectoryManifest(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeCachedDirectoryManifest(manifest: DirectoryManifestV1): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DIRECTORY_CACHE_STORAGE_KEY,
      JSON.stringify(manifest),
    );
  } catch {
    // Ignore storage errors (private mode, quota exceeded, etc.).
  }
}

function resolveConfiguredDirectoryUrl(directoryUrl?: string | null): string | null {
  const candidate =
    directoryUrl !== undefined
      ? directoryUrl
      : (import.meta.env?.VITE_DIRECTORY_URL as string | undefined) ?? null;
  if (!candidate) return null;
  const trimmed = candidate.trim();
  return isSafeHttpUrl(trimmed) ? trimmed : null;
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
    writeCachedDirectoryManifest(parsed);
    return parsed;
  } catch {
    return readCachedDirectoryManifest() ?? getBuiltInDirectoryManifest();
  }
}
