import { describe, expect, it } from 'vitest';
import type { OpenAjangEvent } from '@openajang/core';
import type { SavedEventRecord } from '@/features/reader/types';
import { deriveSourceAttribution } from './sourceAttribution';

function makeRecord(overrides?: {
  event?: Partial<OpenAjangEvent>;
  sourceBinding?: Partial<SavedEventRecord['sourceBinding']>;
  feedProvenance?: SavedEventRecord['feedProvenance'];
}): SavedEventRecord {
  const baseEvent: OpenAjangEvent = {
    openajang: '0.1',
    type: 'event',
    id: 'https://www.webdavao.org/events/meetup-1',
    url: 'https://www.webdavao.org/events/meetup-1',
    title: 'webDavao Monthly Meetup',
    status: 'scheduled',
    updated_at: '2026-11-01T08:00:00Z',
    starts_at: '2026-11-20T18:00:00+08:00',
    time_zone: 'Asia/Manila',
    organizer: {
      name: 'webDavao',
      url: 'https://www.webdavao.org',
    },
    location: {
      type: 'physical',
      physical: { name: 'The Annex', address: { locality: 'Davao City' } },
    },
    ...overrides?.event,
  };

  const docUrl =
    overrides?.sourceBinding?.documentUrl ??
    'https://www.webdavao.org/events/meetup-1.openajang.json';
  const declaredUrl =
    overrides?.sourceBinding?.declaredEventUrl ??
    'https://www.webdavao.org/events/meetup-1';

  return {
    id: baseEvent.id ?? docUrl,
    event: baseEvent,
    savedAt: '2026-11-01T09:00:00Z',
    sourceBinding: {
      suppliedUrl: declaredUrl,
      documentUrl: docUrl,
      documentOrigin: new URL(docUrl).origin,
      htmlEventUrl: null,
      declaredEventUrl: declaredUrl,
      trustLabel: 'source_linked',
      relationshipWarnings: [],
      redirectHistory: [],
      validators: {},
      verifiedAt: '2026-11-01T09:00:00Z',
      ...overrides?.sourceBinding,
    },
    feedProvenance: overrides?.feedProvenance ?? null,
    refreshState: {
      freshness: 'fresh',
      availability: 'active',
      lastCheckedAt: '2026-11-01T09:00:00Z',
      lastAttemptAt: '2026-11-01T09:00:00Z',
      lastHttpStatus: 200,
      lastOutcome: 'initial',
      lastError: null,
      consecutiveFailures: 0,
      nextRetryAfter: null,
    },
    validationWarnings: [],
    conflict: null,
    revisions: [],
    sourceHistory: [],
  };
}

