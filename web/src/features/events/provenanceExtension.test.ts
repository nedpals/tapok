import { describe, expect, it } from 'vitest';
import { validateForConsumer, type OpenAjangEvent } from '@openajang/core';
import { buildPreviewDisplayModel } from './display';
import {
  formatProvenanceMethodLabel,
  formatProvenanceRoleLabel,
  parseEventProvenanceExtension,
  parseProvenanceExtensionValue,
  PROVENANCE_EXTENSION_KEY,
} from './provenanceExtension';
import { deriveTrustLabel } from './sourceUpdates';

function makeBaseEvent(overrides: Partial<OpenAjangEvent> = {}): OpenAjangEvent {
  return {
    openajang: '0.1',
    type: 'event',
    id: 'urn:example:davao-build-night',
    url: 'https://luma.com/3nzv58t2',
    title: 'Davao Build Night',
    status: 'scheduled',
    starts_at: '2027-06-15T18:00:00+08:00',
    location: {
      type: 'physical',
      physical: {
        name: 'Community Hub',
        address: { locality: 'Davao City', country: 'PH' },
      },
    },
    organizer: { name: 'Davao Open Web' },
    publisher: { name: 'lintas' },
    updated_at: '2027-05-01T08:00:00Z',
    ...overrides,
  };
}

