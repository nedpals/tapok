import { describe, expect, it } from 'vitest';
import type { InspectResponse } from '@shared/contracts';
import {
  createInitialInspectorState,
  inspectorReducer,
  normalizeInspectUrl,
} from './inspectorMachine';

const SAMPLE_FEED_RESPONSE: Extract<InspectResponse, { kind: 'feed' }> = {
  kind: 'feed',
  suppliedUrl: 'https://davaojs.org/events.atom',
  fetchedAt: '2026-10-30T04:00:00Z',
  validators: {},
  feed: {
    kind: 'atom',
    id: 'https://davaojs.org/events.atom',
    title: 'DavaoJS',
    updated: '2026-10-29T08:00:00Z',
    author: { name: 'DavaoJS' },
    selfUrl: 'https://davaojs.org/events.atom',
    alternateUrl: 'https://davaojs.org',
    feedUrl: 'https://davaojs.org/events.atom',
    finalUrl: 'https://davaojs.org/events.atom',
    inferredRole: 'publisher',
    entries: [],
    totalEntries: 0,
    truncated: false,
    omittedEntries: 0,
    issues: [],
  },
};

const SAMPLE_EVENT_RESPONSE: Extract<InspectResponse, { kind: 'event' }> = {
  kind: 'event',
  suppliedUrl: 'https://davaojs.org/events/nov/',
  resolved: {
    event: {
      openajang: '0.1',
      type: 'event',
      id: 'https://davaojs.org/events/nov',
      url: 'https://davaojs.org/events/nov/',
      title: 'DavaoJS Nov',
      status: 'scheduled',
      updated_at: '2026-10-29T08:00:00Z',
      starts_at: '2026-11-14T18:00:00+08:00',
      organizer: { name: 'DavaoJS' },
      location: { type: 'virtual', virtual: { name: 'Meet' } },
    },
    provenance: {
      suppliedUrl: 'https://davaojs.org/events/nov/',
      finalFetchedUrl: 'https://davaojs.org/events/nov/event.openajang.json',
      documentUrl: 'https://davaojs.org/events/nov/event.openajang.json',
      declaredEventUrl: 'https://davaojs.org/events/nov/',
      viaDiscovery: true,
      retrievedAt: '2026-10-30T04:00:00Z',
      sourceHost: 'davaojs.org',
      redirectHistory: [],
      contentType: 'application/vnd.openajang+json',
      validators: {},
    },
    relationshipWarnings: [],
    validationWarnings: [],
  },
  discoveredFeeds: [],
};

describe('inspectorMachine', () => {
  it('normalizes bare domains to https:// while preserving existing schemes', () => {
    expect(normalizeInspectUrl('  davaojs.org/events.atom ')).toBe(
      'https://davaojs.org/events.atom',
    );
    expect(normalizeInspectUrl('http://localhost:4321/demo/events.atom')).toBe(
      'http://localhost:4321/demo/events.atom',
    );
    expect(normalizeInspectUrl('   ')).toBe('');
  });

  it('transitions input -> inspecting -> feed_preview -> event_preview and pops back cleanly', () => {
    let state = createInitialInspectorState();
    expect(state.kind).toBe('input');

    state = inspectorReducer(state, {
      type: 'set_input',
      value: 'davaojs.org/events.atom',
    });
    state = inspectorReducer(state, {
      type: 'start_inspect',
      url: 'https://davaojs.org/events.atom',
    });
    expect(state.kind).toBe('inspecting');

    state = inspectorReducer(state, {
      type: 'inspect_succeeded',
      response: SAMPLE_FEED_RESPONSE,
    });
    expect(state.kind).toBe('feed_preview');

    // Drill into an event entry from the feed preview.
    state = inspectorReducer(state, {
      type: 'start_inspect',
      url: 'https://davaojs.org/events/nov/event.openajang.json',
    });
    expect(state.kind).toBe('inspecting');
    if (state.kind === 'inspecting') {
      expect(state.returnFeed).toEqual(SAMPLE_FEED_RESPONSE);
    }

    state = inspectorReducer(state, {
      type: 'inspect_succeeded',
      response: SAMPLE_EVENT_RESPONSE,
    });
    expect(state.kind).toBe('event_preview');
    if (state.kind === 'event_preview') {
      expect(state.returnFeed).toEqual(SAMPLE_FEED_RESPONSE);
    }

    // First Back returns to feed_preview; second Back returns to input.
    state = inspectorReducer(state, { type: 'back' });
    expect(state.kind).toBe('feed_preview');

    state = inspectorReducer(state, { type: 'back' });
    expect(state.kind).toBe('input');
    expect(state.urlInput).toBe('davaojs.org/events.atom');
  });

  it('handles unsupported and error responses with clean recovery back to input', () => {
    let state = createInitialInspectorState('https://lu.ma/test');
    state = inspectorReducer(state, {
      type: 'start_inspect',
      url: 'https://lu.ma/test',
    });
    state = inspectorReducer(state, {
      type: 'inspect_succeeded',
      response: {
        kind: 'unsupported',
        suppliedUrl: 'https://lu.ma/test',
        finalUrl: 'https://lu.ma/test',
        sourceHost: 'lu.ma',
        code: 'no_openajang_found',
        message: 'No feed found',
      },
    });
    expect(state.kind).toBe('unsupported');

    state = inspectorReducer(state, {
      type: 'start_inspect',
      url: 'https://broken.example',
      returnFeed: null,
    });
    state = inspectorReducer(state, {
      type: 'inspect_failed',
      message: 'Network timeout',
    });
    expect(state.kind).toBe('error');
    if (state.kind === 'error') {
      expect(state.message).toBe('Network timeout');
    }

    state = inspectorReducer(state, { type: 'reset' });
    expect(state).toEqual({
      kind: 'input',
      urlInput: '',
      validationError: null,
    });
  });
});
