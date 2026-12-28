import { describe, expect, it } from 'vitest';
import { deriveUrlBarViewState } from './urlBarState';

const baseInput = {
  validationError: null,
  inspecting: false,
  inspectError: null,
  inspectData: null,
  submitting: false,
  subscribeError: null,
};

describe('deriveUrlBarViewState', () => {
  it('derives input, inspecting, validation, and lookup error states', () => {
    expect(deriveUrlBarViewState(baseInput)).toEqual({
      kind: 'input',
      error: null,
    });

    expect(
      deriveUrlBarViewState({ ...baseInput, inspecting: true }),
    ).toEqual({ kind: 'inspecting' });

    expect(
      deriveUrlBarViewState({
        ...baseInput,
        validationError: 'Paste a link.',
      }),
    ).toEqual({
      kind: 'input',
      error: { title: null, message: 'Paste a link.' },
    });

    expect(
      deriveUrlBarViewState({
        ...baseInput,
        validationError: 'Paste a link.',
        inspectError: 'Network failed',
      }),
    ).toEqual({
      kind: 'input',
      error: { title: null, message: 'Paste a link.' },
    });

    expect(
      deriveUrlBarViewState({
        ...baseInput,
        inspectError: 'Network failed',
      }),
    ).toEqual({
      kind: 'input',
      error: { title: 'Could not check this link', message: 'Network failed' },
    });
  });

  it('derives unsupported and feed preview states including subscribe errors', () => {
    const unsupported = {
      kind: 'unsupported' as const,
      suppliedUrl: 'https://example.org',
      finalUrl: 'https://example.org',
      sourceHost: 'example.org',
      code: 'no_openajang_found' as const,
      message: 'Not found',
    };
    expect(
      deriveUrlBarViewState({ ...baseInput, inspectData: unsupported }),
    ).toEqual({ kind: 'unsupported', response: unsupported });

    const feed = {
      kind: 'atom' as const,
      id: 'https://example.org/events.atom',
      title: 'Example Events',
      updated: '2026-10-29T08:00:00Z',
      feedUrl: 'https://example.org/events.atom',
      finalUrl: 'https://example.org/events.atom',
      inferredRole: 'publisher' as const,
      entries: [],
      totalEntries: 0,
      truncated: false,
      omittedEntries: 0,
      issues: [],
    };
    const feedData = {
      kind: 'feed' as const,
      suppliedUrl: feed.feedUrl,
      fetchedAt: '2026-10-30T04:00:00Z',
      validators: {},
      feed,
    };

    expect(
      deriveUrlBarViewState({
        ...baseInput,
        inspectData: feedData,
        submitting: true,
      }),
    ).toEqual({
      kind: 'feed_preview',
      feed,
      submitting: true,
      error: null,
    });

    expect(
      deriveUrlBarViewState({
        ...baseInput,
        inspectData: feedData,
        subscribeError: 'Could not follow',
      }),
    ).toEqual({
      kind: 'feed_preview',
      feed,
      submitting: false,
      error: { title: null, message: 'Could not follow' },
    });
  });
});