describe('openajang:provenance-unstable parser', () => {
  it('returns null when extensions or the provenance key is omitted', () => {
    expect(parseEventProvenanceExtension(makeBaseEvent())).toBeNull();
    expect(
      parseEventProvenanceExtension(
        makeBaseEvent({ extensions: { 'org.example:other-v1': { ok: true } } }),
      ),
    ).toBeNull();
  });

  it('parses valid converted, editorial, merged, and forward-compatible payloads', () => {
    const converted = parseProvenanceExtensionValue({
      method: 'converted',
      sources: [
        {
          url: 'https://luma.com/3nzv58t2',
          role: 'primary',
          format: 'html',
          upstream_modified_at: '2026-09-12T04:30:00Z',
        },
      ],
      converted_by: 'lintas/0.1.0',
      note: 'Converted from public event page; organizer does not host OpenAjang JSON.',
    });
    expect(converted).toEqual({
      method: 'converted',
      sources: [
        {
          url: 'https://luma.com/3nzv58t2',
          role: 'primary',
          format: 'html',
          upstreamModifiedAt: '2026-09-12T04:30:00Z',
        },
      ],
      conflictedFields: [],
      convertedBy: 'lintas/0.1.0',
      note: 'Converted from public event page; organizer does not host OpenAjang JSON.',
    });
    expect(formatProvenanceMethodLabel(converted!.method)).toBe('Converted listing');
    expect(formatProvenanceRoleLabel(converted!.sources[0]?.role)).toBe('Primary source');

    const offlineEditorial = parseProvenanceExtensionValue({
      method: 'editorial',
      note: 'Curated from a public community poster; no canonical upstream feed available.',
    });
    expect(offlineEditorial).toEqual({
      method: 'editorial',
      sources: [],
      conflictedFields: [],
      note: 'Curated from a public community poster; no canonical upstream feed available.',
    });
    expect(formatProvenanceMethodLabel('editorial')).toBe('Editorial listing');

    const mergedConflicting = parseProvenanceExtensionValue({
      method: 'merged',
      sources: [
        { url: 'https://luma.com/3nzv58t2', role: 'primary', format: 'html' },
        {
          url: 'https://listings.example.net/webdavao-2026',
          role: 'conflicting',
          format: 'schema.org',
          upstream_modified_at: '2026-09-15T10:00:00.123456+08:00',
        },
      ],
      conflicted_fields: ['starts_at', 'location.physical.name'],
      note: 'Secondary listing reports a later start time and different room.',
      revision_note_id: 'rev-2',
    });
    expect(mergedConflicting).toEqual({
      method: 'merged',
      sources: [
        { url: 'https://luma.com/3nzv58t2', role: 'primary', format: 'html' },
        {
          url: 'https://listings.example.net/webdavao-2026',
          role: 'conflicting',
          format: 'schema.org',
          upstreamModifiedAt: '2026-09-15T10:00:00.123456+08:00',
        },
      ],
      conflictedFields: ['starts_at', 'location.physical.name'],
      note: 'Secondary listing reports a later start time and different room.',
    });
    expect(formatProvenanceMethodLabel('merged')).toBe('Merged listing');
    expect(formatProvenanceRoleLabel('conflicting')).toBe('Conflicting source');
    expect(formatProvenanceRoleLabel('supplemental')).toBe('Supplemental source');
  });

  it('ignores the entire malformed extension value without affecting core event validity', () => {
    const malformedValues: Array<{ name: string; value: unknown }> = [
      { name: 'null value', value: null },
      { name: 'forbidden native method', value: { method: 'native' } },
      { name: 'converted without sources', value: { method: 'converted' } },
      {
        name: 'merged with only one source',
        value: {
          method: 'merged',
          sources: [{ url: 'https://events.example.org/summit', role: 'primary' }],
        },
      },
      {
        name: 'editorial with empty sources array',
        value: { method: 'editorial', sources: [] },
      },
      {
        name: 'conflicted_fields without a conflicting source role',
        value: {
          method: 'merged',
          sources: [
            { url: 'https://events.example.org/summit', role: 'primary' },
            { url: 'https://listings.example.net/summit', role: 'supplemental' },
          ],
          conflicted_fields: ['starts_at'],
        },
      },
      {
        name: 'multiple primary sources',
        value: {
          method: 'merged',
          sources: [
            { url: 'https://events.example.org/summit', role: 'primary' },
            { url: 'https://listings.example.net/summit', role: 'primary' },
          ],
        },
      },
      {
        name: 'duplicate source URLs after discovery normalization',
        value: {
          method: 'merged',
          sources: [
            { url: 'https://EVENTS.EXAMPLE.ORG:443/summit#top', role: 'primary' },
            { url: 'https://events.example.org/summit', role: 'supplemental' },
          ],
        },
      },
      {
        name: 'duplicate source URLs via percent-encoded dot segments',
        value: {
          method: 'merged',
          sources: [
            { url: 'https://events.example.org/a/%2e%2e/summit', role: 'primary' },
            { url: 'https://events.example.org/summit', role: 'supplemental' },
          ],
        },
      },
      {
        name: 'source URL with credentials',
        value: {
          method: 'converted',
          sources: [{ url: 'https://user:pass@events.example.org/summit' }],
        },
      },
      {
        name: 'source URL with non-HTTP scheme',
        value: {
          method: 'converted',
          sources: [{ url: 'javascript:alert(1)' }],
        },
      },
      {
        name: 'invalid upstream_modified_at without offset',
        value: {
          method: 'converted',
          sources: [
            {
              url: 'https://events.example.org/summit',
              upstream_modified_at: '2026-09-12T04:30:00',
            },
          ],
        },
      },
      {
        name: 'invalid upstream_modified_at with -00:00 offset',
        value: {
          method: 'converted',
          sources: [
            {
              url: 'https://events.example.org/summit',
              upstream_modified_at: '2026-09-12T04:30:00-00:00',
            },
          ],
        },
      },
      {
        name: 'invalid upstream_modified_at with leap second :60',
        value: {
          method: 'converted',
          sources: [
            {
              url: 'https://events.example.org/summit',
              upstream_modified_at: '2026-09-12T04:30:60Z',
            },
          ],
        },
      },
      { name: 'blank note with BOM', value: { method: 'editorial', note: '   \uFEFF  ' } },
      {
        name: 'blank format string',
        value: {
          method: 'converted',
          sources: [{ url: 'https://events.example.org/summit', format: ' \t ' }],
        },
      },
      {
        name: 'blank converted_by with ASCII control separators',
        value: {
          method: 'converted',
          sources: [{ url: 'https://events.example.org/summit' }],
          converted_by: '\u001C\u001F',
        },
      },
      {
        name: 'blank item in conflicted_fields',
        value: {
          method: 'merged',
          sources: [
            { url: 'https://events.example.org/summit', role: 'primary' },
            { url: 'https://listings.example.net/summit', role: 'conflicting' },
          ],
          conflicted_fields: ['   '],
        },
      },
      {
        name: 'duplicate items in conflicted_fields',
        value: {
          method: 'merged',
          sources: [
            { url: 'https://events.example.org/summit', role: 'primary' },
            { url: 'https://listings.example.net/summit', role: 'conflicting' },
          ],
          conflicted_fields: ['starts_at', 'starts_at'],
        },
      },
      {
        name: 'empty conflicted_fields array',
        value: {
          method: 'merged',
          sources: [
            { url: 'https://events.example.org/summit', role: 'primary' },
            { url: 'https://listings.example.net/summit', role: 'conflicting' },
          ],
          conflicted_fields: [],
        },
      },
    ];

    for (const item of malformedValues) {
      const event = makeBaseEvent({
        extensions: { [PROVENANCE_EXTENSION_KEY]: item.value },
      });
      // Core event stays valid even when the extension is malformed.
      expect(validateForConsumer(event).valid, item.name).toBe(true);
      // Entire malformed value is ignored (no partial cherry-picking).
      expect(parseEventProvenanceExtension(event), item.name).toBeNull();
    }
  });

  it('never upgrades unverified sourceRelationship to source_linked when provenance extension is present', () => {
    const event = makeBaseEvent({
      extensions: {
        [PROVENANCE_EXTENSION_KEY]: {
          method: 'converted',
          sources: [
            {
              url: 'https://luma.com/3nzv58t2',
              role: 'primary',
              format: 'html',
            },
          ],
          converted_by: 'lintas/0.1.0',
          note: 'Unofficial conversion.',
        },
      },
    });

    const model = buildPreviewDisplayModel({
      event,
      provenance: {
        suppliedUrl: 'https://bridge.example/events/luma/abc.json',
        finalFetchedUrl: 'https://bridge.example/events/luma/abc.json',
        documentUrl: 'https://bridge.example/events/luma/abc.json',
        declaredEventUrl: 'https://luma.com/3nzv58t2',
        retrievedAt: '2027-05-01T09:00:00Z',
        sourceHost: 'bridge.example',
        redirectHistory: [],
        viaDiscovery: false,
        contentType: 'application/vnd.openajang+json',
        validators: {},
      },
      sourceRelationship: 'unverified',
      relationshipWarnings: [],
      validationWarnings: [],
    });

    expect(model.record.sourceBinding.trustLabel).toBe('unverified_source');
    expect(model.record.sourceBinding.sourceRelationship).toBe('unverified');
    expect(model.disclosedProvenance?.method).toBe('converted');

    // Explicit sourceRelationship: 'unverified' takes precedence even if viaDiscovery were true.
    expect(deriveTrustLabel({ viaDiscovery: true }, [], 'unverified')).toBe(
      'unverified_source',
    );
    expect(deriveTrustLabel({ viaDiscovery: false }, [], 'source-linked')).toBe(
      'source_linked',
    );
    expect(
      deriveTrustLabel({ viaDiscovery: true }, ['Event URL mismatch'], 'source-linked'),
    ).toBe('unverified_source');
  });
});