describe('deriveSourceAttribution', () => {
  it('classifies native organizer websites as direct_organizer with normalized domain', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        feedProvenance: {
          feedId: 'webdavao',
          feedUrl: 'https://www.webdavao.org/events.atom',
          feedTitle: 'webDavao',
          feedRole: 'publisher',
          directoryRole: 'publisher',
          entryId: 'entry-1',
          entryUpdated: '2026-11-01T08:00:00Z',
          discoveredAt: '2026-11-01T09:00:00Z',
        },
      }),
    );

    expect(result).toMatchObject({
      kind: 'direct_organizer',
      cardSourceLabel: 'webdavao.org',
      detailLine: 'Published directly on webdavao.org.',
      typeLabel: 'Direct organizer site',
      originalHost: 'webdavao.org',
      documentHost: 'webdavao.org',
      sourcePlatform: null,
      publisherName: null,
    });
  });

  it('classifies converter feeds with sourcePlatform as bridged_listing', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        event: {
          organizer: { name: 'DurianPy' },
          publisher: { name: 'lintas' },
        },
        sourceBinding: {
          documentUrl: 'https://bridge.example/meetup/durianpy/1.json',
          documentOrigin: 'https://bridge.example',
          declaredEventUrl: 'https://www.meetup.com/durianpy/events/123/',
        },
        feedProvenance: {
          feedId: 'durianpy-meetup',
          feedUrl: 'https://bridge.example/meetup/durianpy.atom',
          feedTitle: 'DurianPy (Meetup)',
          feedRole: 'directory',
          directoryRole: 'converter',
          sourcePlatform: 'Meetup',
          entryId: 'entry-2',
          entryUpdated: '2026-11-01T08:00:00Z',
          discoveredAt: '2026-11-01T09:00:00Z',
        },
      }),
    );

    expect(result).toMatchObject({
      kind: 'bridged_listing',
      cardSourceLabel: 'Via Meetup bridge',
      detailLine:
        'Converted from meetup.com via lintas. Check the original listing for updates.',
      typeLabel: 'Bridged listing',
      originalHost: 'meetup.com',
      documentHost: 'bridge.example',
      sourcePlatform: 'Meetup',
      publisherName: 'lintas',
    });
  });

  it('falls back to declared host when bridged listing omits sourcePlatform and publisher', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        sourceBinding: {
          documentUrl: 'https://feeds.example.org/events/42.json',
          documentOrigin: 'https://feeds.example.org',
          declaredEventUrl: 'https://www.meetup.com/gdg-davao/events/42/',
        },
        feedProvenance: {
          feedId: 'gdg-bridge',
          feedUrl: 'https://feeds.example.org/gdg.atom',
          feedTitle: 'GDG Davao Feed',
          feedRole: 'directory',
          directoryRole: 'converter',
          entryId: 'entry-3',
          entryUpdated: '2026-11-01T08:00:00Z',
          discoveredAt: '2026-11-01T09:00:00Z',
        },
      }),
    );

    expect(result.kind).toBe('bridged_listing');
    expect(result.cardSourceLabel).toBe('Via bridge · meetup.com');
    expect(result.detailLine).toBe(
      'Converted from meetup.com via a third-party feed. Check the original listing for updates.',
    );
  });

  it('detects bridged listing from publisher name even without feedProvenance', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        event: {
          organizer: { name: 'DurianPy' },
          publisher: { name: 'Example Bridge' },
        },
        sourceBinding: {
          documentUrl: 'https://bridge.example.org/events/1.json',
          documentOrigin: 'https://bridge.example.org',
          declaredEventUrl: 'https://www.meetup.com/durianpy/events/1/',
        },
        feedProvenance: null,
      }),
    );

    expect(result.kind).toBe('bridged_listing');
    expect(result.cardSourceLabel).toBe('Via bridge · meetup.com');
    expect(result.detailLine).toBe(
      'Converted from meetup.com via Example Bridge. Check the original listing for updates.',
    );
  });

  it('classifies a converter named "lintas" with provenance method converted as bridged_listing without name-sniffing', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        event: {
          organizer: { name: 'DurianPy' },
          publisher: { name: 'lintas' },
          extensions: {
            'openajang:provenance-unstable': {
              method: 'converted',
              converted_by: 'lintas/0.1',
              sources: [
                {
                  url: 'https://www.meetup.com/durianpy/events/42/',
                  role: 'primary',
                  format: 'meetup',
                },
              ],
            },
          },
        },
        sourceBinding: {
          documentUrl: 'https://lintas.example/events/42.json',
          documentOrigin: 'https://lintas.example',
          declaredEventUrl: 'https://www.meetup.com/durianpy/events/42/',
        },
        feedProvenance: null,
      }),
    );

    expect(result).toMatchObject({
      kind: 'bridged_listing',
      cardSourceLabel: 'Via bridge · meetup.com',
      detailLine:
        'Converted from meetup.com via lintas. Check the original listing for updates.',
      typeLabel: 'Bridged listing',
      originalHost: 'meetup.com',
      documentHost: 'lintas.example',
      publisherName: 'lintas',
      provenanceMethod: 'converted',
    });
  });

  it('detects bridged listing on cross-origin directory feeds', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        sourceBinding: {
          documentUrl: 'https://directory.example.org/cached/event.json',
          documentOrigin: 'https://directory.example.org',
          declaredEventUrl: 'https://lu.ma/davao-build-night',
        },
        feedProvenance: {
          feedId: 'davao-dir',
          feedUrl: 'https://directory.example.org/events.atom',
          feedTitle: 'Davao Directory',
          feedRole: 'directory',
          directoryRole: 'directory',
          entryId: 'entry-4',
          entryUpdated: '2026-11-01T08:00:00Z',
          discoveredAt: '2026-11-01T09:00:00Z',
        },
      }),
    );

    expect(result.kind).toBe('bridged_listing');
    expect(result.cardSourceLabel).toBe('Via bridge · lu.ma');
  });

  it('classifies same-origin directory feeds as directory_listing', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        sourceBinding: {
          documentUrl: 'https://www.webdavao.org/events/meetup-1.json',
          documentOrigin: 'https://www.webdavao.org',
          declaredEventUrl: 'https://www.webdavao.org/events/meetup-1',
        },
        feedProvenance: {
          feedId: 'davao-directory',
          feedUrl: 'https://directory.davao.dev/events.atom',
          feedTitle: 'Davao Tech Directory',
          feedRole: 'directory',
          directoryRole: 'directory',
          entryId: 'entry-5',
          entryUpdated: '2026-11-01T08:00:00Z',
          discoveredAt: '2026-11-01T09:00:00Z',
        },
      }),
    );

    expect(result).toMatchObject({
      kind: 'directory_listing',
      cardSourceLabel: 'Via directory · webdavao.org',
      detailLine:
        'Listed via Davao Tech Directory from webdavao.org. Check the original listing for updates.',
      typeLabel: 'Directory listing',
    });
  });

  it('does not falsely label an organizer named Bridge Club as a bridge', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        event: {
          organizer: { name: 'Davao Bridge Club' },
          publisher: { name: 'Davao Bridge Club' },
        },
      }),
    );

    expect(result.kind).toBe('direct_organizer');
    expect(result.cardSourceLabel).toBe('webdavao.org');
  });

  it('treats community role on same origin as direct_organizer without fake claims or dashes', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        feedProvenance: {
          feedId: 'community-feed',
          feedUrl: 'https://www.webdavao.org/events.atom',
          feedTitle: 'webDavao',
          feedRole: 'publisher',
          directoryRole: 'community',
          entryId: 'entry-6',
          entryUpdated: '2026-11-01T08:00:00Z',
          discoveredAt: '2026-11-01T09:00:00Z',
        },
      }),
    );

    expect(result.kind).toBe('direct_organizer');
    for (const value of [
      result.cardSourceLabel,
      result.detailLine,
      result.typeLabel,
    ]) {
      expect(value).not.toMatch(/[\u2013\u2014]/);
      expect(value).not.toMatch(/\b(verified|official)\b/i);
    }
  });

  it('classifies direct shared links with provenance method converted as bridged_listing', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        event: {
          organizer: { name: 'DurianPy' },
          publisher: { name: 'Davao Event Relay' },
          extensions: {
            'openajang:provenance-unstable': {
              method: 'converted',
              sources: [
                {
                  url: 'https://www.meetup.com/durianpy/events/123/',
                  role: 'primary',
                  format: 'meetup',
                },
              ],
            },
          },
        },
        sourceBinding: {
          documentUrl: 'https://relay.example.org/events/123.json',
          documentOrigin: 'https://relay.example.org',
          declaredEventUrl: 'https://www.meetup.com/durianpy/events/123/',
        },
        feedProvenance: null,
      }),
    );

    expect(result).toMatchObject({
      kind: 'bridged_listing',
      cardSourceLabel: 'Via bridge · meetup.com',
      detailLine:
        'Converted from meetup.com via Davao Event Relay. Check the original listing for updates.',
      typeLabel: 'Bridged listing',
      provenanceMethod: 'converted',
    });
    for (const value of [
      result.cardSourceLabel,
      result.detailLine,
      result.typeLabel,
    ]) {
      expect(value).not.toMatch(/[\u2013\u2014]/);
      expect(value).not.toMatch(/\b(verified|official)\b/i);
    }
  });

  it('uses converted_by in detailLine when no distinct publisher is set', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        event: {
          organizer: { name: 'GDG Davao' },
          publisher: { name: 'GDG Davao' },
          extensions: {
            'openajang:provenance-unstable': {
              method: 'converted',
              converted_by: 'lintas/0.1',
              sources: [
                {
                  url: 'https://gdg.community.dev/events/details/abc/',
                  role: 'primary',
                },
              ],
            },
          },
        },
        sourceBinding: {
          documentUrl: 'https://feeds.example.org/gdg/abc.json',
          documentOrigin: 'https://feeds.example.org',
          declaredEventUrl: '',
        },
        feedProvenance: null,
      }),
    );

    expect(result).toMatchObject({
      kind: 'bridged_listing',
      originalHost: 'gdg.community.dev',
      publisherName: null,
      cardSourceLabel: 'Via bridge · gdg.community.dev',
      detailLine:
        'Converted from gdg.community.dev via lintas/0.1. Check the original listing for updates.',
      provenanceMethod: 'converted',
    });
    for (const value of [
      result.cardSourceLabel,
      result.detailLine,
      result.typeLabel,
    ]) {
      expect(value).not.toMatch(/[\u2013\u2014]/);
      expect(value).not.toMatch(/\b(verified|official)\b/i);
    }
  });

  it('classifies provenance method merged as bridged_listing with merged wording', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        event: {
          organizer: { name: 'AWS User Group Davao' },
          publisher: { name: 'Davao Community Digest' },
          extensions: {
            'openajang:provenance-unstable': {
              method: 'merged',
              sources: [
                {
                  url: 'https://www.meetup.com/aws-davao/events/1/',
                  role: 'primary',
                },
                {
                  url: 'https://luma.com/aws-davao-1',
                  role: 'supplemental',
                },
              ],
            },
          },
        },
        sourceBinding: {
          documentUrl: 'https://digest.example.org/aws-1.json',
          documentOrigin: 'https://digest.example.org',
          declaredEventUrl: 'https://www.meetup.com/aws-davao/events/1/',
        },
        feedProvenance: null,
      }),
    );

    expect(result).toMatchObject({
      kind: 'bridged_listing',
      cardSourceLabel: 'Via bridge · meetup.com',
      detailLine:
        'Merged from multiple sources via Davao Community Digest. Check the original listing for updates.',
      typeLabel: 'Bridged listing',
      provenanceMethod: 'merged',
    });
    for (const value of [
      result.cardSourceLabel,
      result.detailLine,
      result.typeLabel,
    ]) {
      expect(value).not.toMatch(/[\u2013\u2014]/);
      expect(value).not.toMatch(/\b(verified|official)\b/i);
    }
  });

  it('classifies provenance method editorial without feedProvenance as directory_listing', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        event: {
          organizer: { name: 'UX Davao' },
          publisher: { name: 'Davao Weekly Notes' },
          extensions: {
            'openajang:provenance-unstable': {
              method: 'editorial',
              sources: [
                {
                  url: 'https://uxdavao.org/events/oct-meetup',
                  role: 'primary',
                },
              ],
            },
          },
        },
        sourceBinding: {
          documentUrl: 'https://notes.example.org/ux-davao-oct.json',
          documentOrigin: 'https://notes.example.org',
          declaredEventUrl: 'https://uxdavao.org/events/oct-meetup',
        },
        feedProvenance: null,
      }),
    );

    expect(result).toMatchObject({
      kind: 'directory_listing',
      cardSourceLabel: 'Via directory · uxdavao.org',
      detailLine:
        'Compiled editorially from uxdavao.org via Davao Weekly Notes. Check the original listing for updates.',
      typeLabel: 'Directory listing',
      provenanceMethod: 'editorial',
    });
    for (const value of [
      result.cardSourceLabel,
      result.detailLine,
      result.typeLabel,
    ]) {
      expect(value).not.toMatch(/[\u2013\u2014]/);
      expect(value).not.toMatch(/\b(verified|official)\b/i);
    }
  });

  it('ignores malformed openajang:provenance-unstable gracefully', () => {
    const result = deriveSourceAttribution(
      makeRecord({
        event: {
          organizer: { name: 'webDavao' },
          publisher: { name: 'webDavao' },
          extensions: {
            'openajang:provenance-unstable': {
              method: 'converted',
              sources: [],
            },
          },
        },
        feedProvenance: null,
      }),
    );

    expect(result).toMatchObject({
      kind: 'direct_organizer',
      cardSourceLabel: 'webdavao.org',
      detailLine: 'Published directly on webdavao.org.',
      typeLabel: 'Direct organizer site',
      provenanceMethod: null,
    });
    for (const value of [
      result.cardSourceLabel,
      result.detailLine,
      result.typeLabel,
    ]) {
      expect(value).not.toMatch(/[\u2013\u2014]/);
      expect(value).not.toMatch(/\b(verified|official)\b/i);
    }
  });
});
