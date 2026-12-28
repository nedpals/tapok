import { isSafeHttpUrl } from '@shared/directory';
import { afterEach, assert, describe, expect, it, vi } from 'vitest';
import exampleManifestJson from '../../public/directory.davao.example.json';
import liveManifestJson from '../../public/directory.davao.json';
import {
  fetchCommunityDirectory,
  getBuiltInDirectoryManifest,
  hasConfiguredDirectoryUrl,
  parseDirectoryManifest,
  readCachedDirectoryManifest,
} from './suggestedFeeds';

describe('Davao directory manifests', () => {
  it.each([
    ['live', liveManifestJson],
    ['example', exampleManifestJson],
  ] as const)('loads a valid %s directory manifest', (_, raw) => {
    expect(typeof raw.updated_at).toBe('string');
    expect(Number.isFinite(Date.parse(raw.updated_at))).toBe(true);

    const manifest = parseDirectoryManifest(raw);
    assert(manifest, 'Expected a valid directory manifest');
    expect(manifest.feeds.length).toBeGreaterThan(0);
    expect(new Set(manifest.feeds.map((feed) => feed.id)).size).toBe(
      manifest.feeds.length,
    );
    expect(new Set(manifest.feeds.map((feed) => feed.feedUrl)).size).toBe(
      manifest.feeds.length,
    );

    for (const feed of manifest.feeds) {
      expect(feed.isSample, feed.id).toBe(false);
      expect(isSafeHttpUrl(feed.feedUrl), feed.id).toBe(true);
      if (feed.websiteUrl !== undefined) {
        expect(isSafeHttpUrl(feed.websiteUrl), feed.id).toBe(true);
      }
      expect(feed.title, feed.id).not.toMatch(/[\u2013\u2014]/);
      expect(feed.description, feed.id).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('keeps feed IDs and roles aligned between the example and live directories', () => {
    const live = parseDirectoryManifest(liveManifestJson);
    const example = parseDirectoryManifest(exampleManifestJson);
    assert(live && example, 'Expected both directory manifests to be valid');

    const liveRolesById = new Map(
      live.feeds.map((feed) => [
        feed.id,
        { role: feed.role, sourcePlatform: feed.sourcePlatform ?? null },
      ]),
    );
    const exampleRolesById = new Map(
      example.feeds.map((feed) => [
        feed.id,
        { role: feed.role, sourcePlatform: feed.sourcePlatform ?? null },
      ]),
    );

    expect(exampleRolesById).toEqual(liveRolesById);
  });
});

function createStorageStub() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('fetchCommunityDirectory and directory configuration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detects configured directory URLs safely', () => {
    expect(hasConfiguredDirectoryUrl('https://tapok.davao/directory.davao.json')).toBe(
      true,
    );
    expect(hasConfiguredDirectoryUrl('  https://tapok.davao/dir.json  ')).toBe(true);
    expect(hasConfiguredDirectoryUrl(null)).toBe(false);
    expect(hasConfiguredDirectoryUrl('')).toBe(false);
    expect(hasConfiguredDirectoryUrl('javascript:alert(1)')).toBe(false);
  });

  it('returns the built-in demo directory when no directory URL is configured', async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const manifest = await fetchCommunityDirectory(null, fetchSpy);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(manifest).toEqual(getBuiltInDirectoryManifest());
    expect(manifest.feeds.every((feed) => feed.isSample)).toBe(true);
  });

  it('throws instead of falling back to built-in demo feeds when a configured directory fails without cache', async () => {
    const localStorage = createStorageStub();
    vi.stubGlobal('window', { localStorage });

    await expect(
      fetchCommunityDirectory(
        'https://tapok.davao/uncached-failure.json',
        async () => new Response('Server error', { status: 503 }),
      ),
    ).rejects.toThrow(/status 503/);

    await expect(
      fetchCommunityDirectory(
        'https://tapok.davao/uncached-invalid.json',
        async () =>
          new Response(JSON.stringify({ version: 99, feeds: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    ).rejects.toThrow(/failed validation/);

    expect(readCachedDirectoryManifest()).toBeNull();
  });

  it('falls back to cached real directory manifest when a configured directory fails offline', async () => {
    const localStorage = createStorageStub();
    vi.stubGlobal('window', { localStorage });

    const fetched = await fetchCommunityDirectory(
      'https://tapok.davao/directory.davao.json',
      async () =>
        new Response(JSON.stringify(liveManifestJson), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );

    expect(fetched.feeds.every((feed) => !feed.isSample)).toBe(true);
    expect(readCachedDirectoryManifest()).toEqual(fetched);

    const fallback = await fetchCommunityDirectory(
      'https://tapok.davao/directory.davao.json',
      async () => {
        throw new Error('offline');
      },
    );

    expect(fallback).toEqual(fetched);
    expect(fallback.feeds.every((feed) => !feed.isSample)).toBe(true);
  });
});
