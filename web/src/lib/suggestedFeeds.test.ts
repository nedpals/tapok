import { isSafeHttpUrl } from '@shared/directory';
import { assert, describe, expect, it } from 'vitest';
import exampleManifestJson from '../../public/directory.davao.example.json';
import liveManifestJson from '../../public/directory.davao.json';
import { parseDirectoryManifest } from './suggestedFeeds';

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
