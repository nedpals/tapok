import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpenAjangEvent } from '@openajang/core';
import type { RetrievalProvenance } from '@openajang/resolver';
import { createFakeRetrievalAdapter } from '@/features/reader/adapters/fakeRetrieval';
import { createMemoryStorageAdapter } from '@/features/reader/adapters/memoryStorage';
import {
  DISCOVER_CACHE_STORAGE_KEY,
  createReaderEngine,
  readerKeys,
} from '@/features/reader';
import { getSuggestedFeeds } from '@/lib/suggestedFeeds';
import { createTapokQueryClient } from './queryClient';
import { App } from './App';

const FIXED_NOW = new Date('2026-10-30T04:00:00Z');

function makeEvent(overrides: Partial<OpenAjangEvent> = {}): OpenAjangEvent {
  return {
    openajang: '0.1',
    type: 'event',
    id: 'https://davaojs.org/events/nov-meetup',
    url: 'https://davaojs.org/events/nov-meetup/',
    title: 'DavaoJS November Meetup',
    summary: 'Monthly JavaScript talks and lightning demos.',
    description:
      'First paragraph about the meetup.\n\nSecond paragraph with schedule notes.',
    status: 'scheduled',
    updated_at: '2026-10-29T08:00:00Z',
    starts_at: '2026-11-14T18:00:00+08:00',
    ends_at: '2026-11-14T21:00:00+08:00',
    time_zone: 'Asia/Manila',
    organizer: {
      name: 'DavaoJS',
      url: 'https://davaojs.org',
    },
    location: {
      type: 'physical',
      physical: {
        name: 'Coffee Spot',
        address: {
          street: '123 Bonifacio St',
          locality: 'Davao City',
          country: 'PH',
        },
      },
    },
    registration: {
      required: true,
      status: 'open',
      url: 'https://tickets.davaojs.org/nov-meetup',
    },
    tickets: [
      {
        id: 'community-entry',
        name: 'Community Entry',
        price: { amount: '0', currency: 'PHP' },
        availability: 'available',
      },
    ],
    ...overrides,
  };
}

function makeProvenance(
  overrides: Partial<RetrievalProvenance> = {},
): RetrievalProvenance {
  return {
    suppliedUrl: 'https://davaojs.org/events/nov-meetup/',
    finalFetchedUrl: 'https://davaojs.org/events/nov-meetup/event.openajang.json',
    documentUrl: 'https://davaojs.org/events/nov-meetup/event.openajang.json',
    declaredEventUrl: 'https://davaojs.org/events/nov-meetup/',
    viaDiscovery: true,
    retrievedAt: FIXED_NOW.toISOString(),
    sourceHost: 'davaojs.org',
    redirectHistory: [],
    contentType: 'application/vnd.openajang+json',
    validators: { etag: '"v1"' },
    ...overrides,
  };
}

describe('Tapok UI integration flows', () => {
  const originalOnLineDescriptor = Object.getOwnPropertyDescriptor(
    window.navigator,
    'onLine',
  );

  beforeEach(() => {
    window.localStorage.removeItem(DISCOVER_CACHE_STORAGE_KEY);
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      get: () => true,
    });
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(DISCOVER_CACHE_STORAGE_KEY);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (originalOnLineDescriptor) {
      Object.defineProperty(window.navigator, 'onLine', originalOnLineDescriptor);
    }
  });

  it('1. First visit at / renders All Davao events immediately without requiring a follow first, and Following tab shows starter pack + directory cards', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const [openWebSuggested] = getSuggestedFeeds();
    const sampleDocUrl =
      'https://davaoopenweb.org/events/pycon-davao-2026.openajang.json';
    const sampleEvent = makeEvent({
      id: 'https://davaoopenweb.org/events/pycon-davao-2026',
      url: 'https://davaoopenweb.org/events/pycon-davao-2026/',
      title: 'PyCon Davao 2026',
      organizer: { name: 'Davao Open Web', url: 'https://davaoopenweb.org' },
    });

    retrieval.setInspect(openWebSuggested.feedUrl, {
      kind: 'feed',
      suppliedUrl: openWebSuggested.feedUrl,
      fetchedAt: FIXED_NOW.toISOString(),
      validators: {},
      feed: {
        kind: 'atom',
        id: 'https://davaoopenweb.org/events.atom',
        title: 'Davao Open Web',
        updated: '2026-10-29T08:00:00Z',
        author: { name: 'Davao Open Web' },
        selfUrl: openWebSuggested.feedUrl,
        alternateUrl: 'https://davaoopenweb.org',
        feedUrl: openWebSuggested.feedUrl,
        finalUrl: openWebSuggested.feedUrl,
        inferredRole: 'publisher',
        totalEntries: 1,
        truncated: false,
        omittedEntries: 0,
        issues: [],
        entries: [
          {
            index: 0,
            id: sampleEvent.id!,
            idStatus: 'origin-matched',
            title: sampleEvent.title,
            summary: sampleEvent.summary,
            updated: sampleEvent.updated_at,
            eventUrl: sampleEvent.url,
            documentUrl: sampleDocUrl,
            categories: [],
            links: [],
            issues: [],
            usable: true,
          },
        ],
      },
    });

    retrieval.setInspect(sampleDocUrl, {
      kind: 'event',
      suppliedUrl: sampleDocUrl,
      resolved: {
        event: sampleEvent,
        provenance: makeProvenance({
          suppliedUrl: sampleDocUrl,
          documentUrl: sampleDocUrl,
          finalFetchedUrl: sampleDocUrl,
          declaredEventUrl: sampleEvent.url,
          sourceHost: 'davaoopenweb.org',
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    // First visit defaults to All Davao and immediately displays the sample event without following first.
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'All Davao' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('PyCon Davao 2026')).toBeInTheDocument();
    expect(screen.getByText('Sample data')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Following' }));

    expect(
      await screen.findByRole('heading', { name: 'Follow communities' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Follow all Davao communities' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add any link' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Browse' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Davao Open Web')).toBeInTheDocument();
    expect(screen.getByText('Davao Indie Makers')).toBeInTheDocument();
    expect(screen.queryByText('Organizer site')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sample' })).toBeInTheDocument();

    const followButtons = screen.getAllByRole('button', {
      name: /^Follow Davao /,
    });
    expect(followButtons.length).toBe(2);

    await user.click(followButtons[0]);

    expect(
      await screen.findByRole('button', { name: 'All communities' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Add a group or event link/i }),
    ).not.toBeInTheDocument();
  });

  it('2. Following a suggested feed keeps UrlBar visible, renders filter pills, Save action, and /event preview', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const feedUrl = 'https://davaoopenweb.org/events.atom';
    const docUrl = 'https://davaoopenweb.org/events/css-conf.openajang.json';
    const ev = makeEvent({
      id: 'https://davaoopenweb.org/events/css-conf',
      url: 'https://davaoopenweb.org/events/css-conf/',
      title: 'Davao CSS Day',
      organizer: { name: 'Davao Open Web', url: 'https://davaoopenweb.org' },
    });

    retrieval.setFeed(feedUrl, {
      outcome: 'updated',
      status: 200,
      fetchedAt: FIXED_NOW.toISOString(),
      validators: {},
      feed: {
        kind: 'atom',
        id: feedUrl,
        title: 'Davao Open Web',
        updated: '2026-10-29T08:00:00Z',
        author: { name: 'Davao Open Web' },
        selfUrl: feedUrl,
        alternateUrl: 'https://davaoopenweb.org',
        feedUrl,
        finalUrl: feedUrl,
        inferredRole: 'publisher',
        totalEntries: 1,
        truncated: false,
        omittedEntries: 0,
        issues: [],
        entries: [
          {
            index: 0,
            id: ev.id!,
            idStatus: 'origin-matched',
            title: ev.title,
            summary: ev.summary,
            updated: ev.updated_at,
            eventUrl: ev.url,
            documentUrl: docUrl,
            categories: [],
            links: [],
            issues: [],
            usable: true,
          },
        ],
      },
    });

    retrieval.setInspect(docUrl, {
      kind: 'event',
      suppliedUrl: docUrl,
      resolved: {
        event: ev,
        provenance: makeProvenance({
          suppliedUrl: docUrl,
          documentUrl: docUrl,
          finalFetchedUrl: docUrl,
          declaredEventUrl: ev.url,
          sourceHost: 'davaoopenweb.org',
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.subscribeFeed({
      kind: 'atom',
      id: feedUrl,
      title: 'Davao Open Web',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'Davao Open Web' },
      selfUrl: feedUrl,
      alternateUrl: 'https://davaoopenweb.org',
      feedUrl,
      finalUrl: feedUrl,
      inferredRole: 'publisher',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: ev.id!,
          idStatus: 'origin-matched',
          title: ev.title,
          summary: ev.summary,
          updated: ev.updated_at,
          eventUrl: ev.url,
          documentUrl: docUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });

    const history = createMemoryHistory({ initialEntries: ['/?view=following'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Add a group or event link/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'All communities' }),
    ).toBeInTheDocument();

    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'Manage' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Followed sites' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Unfollow' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discover' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
    ).toBeInTheDocument();

    await user.click(
      await screen.findByRole('button', { name: 'Save Davao CSS Day' }),
    );
    expect(
      await screen.findByRole('button', {
        name: 'Open saved event Davao CSS Day',
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText('Davao Open Web · davaoopenweb.org'),
    ).toBeInTheDocument();

    const eventBtn = screen.getByRole('button', {
      name: /Davao CSS Day.*Coffee Spot/i,
    });
    await user.click(eventBtn);

    // Tapping a card opens the Event Preview Sheet first while masking the URL to /event.
    const previewSheet = await screen.findByRole('dialog', {
      name: 'Event preview',
    });
    expect(
      within(previewSheet).getByRole('heading', {
        level: 2,
        name: 'Davao CSS Day',
      }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(history.location.pathname).toBe('/event');
    });

    // Clicking "Full details" expands cleanly into the unmasked /event route.
    expect(
      within(previewSheet).queryByRole('button', { name: 'Full page' }),
    ).not.toBeInTheDocument();
    expect(
      within(previewSheet).getByRole('button', { name: 'Unsave event' }),
    ).toBeInTheDocument();
    await user.click(
      within(previewSheet).getByRole('button', { name: 'Full details' }),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao CSS Day' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Discover' }),
    ).toBeInTheDocument();
  });

  it('3. pasting an event URL into UrlBar on / opens preview, and saving shows it on My Events (/saved) in Next up', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const eventUrl = 'https://davaojs.org/events/nov-meetup/';
    const ev = makeEvent();

    retrieval.setInspect(eventUrl, {
      kind: 'event',
      suppliedUrl: eventUrl,
      resolved: {
        event: ev,
        provenance: makeProvenance(),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add link' }));
    const addDialog = await screen.findByRole('dialog');
    const input = await within(addDialog).findByPlaceholderText(
      'Paste an event page or community link...',
    );
    await user.type(input, eventUrl);
    await user.click(within(addDialog).getByRole('button', { name: 'Look up' }));

    // Inspecting via AddLinkSheet opens event_preview state directly.
    const sheet = addDialog;
    expect(
      within(sheet).getByRole('heading', {
        level: 2,
        name: 'DavaoJS November Meetup',
      }),
    ).toBeInTheDocument();
    expect(within(sheet).getAllByText('Coffee Spot').length).toBeGreaterThanOrEqual(1);

    // Saving stays open in the sheet in Saved state (showing Unsave event button).
    await user.click(within(sheet).getByRole('button', { name: 'Save event' }));
    expect(
      await within(sheet).findByRole('button', { name: 'Unsave event' }),
    ).toBeInTheDocument();

    await user.click(within(sheet).getByRole('button', { name: 'Close add link' }));

    const nav = await screen.findByRole('navigation', {
      name: 'Primary navigation',
    });
    await user.click(within(nav).getByRole('link', { name: /My Events/i }));

    expect(
      await screen.findByRole('heading', { name: 'Next up' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'DavaoJS November Meetup' }),
    ).toBeInTheDocument();
  });

  it('4. My Events (/saved) empty state renders crafted card, Add a link sheet, and Discover events button back to /', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/saved'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Your saved schedule starts here',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Save meetups from Discover to keep times, directions, and venue updates offline on your phone.',
      ),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add a link' }));
    const addDialog = await screen.findByRole('dialog');
    expect(within(addDialog).getByText('Add link')).toBeInTheDocument();
    await user.click(
      within(addDialog).getByRole('button', { name: 'Close add link' }),
    );

    await user.click(screen.getByRole('button', { name: 'Discover events' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
    ).toBeInTheDocument();
  });

  it('5. tapping + (Add link) opens AddLinkSheet and looks up an event link', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const firstEv = makeEvent();
    const secondUrl = 'https://davaojs.org/events/dec-meetup/';
    const secondEv = makeEvent({
      id: 'https://davaojs.org/events/dec-meetup',
      url: secondUrl,
      title: 'DavaoJS December Meetup',
      starts_at: '2026-12-12T18:00:00+08:00',
      ends_at: '2026-12-12T21:00:00+08:00',
    });

    retrieval.setInspect(secondUrl, {
      kind: 'event',
      suppliedUrl: secondUrl,
      resolved: {
        event: secondEv,
        provenance: makeProvenance({
          suppliedUrl: secondUrl,
          documentUrl: 'https://davaojs.org/events/dec-meetup/event.openajang.json',
          finalFetchedUrl: 'https://davaojs.org/events/dec-meetup/event.openajang.json',
          declaredEventUrl: secondUrl,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.saveEvent({
      event: firstEv,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({ initialEntries: ['/saved'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByRole('heading', { name: 'Next up' }),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add link' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Add link')).toBeInTheDocument();

    const input = within(dialog).getByPlaceholderText(
      'Paste an event page or community link...',
    );
    await user.type(input, secondUrl);
    await user.click(within(dialog).getByRole('button', { name: 'Look up' }));

    // Event preview renders directly inside the unified sheet with Save event + Full details.
    expect(
      await within(dialog).findByRole('heading', {
        level: 2,
        name: 'DavaoJS December Meetup',
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: 'Full page' }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Save event' }),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: 'Full details' }),
    );
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'DavaoJS December Meetup',
      }),
    ).toBeInTheDocument();
  });

  it('6. /?add=<eventUrl> auto-inspects and opens Event Page preview, and /feeds redirects to /', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const eventUrl = 'https://davaojs.org/events/nov-meetup/';

    retrieval.setInspect(eventUrl, {
      kind: 'event',
      suppliedUrl: eventUrl,
      resolved: {
        event: makeEvent(),
        provenance: makeProvenance(),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({
      initialEntries: [`/?add=${encodeURIComponent(eventUrl)}`],
    });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const previewDialog = await screen.findByRole('dialog');
    expect(
      await within(previewDialog).findByRole('heading', {
        level: 2,
        name: 'DavaoJS November Meetup',
      }),
    ).toBeInTheDocument();
    expect(
      within(previewDialog).getByRole('button', { name: 'Save event' }),
    ).toBeInTheDocument();

    cleanup();

    const redirectHistory = createMemoryHistory({ initialEntries: ['/feeds'] });
    render(
      <App
        engine={engine}
        history={redirectHistory}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(redirectHistory.location.pathname).toBe('/');
    });
  });

  it('7. refreshing surfaces venue change in UpdatesStrip and inline What changed diff, and Dismiss acknowledges it', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const ev = makeEvent();
    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });

    await engine.init();
    await engine.saveEvent({
      event: ev,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const updatedEvent = makeEvent({
      updated_at: '2026-10-30T03:00:00Z',
      location: {
        type: 'physical',
        physical: {
          name: 'Co-working Space',
          address: {
            street: '456 Roxas Ave',
            locality: 'Davao City',
            country: 'PH',
          },
        },
      },
    });

    retrieval.setRefresh(
      'https://davaojs.org/events/nov-meetup/event.openajang.json',
      {
        outcome: 'updated',
        status: 200,
        event: updatedEvent,
        provenance: makeProvenance({ validators: { etag: '"v2"' } }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
    );

    const history = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(ev.id!)}&from=saved`],
    });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    const refreshBtn = await screen.findByRole('button', { name: 'Refresh' });
    await user.click(refreshBtn);

    expect(await screen.findByText('What changed')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'My Events' }));
    const updatesStrip = await screen.findByRole('region', {
      name: 'Event updates',
    });
    expect(
      within(updatesStrip).getByText('DavaoJS November Meetup'),
    ).toBeInTheDocument();

    await user.click(
      within(updatesStrip).getByRole('button', {
        name: /DavaoJS November Meetup/i,
      }),
    );
    // Opens masked Event Sheet on My Events first; Full details expands to /event where Dismiss acknowledges it.
    const savedSheet = await screen.findByRole('dialog');
    expect(
      within(savedSheet).queryByRole('button', { name: 'Full page' }),
    ).not.toBeInTheDocument();
    expect(
      within(savedSheet).getByRole('button', { name: 'Unsave event' }),
    ).toBeInTheDocument();
    await user.click(
      within(savedSheet).getByRole('button', { name: 'Full details' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Dismiss' }));

    await waitFor(() => {
      expect(screen.queryByText('What changed')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'My Events' }));
    await waitFor(() => {
      expect(
        screen.queryByRole('region', { name: 'Event updates' }),
      ).not.toBeInTheDocument();
    });
  });

  it('8. cancelled event suppresses Register CTA even when old open registration URL exists', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const cancelledEvent = makeEvent({
      status: 'cancelled',
      status_note: 'Venue flooded after heavy rain.',
      registration: {
        required: true,
        status: 'open',
        url: 'https://tickets.davaojs.org/old-open-link',
      },
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.saveEvent({
      event: cancelledEvent,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(cancelledEvent.id!)}`],
    });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByText('Venue flooded after heavy rain.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Register/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /Join waitlist/i }),
    ).not.toBeInTheDocument();
  });

  it('9. source conflict shows inline comparison and supports Keep current / Switch source', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const ev = makeEvent();
    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });

    await engine.init();
    await engine.saveEvent({
      event: ev,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const competingEvent = makeEvent({
      location: {
        type: 'physical',
        physical: {
          name: 'Other Hall',
          address: { locality: 'Davao City', country: 'PH' },
        },
      },
      registration: {
        required: true,
        status: 'open',
        url: 'https://evil.example/register',
      },
    });

    await engine.saveEvent({
      event: competingEvent,
      provenance: makeProvenance({
        suppliedUrl: 'https://mirror.example/nov.openajang.json',
        documentUrl: 'https://mirror.example/nov.openajang.json',
        finalFetchedUrl: 'https://mirror.example/nov.openajang.json',
        sourceHost: 'mirror.example',
        viaDiscovery: false,
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(ev.id!)}`],
    });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const conflictSection = await screen.findByRole('region', {
      name: 'Source conflict',
    });
    expect(
      within(conflictSection).getByText('https://evil.example/register'),
    ).toBeInTheDocument();
    expect(
      within(conflictSection).getByText('https://tickets.davaojs.org/nov-meetup'),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(
      within(conflictSection).getByRole('button', {
        name: 'Switch to new source',
      }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole('region', { name: 'Source conflict' }),
      ).not.toBeInTheDocument();
      expect(screen.getAllByText('Other Hall').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('10. expanding Source & provenance disclosure reveals trust label, Document URL, and HTTP status', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const ev = makeEvent();
    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });

    await engine.init();
    await engine.saveEvent({
      event: ev,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(ev.id!)}`],
    });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    const toggle = await screen.findByRole('button', {
      name: 'Source & provenance',
    });
    await user.click(toggle);

    expect(await screen.findByText('Source-linked')).toBeInTheDocument();
    expect(
      screen.getByText(
        'https://davaojs.org/events/nov-meetup/event.openajang.json',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('200 OK')).toBeInTheDocument();
  });

  it('11. offline mode shows the Offline badge and Copy link button beside registration URL', async () => {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      get: () => false,
    });

    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const ev = makeEvent();
    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });

    await engine.init();
    await engine.saveEvent({
      event: ev,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(ev.id!)}`],
    });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(await screen.findByText('Offline')).toBeInTheDocument();
    expect(
      screen.getByText(
        'You are offline. Copy the registration link to open once you reconnect.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  it('12. navigating to /settings renders the dedicated Settings page and back navigation works', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    const gearLink = await screen.findByRole('link', {
      name: 'Settings and backup',
    });
    await user.click(gearLink);

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Settings and backup',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tablist', { name: 'Theme preference' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Export JSON' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Primary navigation' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Discover' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
    ).toBeInTheDocument();
  });

  it('13. cold /event?url= loads via TanStack Router loader + React Query cache without duplicate requests', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const eventUrl = 'https://davaojs.org/events/nov-meetup/';
    const ev = makeEvent();

    retrieval.setInspect(eventUrl, {
      kind: 'event',
      suppliedUrl: eventUrl,
      resolved: {
        event: ev,
        provenance: makeProvenance(),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const queryClient = createTapokQueryClient();
    const history = createMemoryHistory({
      initialEntries: [`/event?url=${encodeURIComponent(eventUrl)}&from=following`],
    });

    render(
      <App
        engine={engine}
        queryClient={queryClient}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'DavaoJS November Meetup',
      }),
    ).toBeInTheDocument();
    expect(retrieval.calls.inspect).toHaveLength(1);
    expect(queryClient.getQueryData(readerKeys.preview(eventUrl))).toBeDefined();

    // Navigating back to Discover and returning to the same preview URL reuses the warm cache.
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Discover' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
    ).toBeInTheDocument();

    history.push(`/event?url=${encodeURIComponent(eventUrl)}&from=following`);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'DavaoJS November Meetup',
      }),
    ).toBeInTheDocument();
    expect(retrieval.calls.inspect).toHaveLength(1);
  });

  it('14. failed cold /event?url= shows Retry action and recovers on refetch via React Query', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const eventUrl = 'https://davaojs.org/events/flaky-meetup/';
    const ev = makeEvent({
      id: 'https://davaojs.org/events/flaky-meetup',
      url: eventUrl,
      title: 'Recovered Meetup',
    });

    retrieval.setInspect(eventUrl, {
      kind: 'unsupported',
      suppliedUrl: eventUrl,
      finalUrl: eventUrl,
      sourceHost: 'davaojs.org',
      code: 'network_error',
      message: 'Temporary upstream timeout.',
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({
      initialEntries: [`/event?url=${encodeURIComponent(eventUrl)}&from=following`],
    });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(await screen.findByText('Event unavailable')).toBeInTheDocument();
    expect(screen.getByText('Temporary upstream timeout.')).toBeInTheDocument();
    expect(retrieval.calls.inspect).toHaveLength(1);

    // Next attempt succeeds when user clicks Retry.
    retrieval.setInspect(eventUrl, {
      kind: 'event',
      suppliedUrl: eventUrl,
      resolved: {
        event: ev,
        provenance: makeProvenance({
          suppliedUrl: eventUrl,
          declaredEventUrl: eventUrl,
          documentUrl: 'https://davaojs.org/events/flaky-meetup/event.openajang.json',
          finalFetchedUrl: 'https://davaojs.org/events/flaky-meetup/event.openajang.json',
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Recovered Meetup' }),
    ).toBeInTheDocument();
    expect(retrieval.calls.inspect).toHaveLength(2);
  });

  it('15. UrlBar seeds preview cache on inspect (zero duplicate fetch) and handles feed preview Follow mutation', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const eventUrl = 'https://davaojs.org/events/nov-meetup/';
    const feedUrl = 'https://davaojs.org/events.atom';

    retrieval.setInspect(eventUrl, {
      kind: 'event',
      suppliedUrl: eventUrl,
      resolved: {
        event: makeEvent(),
        provenance: makeProvenance(),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const feedEntryDocUrl = 'https://davaojs.org/events/nov-meetup/event.openajang.json';
    retrieval.setInspect(feedEntryDocUrl, {
      kind: 'event',
      suppliedUrl: feedEntryDocUrl,
      resolved: {
        event: makeEvent(),
        provenance: makeProvenance({
          suppliedUrl: feedEntryDocUrl,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    retrieval.setInspect(feedUrl, {
      kind: 'feed',
      suppliedUrl: feedUrl,
      fetchedAt: FIXED_NOW.toISOString(),
      validators: {},
      feed: {
        kind: 'atom',
        id: feedUrl,
        title: 'DavaoJS Feed',
        updated: '2026-10-29T08:00:00Z',
        author: { name: 'DavaoJS' },
        selfUrl: feedUrl,
        alternateUrl: 'https://davaojs.org',
        feedUrl,
        finalUrl: feedUrl,
        inferredRole: 'publisher',
        totalEntries: 1,
        truncated: false,
        omittedEntries: 0,
        issues: [],
        entries: [
          {
            index: 0,
            id: 'https://davaojs.org/events/nov-meetup',
            idStatus: 'origin-matched',
            title: 'DavaoJS November Meetup',
            summary: 'Monthly JavaScript talks and lightning demos.',
            updated: '2026-10-29T08:00:00Z',
            eventUrl: eventUrl,
            documentUrl: feedEntryDocUrl,
            categories: [],
            links: [],
            issues: [],
            usable: true,
          },
        ],
      },
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add link' }));
    const eventSheet = await screen.findByRole('dialog');
    const input = await within(eventSheet).findByPlaceholderText(
      'Paste an event page or community link...',
    );

    // 1. Inspect an event link: opens in sheet, and expanding to /event?url=... reuses seeded query cache (zero duplicate fetch).
    await user.type(input, eventUrl);
    await user.click(within(eventSheet).getByRole('button', { name: 'Look up' }));
    expect(
      await within(eventSheet).findByRole('heading', {
        level: 2,
        name: 'DavaoJS November Meetup',
      }),
    ).toBeInTheDocument();
    expect(
      within(eventSheet).queryByRole('button', { name: 'Full page' }),
    ).not.toBeInTheDocument();
    expect(
      within(eventSheet).getByRole('button', { name: 'Save event' }),
    ).toBeInTheDocument();
    await user.click(
      within(eventSheet).getByRole('button', { name: 'Full details' }),
    );
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'DavaoJS November Meetup',
      }),
    ).toBeInTheDocument();
    expect(retrieval.calls.inspect).toHaveLength(1);

    // 2. Navigate back and inspect a feed link: preview shows feed + entries, supports drilling into an entry + Back to feed, and Follow transitions cleanly.
    await user.click(screen.getByRole('button', { name: 'Discover' }));
    await user.click(await screen.findByRole('button', { name: 'Add link' }));
    const feedSheet = await screen.findByRole('dialog');
    const backInput = await within(feedSheet).findByPlaceholderText(
      'Paste an event page or community link...',
    );
    await user.type(backInput, feedUrl);
    await user.click(within(feedSheet).getByRole('button', { name: 'Look up' }));

    expect(await within(feedSheet).findByText('DavaoJS Feed')).toBeInTheDocument();
    await user.click(
      within(feedSheet).getByRole('button', {
        name: /DavaoJS November Meetup/i,
      }),
    );
    expect(
      await within(feedSheet).findByRole('button', { name: 'Back to feed' }),
    ).toBeInTheDocument();
    await user.click(
      within(feedSheet).getByRole('button', { name: 'Back to feed' }),
    );
    await user.click(
      await within(feedSheet).findByRole('button', { name: 'Follow' }),
    );

    await user.click(await screen.findByRole('tab', { name: /Following/i }));
    const siteMenuTrigger = await screen.findByRole('button', {
      name: 'All communities',
    });
    await user.click(siteMenuTrigger);
    expect(
      await screen.findByRole('menuitem', { name: 'All communities (1 event)' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('menuitem', { name: 'DavaoJS Feed (1)' }),
    ).toBeInTheDocument();
  });

  it('16. Settings proxy mutation updates Save to Saved and legacy /?event= redirects via beforeLoad', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const ev = makeEvent();
    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });

    await engine.init();
    await engine.saveEvent({
      event: ev,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({
      initialEntries: [`/?event=${encodeURIComponent(ev.id!)}`],
    });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'DavaoJS November Meetup',
      }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(history.location.pathname).toBe('/event');
    });

    // Navigate to /settings and test proxy URL mutation stages.
    history.push('/settings?from=saved');
    const proxyField = await screen.findByLabelText('Custom retrieval proxy URL');
    const user = userEvent.setup();
    await user.type(proxyField, 'https://proxy.davaojs.org');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument();
    expect(engine.getSnapshot().settings.proxyBaseUrl).toBe(
      'https://proxy.davaojs.org',
    );

    await user.type(proxyField, '/v2');
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('17. active Following supports BrowseFeedsSheet, date-grouped timeline, eventId dedupe, status badges, real-image thumbnails, and honest quick filters', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const pubFeedUrl = 'https://davaojs.org/events.atom';
    const dirFeedUrl = 'https://naonao.ph/events.atom';

    // 1. Free online event happening tomorrow (listed in BOTH publisher + directory feeds to verify dedupe & "Also in").
    const sharedEvent = makeEvent({
      id: 'https://davaojs.org/events/online-clinic',
      url: 'https://davaojs.org/events/online-clinic/',
      title: 'Online Code Clinic',
      starts_at: '2026-10-31T18:00:00+08:00',
      ends_at: '2026-10-31T20:00:00+08:00',
      location: {
        type: 'virtual',
        virtual: {
          url: 'https://meet.davaojs.org/clinic',
          platform: 'Jitsi',
        },
      },
      image: {
        url: 'https://davaojs.org/images/clinic-cover.jpg',
        alt: 'Online Code Clinic cover',
      },
      tickets: [
        {
          id: 'free',
          name: 'Free Entry',
          price: { amount: '0', currency: 'PHP' },
          availability: 'available',
        },
      ],
    });
    const sharedDocUrl = 'https://davaojs.org/events/online-clinic.openajang.json';

    // 2. Mixed-pricing event 2 weeks out (MUST NOT match Free or This week).
    const mixedEvent = makeEvent({
      id: 'https://davaojs.org/events/mixed-conf',
      url: 'https://davaojs.org/events/mixed-conf/',
      title: 'Davao Tech Summit',
      starts_at: '2026-11-20T09:00:00+08:00',
      ends_at: '2026-11-20T17:00:00+08:00',
      tickets: [
        {
          id: 'community',
          name: 'Community',
          price: { amount: '0', currency: 'PHP' },
          availability: 'available',
        },
        {
          id: 'supporter',
          name: 'Supporter',
          price: { amount: '500', currency: 'PHP' },
          availability: 'available',
        },
      ],
    });
    const mixedDocUrl = 'https://davaojs.org/events/mixed-conf.openajang.json';

    // 3. Cancelled event (grouped under Past and cancelled with explicit Cancelled badge).
    const cancelledEvent = makeEvent({
      id: 'https://davaojs.org/events/cancelled-jam',
      url: 'https://davaojs.org/events/cancelled-jam/',
      title: 'Cancelled Design Jam',
      status: 'cancelled',
      starts_at: '2026-11-02T18:00:00+08:00',
      ends_at: '2026-11-02T20:00:00+08:00',
    });
    const cancelledDocUrl = 'https://davaojs.org/events/cancelled-jam.openajang.json';

    retrieval.setInspect(sharedDocUrl, {
      kind: 'event',
      suppliedUrl: sharedDocUrl,
      resolved: {
        event: sharedEvent,
        provenance: makeProvenance({
          suppliedUrl: sharedDocUrl,
          documentUrl: sharedDocUrl,
          finalFetchedUrl: sharedDocUrl,
          declaredEventUrl: sharedEvent.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    retrieval.setInspect(mixedDocUrl, {
      kind: 'event',
      suppliedUrl: mixedDocUrl,
      resolved: {
        event: mixedEvent,
        provenance: makeProvenance({
          suppliedUrl: mixedDocUrl,
          documentUrl: mixedDocUrl,
          finalFetchedUrl: mixedDocUrl,
          declaredEventUrl: mixedEvent.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    retrieval.setInspect(cancelledDocUrl, {
      kind: 'event',
      suppliedUrl: cancelledDocUrl,
      resolved: {
        event: cancelledEvent,
        provenance: makeProvenance({
          suppliedUrl: cancelledDocUrl,
          documentUrl: cancelledDocUrl,
          finalFetchedUrl: cancelledDocUrl,
          declaredEventUrl: cancelledEvent.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();

    // Subscribe directory feed FIRST, then publisher feed, to verify publisher wins dedupe priority.
    await engine.subscribeFeed({
      kind: 'atom',
      id: dirFeedUrl,
      title: 'Naonao Directory',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'Naonao' },
      selfUrl: dirFeedUrl,
      alternateUrl: 'https://naonao.ph',
      feedUrl: dirFeedUrl,
      finalUrl: dirFeedUrl,
      inferredRole: 'directory',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: sharedEvent.id!,
          idStatus: 'unverified',
          title: sharedEvent.title,
          updated: sharedEvent.updated_at,
          eventUrl: sharedEvent.url,
          documentUrl: sharedDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });

    await engine.subscribeFeed({
      kind: 'atom',
      id: pubFeedUrl,
      title: 'DavaoJS',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'DavaoJS' },
      selfUrl: pubFeedUrl,
      alternateUrl: 'https://davaojs.org',
      feedUrl: pubFeedUrl,
      finalUrl: pubFeedUrl,
      inferredRole: 'publisher',
      totalEntries: 3,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: sharedEvent.id!,
          idStatus: 'origin-matched',
          title: sharedEvent.title,
          updated: sharedEvent.updated_at,
          eventUrl: sharedEvent.url,
          documentUrl: sharedDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
        {
          index: 1,
          id: mixedEvent.id!,
          idStatus: 'origin-matched',
          title: mixedEvent.title,
          updated: mixedEvent.updated_at,
          eventUrl: mixedEvent.url,
          documentUrl: mixedDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
        {
          index: 2,
          id: cancelledEvent.id!,
          idStatus: 'origin-matched',
          title: cancelledEvent.title,
          updated: cancelledEvent.updated_at,
          eventUrl: cancelledEvent.url,
          documentUrl: cancelledDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });

    const history = createMemoryHistory({ initialEntries: ['/?view=following'] });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    // Date-grouped headings, dedupe count (3 unique events, not 4), publisher priority + "Also in", continuous Upcoming + Past sections, jump nav, and real-image thumbnail.
    expect(
      await screen.findByRole('button', { name: 'All communities' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Tomorrow/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Online Code Clinic')).toHaveLength(1);
    expect(screen.getByText('Also in Naonao Directory')).toBeInTheDocument();
    expect(screen.getByText('Cancelled Design Jam')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();

    const jumpGroup = screen.getByRole('group', {
      name: 'Jump to events section',
    });
    expect(jumpGroup).not.toHaveClass('tapok-clay-tray');
    const upcomingJump = screen.getByRole('button', { name: 'Upcoming' });
    const pastJump = screen.getByRole('button', { name: 'Past (1)' });
    expect(upcomingJump).toHaveAttribute('aria-controls', 'following-upcoming');
    expect(pastJump).toHaveAttribute('aria-controls', 'following-past');

    // Only the event with an image renders an <img> thumbnail (zero placeholders).
    const images = Array.from(document.querySelectorAll('img'));
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAttribute(
      'src',
      'https://davaojs.org/images/clinic-cover.jpg',
    );

    const user = userEvent.setup();

    // Jump buttons update automatically from section position, and clicking them changes the current jump target.
    const pastSection = document.getElementById('following-past');
    expect(pastSection).not.toBeNull();
    const pastTopSpy = vi.spyOn(
      pastSection as HTMLElement,
      'getBoundingClientRect',
    );
    pastTopSpy.mockReturnValue({ top: 600 } as DOMRect);
    fireEvent.scroll(window);
    expect(upcomingJump).toHaveAttribute('aria-current', 'location');

    pastTopSpy.mockReturnValue({ top: 80 } as DOMRect);
    fireEvent.scroll(window);
    expect(pastJump).toHaveAttribute('aria-current', 'location');

    await user.click(pastJump);
    expect(pastJump).toHaveAttribute('aria-current', 'location');
    await user.click(upcomingJump);
    expect(upcomingJump).toHaveAttribute('aria-current', 'location');
    expect(
      screen.getByRole('button', { name: 'This week' }),
    ).toBeInTheDocument();

    // Quick filter "Free" includes Online Code Clinic but MUST exclude mixed-pricing Davao Tech Summit.
    await user.click(screen.getByRole('button', { name: 'Free' }));
    expect(screen.getByText('Online Code Clinic')).toBeInTheDocument();
    expect(screen.queryByText('Davao Tech Summit')).not.toBeInTheDocument();

    // Quick filter "Online" + "This week" keeps Online Code Clinic.
    await user.click(screen.getByRole('button', { name: 'Online' }));
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(screen.getByText('Online Code Clinic')).toBeInTheDocument();

    // Opening BrowseFeedsSheet from active Following header works and shows tag filter pills.
    await user.click(screen.getByRole('button', { name: 'Browse' }));
    const browseDialog = await screen.findByRole('dialog');
    expect(
      within(browseDialog).getByText('Browse communities'),
    ).toBeInTheDocument();
    expect(
      within(browseDialog).getByRole('button', { name: 'Davao' }),
    ).toBeInTheDocument();
    await user.click(
      within(browseDialog).getByRole('button', {
        name: 'Close browse communities',
      }),
    );

    // Switch to Online + Free off? Actually DavaoJS has mixedEvent (not online) and sharedEvent (online).
    // Filter by Naonao Directory + clear quick filters, or toggle Online + a non-matching combination:
    // Better: clear Online and verify Davao Tech Summit returns after clicking Clear filters when empty!
    // Trigger 0 matches by switching site filter to DavaoJS while keeping Online + Free active, then turn off Free?
    // Wait: Naonao Directory only has sharedEvent (online, free, tomorrow). Let's test Clear filters cleanly:
    await user.click(screen.getByRole('button', { name: 'Browse' }));
    const secondBrowse = await screen.findByRole('dialog');
    await user.click(
      within(secondBrowse).getByRole('button', {
        name: 'Close browse communities',
      }),
    );

    // Filter to Online + Free + This week is currently showing Online Code Clinic.
    // Unsubscribe Naonao? No, keep it simple: click Free off, then click DavaoJS + test Clear filters via a 4th scenario?
    // Even simpler: turn off Online/This week, confirm Davao Tech Summit is visible again when Free is toggled off.
    await user.click(screen.getByRole('button', { name: 'Free' }));
    await user.click(screen.getByRole('button', { name: 'Online' }));
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(screen.getByText('Davao Tech Summit')).toBeInTheDocument();
  });

  it('18. UrlBar shows recovery notice with Browse communities and Copy organizer note for no_openajang_found', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const lumaUrl = 'https://lu.ma/some-meetup';

    retrieval.setInspect(lumaUrl, {
      kind: 'unsupported',
      suppliedUrl: lumaUrl,
      finalUrl: lumaUrl,
      sourceHost: 'lu.ma',
      code: 'no_openajang_found',
      message: 'No OpenAjang event or Atom feed found at lu.ma.',
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    const writeTextSpy = vi
      .spyOn(window.navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined);
    await user.click(await screen.findByRole('button', { name: 'Add link' }));
    const addDialog = await screen.findByRole('dialog');
    const input = await within(addDialog).findByPlaceholderText(
      'Paste an event page or community link...',
    );
    await user.type(input, lumaUrl);
    await user.click(within(addDialog).getByRole('button', { name: 'Look up' }));

    expect(
      await within(addDialog).findByText("This site isn't connected yet"),
    ).toBeInTheDocument();
    expect(
      within(addDialog).getByRole('button', { name: 'Browse communities' }),
    ).toBeInTheDocument();

    await user.click(
      within(addDialog).getByRole('button', { name: 'Ask organizer' }),
    );
    expect(writeTextSpy).toHaveBeenCalledWith(
      expect.stringContaining('https://openajang.nedpals.xyz/builder/'),
    );
  });

  it('19. /event renders Directions link for physical venues, omits it for TBA venues, and promotes Add to calendar and Share', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const physicalEv = makeEvent();
    const tbaEv = makeEvent({
      id: 'https://davaojs.org/events/tba-meetup',
      url: 'https://davaojs.org/events/tba-meetup/',
      title: 'TBA Venue Meetup',
      location: {
        type: 'physical',
        physical: {
          status: 'to_be_announced',
          name: 'Should not link',
        },
      },
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.saveEvent({
      event: physicalEv,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: [],
    });
    await engine.saveEvent({
      event: tbaEv,
      provenance: makeProvenance({
        documentUrl: 'https://davaojs.org/events/tba-meetup/event.openajang.json',
        finalFetchedUrl:
          'https://davaojs.org/events/tba-meetup/event.openajang.json',
        declaredEventUrl: tbaEv.url,
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(physicalEv.id!)}`],
    });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const directionsLink = await screen.findByRole('link', {
      name: /Directions/i,
    });
    expect(directionsLink.getAttribute('href')).toContain(
      'https://www.openstreetmap.org/search?query=',
    );
    expect(
      screen.getByRole('button', { name: 'Add to calendar (.ics)' }),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    const writeTextSpy = vi
      .spyOn(window.navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined);
    await user.click(screen.getByRole('button', { name: 'Share' }));
    const shareSheet = await screen.findByRole('dialog');
    await user.click(
      within(shareSheet).getByRole('button', { name: 'Copy direct link' }),
    );
    expect(writeTextSpy).toHaveBeenCalledWith(
      expect.stringContaining('/event?url='),
    );

    cleanup();

    // TBA venue must NOT render Directions link.
    const tbaHistory = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(tbaEv.id!)}`],
    });
    render(
      <App
        engine={engine}
        history={tbaHistory}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'TBA Venue Meetup' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /Directions/i }),
    ).not.toBeInTheDocument();
  });

  it('20. /settings supports Merge backup import, OPML export/import, and About and service continuity', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const existingEv = makeEvent();
    const incomingEv = makeEvent({
      id: 'https://davaojs.org/events/jan-meetup',
      url: 'https://davaojs.org/events/jan-meetup/',
      title: 'DavaoJS January Meetup',
    });

    const opmlFeedUrl = 'https://indie.davao.dev/events.atom';
    retrieval.setInspect(opmlFeedUrl, {
      kind: 'feed',
      suppliedUrl: opmlFeedUrl,
      fetchedAt: FIXED_NOW.toISOString(),
      validators: {},
      feed: {
        kind: 'atom',
        id: opmlFeedUrl,
        title: 'Indie Davao',
        updated: '2026-10-29T08:00:00Z',
        author: { name: 'Indie Davao' },
        selfUrl: opmlFeedUrl,
        alternateUrl: 'https://indie.davao.dev',
        feedUrl: opmlFeedUrl,
        finalUrl: opmlFeedUrl,
        inferredRole: 'publisher',
        totalEntries: 0,
        truncated: false,
        omittedEntries: 0,
        issues: [],
        entries: [],
      },
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.saveEvent({
      event: existingEv,
      provenance: makeProvenance(),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    // Build a second engine just to produce a valid backup JSON containing incomingEv.
    const backupEngine = createReaderEngine({
      retrieval: createFakeRetrievalAdapter(),
      storage: createMemoryStorageAdapter(),
      now: () => FIXED_NOW,
    });
    await backupEngine.init();
    await backupEngine.saveEvent({
      event: incomingEv,
      provenance: makeProvenance({
        documentUrl: 'https://davaojs.org/events/jan-meetup/event.openajang.json',
        finalFetchedUrl:
          'https://davaojs.org/events/jan-meetup/event.openajang.json',
        declaredEventUrl: incomingEv.url,
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });
    const backupJson = JSON.stringify(backupEngine.exportBackup());

    const history = createMemoryHistory({ initialEntries: ['/settings'] });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByRole('heading', {
        name: 'About and service continuity',
      }),
    ).toBeInTheDocument();

    // Default import mode is Merge.
    const mergeBtn = screen.getByRole('tab', { name: 'Merge' });
    expect(mergeBtn).toHaveAttribute('aria-selected', 'true');

    const user = userEvent.setup();
    const jsonFile = new File([backupJson], 'backup.json', {
      type: 'application/json',
    });
    const jsonInput = screen.getByLabelText('Import backup JSON file');
    await user.upload(jsonInput, jsonFile);

    expect(
      await screen.findByText('Merged 1 new events and 0 new feeds.'),
    ).toBeInTheDocument();
    expect(engine.getSnapshot().events).toHaveLength(2);

    // Import OPML feed subscription.
    const opmlXml = `<?xml version="1.0" encoding="UTF-8"?><opml version="2.0"><head><title>Feeds</title></head><body><outline type="rss" text="Indie Davao" xmlUrl="${opmlFeedUrl}" /></body></opml>`;
    const opmlFile = new File([opmlXml], 'feeds.opml', {
      type: 'text/x-opml',
    });
    const opmlInput = screen.getByLabelText('Import OPML subscriptions file');
    await user.upload(opmlInput, opmlFile);

    expect(
      await screen.findByText('Added 1 feeds (0 already followed, 0 failed).'),
    ).toBeInTheDocument();
    expect(engine.getSnapshot().feeds).toHaveLength(1);
  });

  it('21. /event renders cover banner with offline typographic fallback and full OpenAjang 0.1 fields', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const richEvent = makeEvent({
      id: 'https://davaojs.org/events/rich-01',
      url: 'https://davaojs.org/events/rich-01/',
      title: 'Davao Build Night 2027',
      language: 'en-PH',
      image: {
        url: 'https://davaojs.org/posters/build-night.svg',
        alt: 'Davao Build Night geometric poster',
        width: 960,
        height: 540,
      },
      series: {
        id: 'urn:davaojs:series:build-night',
        title: 'Davao Build Night Series',
        url: 'https://davaojs.org/series/build-night',
      },
      publisher: {
        name: 'Mindanao Open Web',
        url: 'https://mindanao.example.org',
      },
      organizer: {
        name: 'DavaoJS',
        url: 'https://davaojs.org',
        email: 'hello@davaojs.org',
      },
      location: {
        type: 'physical',
        physical: {
          status: 'confirmed',
          name: 'Davao Co-working Space',
          url: 'https://coworking.example.org/davao',
          address: { locality: 'Davao City', country: 'PH' },
        },
      },
      registration: {
        required: true,
        status: 'open',
        url: 'https://tickets.davaojs.org/build-night',
        opens_at: '2026-10-01T09:00:00+08:00',
        closes_at: '2026-11-14T17:00:00+08:00',
      },
      tickets: [
        {
          id: 'free-seat',
          name: 'Community Seat',
          price: { amount: '0.00', currency: 'PHP' },
          availability: 'available',
          url: 'https://tickets.davaojs.org/free',
        },
        {
          id: 'workshop',
          name: 'Workshop Bench',
          price: { amount: '350.00', currency: 'PHP' },
          availability: 'sold_out',
          sales_end: '2026-11-13T23:59:00+08:00',
          url: 'https://tickets.davaojs.org/sold-out',
        },
      ],
      same_as: ['https://lu.ma/example-davao-build-night'],
      tags: ['open-web', 'davao'],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.saveEvent({
      event: richEvent,
      provenance: makeProvenance({
        documentUrl: 'https://davaojs.org/events/rich-01/event.openajang.json',
        finalFetchedUrl: 'https://davaojs.org/events/rich-01/event.openajang.json',
        declaredEventUrl: richEvent.url,
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(richEvent.id!)}`],
    });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Davao Build Night 2027',
    });
    expect(heading.closest('article')).toHaveAttribute('lang', 'en-PH');

    // Cover image keeps Luma's 1:1 square frame with contain fit for 960x540 banners, and falls back to the 1:1 placeholder on load error.
    const coverImg = screen.getByRole('img', {
      name: 'Davao Build Night geometric poster',
    });
    expect(coverImg).toHaveAttribute(
      'src',
      'https://davaojs.org/posters/build-night.svg',
    );
    expect(coverImg.closest('figure')).toHaveAttribute(
      'data-cover-layout',
      'square',
    );
    expect(coverImg.closest('figure')).toHaveAttribute(
      'data-cover-fit',
      'contain',
    );
    fireEvent.error(coverImg);
    const placeholder = await screen.findByLabelText('Event cover placeholder');
    expect(placeholder).toHaveAttribute('data-cover-layout', 'placeholder');

    // Rich OpenAjang 0.1 fields
    expect(
      screen.getByRole('link', { name: 'Davao Build Night Series' }),
    ).toHaveAttribute('href', 'https://davaojs.org/series/build-night');
    expect(
      screen.getByRole('link', { name: 'Mindanao Open Web' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'hello@davaojs.org' }),
    ).toHaveAttribute('href', 'mailto:hello@davaojs.org');
    expect(
      screen.getByRole('link', { name: 'Davao Co-working Space' }),
    ).toHaveAttribute('href', 'https://coworking.example.org/davao');
    expect(screen.getByText(/Registration opens/i)).toBeInTheDocument();
    expect(screen.getByText(/Registration closes/i)).toBeInTheDocument();
    expect(screen.getByText('Also listed on')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /lu\.ma/i })).toHaveAttribute(
      'href',
      'https://lu.ma/example-davao-build-night',
    );

    // Dedicated Luma-style Hosted by card + Ticket spec fixes: "0.00" renders as "Free", available ticket keeps Get ticket link, sold_out suppresses link.
    const hostedBySection = screen.getByRole('region', { name: 'Hosted by' });
    expect(within(hostedBySection).getByText('DavaoJS')).toBeInTheDocument();
    expect(
      within(hostedBySection).getByRole('link', { name: 'hello@davaojs.org' }),
    ).toHaveAttribute('href', 'mailto:hello@davaojs.org');

    const ticketsSection = screen.getByRole('region', {
      name: 'Tickets and admission',
    });
    expect(within(ticketsSection).getByText('Free')).toBeInTheDocument();
    expect(
      within(ticketsSection).queryByText('0.00 PHP'),
    ).not.toBeInTheDocument();
    expect(within(ticketsSection).getByText(/Sales end/i)).toBeInTheDocument();
    const ticketLinks = within(ticketsSection).getAllByRole('link', {
      name: 'Get ticket',
    });
    expect(ticketLinks).toHaveLength(1);
    expect(ticketLinks[0]).toHaveAttribute(
      'href',
      'https://tickets.davaojs.org/free',
    );
  });

  it('22. cancelled events keep full-color covers and suppress ticket links', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const cancelledWithTicket = makeEvent({
      id: 'https://davaojs.org/events/cancelled-tickets',
      url: 'https://davaojs.org/events/cancelled-tickets/',
      title: 'Cancelled ticketed meetup',
      status: 'cancelled',
      image: { url: 'https://davaojs.org/posters/cancelled-tickets.jpg' },
      tickets: [
        {
          id: 'general',
          name: 'General Admission',
          price: { amount: '200.00', currency: 'PHP' },
          availability: 'available',
          url: 'https://tickets.davaojs.org/should-be-suppressed',
        },
      ],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.saveEvent({
      event: cancelledWithTicket,
      provenance: makeProvenance({
        documentUrl:
          'https://davaojs.org/events/cancelled-tickets/event.openajang.json',
        finalFetchedUrl:
          'https://davaojs.org/events/cancelled-tickets/event.openajang.json',
        declaredEventUrl: cancelledWithTicket.url,
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({
      initialEntries: [
        `/event?id=${encodeURIComponent(cancelledWithTicket.id!)}`,
      ],
    });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const ticketsSection = await screen.findByRole('region', {
      name: 'Tickets and admission',
    });
    expect(
      within(ticketsSection).getByText('General Admission'),
    ).toBeInTheDocument();
    expect(within(ticketsSection).getByText('200.00 PHP')).toBeInTheDocument();
    expect(
      within(ticketsSection).queryByRole('link', { name: 'Get ticket' }),
    ).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Discover' }));
    const nav = await screen.findByRole('navigation', { name: 'Primary navigation' });
    await user.click(within(nav).getByRole('link', { name: /My Events/i }));
    const listingTitle = await screen.findByText(cancelledWithTicket.title);
    expect(listingTitle).toHaveClass('line-through');
    const cover = listingTitle.closest('button')?.querySelector('img');
    expect(cover).toHaveAttribute('src', cancelledWithTicket.image?.url);
    expect(cover).not.toHaveClass('grayscale');
    expect(cover).not.toHaveClass('opacity-70');
  });

  it('23. clicking a #tag on /event navigates to /?tag= and filters Following with dismissible tag pill', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const feedUrl = 'https://davaojs.org/events.atom';

    const openWebEv = makeEvent({
      id: 'https://davaojs.org/events/open-web-night',
      url: 'https://davaojs.org/events/open-web-night/',
      title: 'Open Web Night',
      tags: ['open-web', 'davao'],
    });
    const rustEv = makeEvent({
      id: 'https://davaojs.org/events/rust-meetup',
      url: 'https://davaojs.org/events/rust-meetup/',
      title: 'Rust Davao Meetup',
      tags: ['rust', 'davao'],
    });

    const openWebDocUrl =
      'https://davaojs.org/events/open-web-night/event.openajang.json';
    const rustDocUrl =
      'https://davaojs.org/events/rust-meetup/event.openajang.json';

    retrieval.setInspect(openWebDocUrl, {
      kind: 'event',
      suppliedUrl: openWebDocUrl,
      resolved: {
        event: openWebEv,
        provenance: makeProvenance({
          suppliedUrl: openWebDocUrl,
          documentUrl: openWebDocUrl,
          finalFetchedUrl: openWebDocUrl,
          declaredEventUrl: openWebEv.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    retrieval.setInspect(rustDocUrl, {
      kind: 'event',
      suppliedUrl: rustDocUrl,
      resolved: {
        event: rustEv,
        provenance: makeProvenance({
          suppliedUrl: rustDocUrl,
          documentUrl: rustDocUrl,
          finalFetchedUrl: rustDocUrl,
          declaredEventUrl: rustEv.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    retrieval.setFeed(feedUrl, {
      outcome: 'updated',
      status: 200,
      fetchedAt: FIXED_NOW.toISOString(),
      validators: {},
      feed: {
        kind: 'atom',
        id: feedUrl,
        title: 'DavaoJS',
        updated: '2026-10-29T08:00:00Z',
        author: { name: 'DavaoJS' },
        selfUrl: feedUrl,
        alternateUrl: 'https://davaojs.org',
        feedUrl,
        finalUrl: feedUrl,
        inferredRole: 'publisher',
        totalEntries: 2,
        truncated: false,
        omittedEntries: 0,
        issues: [],
        entries: [
          {
            index: 0,
            id: openWebEv.id!,
            idStatus: 'origin-matched',
            title: openWebEv.title,
            updated: openWebEv.updated_at,
            eventUrl: openWebEv.url,
            documentUrl: openWebDocUrl,
            categories: [],
            links: [],
            issues: [],
            usable: true,
          },
          {
            index: 1,
            id: rustEv.id!,
            idStatus: 'origin-matched',
            title: rustEv.title,
            updated: rustEv.updated_at,
            eventUrl: rustEv.url,
            documentUrl: rustDocUrl,
            categories: [],
            links: [],
            issues: [],
            usable: true,
          },
        ],
      },
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.subscribeFeed({
      kind: 'atom',
      id: feedUrl,
      title: 'DavaoJS',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'DavaoJS' },
      selfUrl: feedUrl,
      alternateUrl: 'https://davaojs.org',
      feedUrl,
      finalUrl: feedUrl,
      inferredRole: 'publisher',
      totalEntries: 2,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: openWebEv.id!,
          idStatus: 'origin-matched',
          title: openWebEv.title,
          updated: openWebEv.updated_at,
          eventUrl: openWebEv.url,
          documentUrl: openWebDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
        {
          index: 1,
          id: rustEv.id!,
          idStatus: 'origin-matched',
          title: rustEv.title,
          updated: rustEv.updated_at,
          eventUrl: rustEv.url,
          documentUrl: rustDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });
    await engine.saveEvent({
      event: openWebEv,
      provenance: makeProvenance({
        documentUrl: openWebDocUrl,
        finalFetchedUrl: openWebDocUrl,
        declaredEventUrl: openWebEv.url,
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(openWebEv.id!)}`],
    });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    const tagLink = await screen.findByRole('link', { name: '#open-web' });
    await user.click(tagLink);

    expect(
      await screen.findByRole('button', { name: 'Remove #open-web filter' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Open Web Night')).toBeInTheDocument();
    expect(screen.queryByText('Rust Davao Meetup')).not.toBeInTheDocument();

    // Dismissing the tag pill restores all followed events.
    await user.click(
      screen.getByRole('button', { name: 'Remove #open-web filter' }),
    );
    expect(await screen.findByText('Rust Davao Meetup')).toBeInTheDocument();
  });

  it('24. bare-domain UrlBar normalization, single Save CTA on /event, Undo toast on Remove, and sans-serif domain on cards', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const normalizedUrl = 'https://www.davaojs.org/events/nov-meetup/';
    const ev = makeEvent({
      id: 'https://www.davaojs.org/events/nov-meetup',
      url: normalizedUrl,
    });

    retrieval.setInspect(normalizedUrl, {
      kind: 'event',
      suppliedUrl: normalizedUrl,
      resolved: {
        event: ev,
        provenance: makeProvenance({
          suppliedUrl: normalizedUrl,
          documentUrl:
            'https://www.davaojs.org/events/nov-meetup/event.openajang.json',
          finalFetchedUrl:
            'https://www.davaojs.org/events/nov-meetup/event.openajang.json',
          declaredEventUrl: normalizedUrl,
          sourceHost: 'www.davaojs.org',
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add link' }));
    const sheet = await screen.findByRole('dialog');
    const input = await within(sheet).findByPlaceholderText(
      'Paste an event page or community link...',
    );

    // Type a bare domain without https:// and verify UrlBar normalizes it into the unified InspectorSheet.
    await user.type(input, 'www.davaojs.org/events/nov-meetup/');
    await user.click(within(sheet).getByRole('button', { name: 'Look up' }));

    expect(
      await within(sheet).findByRole('heading', {
        level: 2,
        name: 'DavaoJS November Meetup',
      }),
    ).toBeInTheDocument();
    expect(retrieval.calls.inspect).toContain(normalizedUrl);

    // Save inside sheet -> stays open in Saved state; expand to full /event page.
    await user.click(within(sheet).getByRole('button', { name: 'Save event' }));
    expect(
      await within(sheet).findByRole('button', { name: 'Unsave event' }),
    ).toBeInTheDocument();

    await user.click(within(sheet).getByRole('button', { name: 'Full details' }));
    expect(await screen.findByRole('button', { name: 'Refresh' })).toBeInTheDocument();

    // Saved /event page offers Unsave event in the sticky footer beside Register AND in the overflow menu!
    expect(
      screen.getByRole('button', { name: 'Unsave event' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Unsave event' }),
    );

    const undoBtn = await screen.findByRole('button', { name: 'Undo' });
    expect(engine.getSnapshot().events).toHaveLength(0);
    await user.click(undoBtn);

    await waitFor(() => {
      expect(engine.getSnapshot().events).toHaveLength(1);
    });

    // Navigate to My Events and confirm clean sans-serif normalized domain (www. stripped) appears on NextUpBlock.
    const nav = await screen.findByRole('navigation', {
      name: 'Primary navigation',
    });
    await user.click(within(nav).getByRole('link', { name: /My Events/i }));
    expect(
      await screen.findByText('DavaoJS · davaojs.org'),
    ).toBeInTheDocument();
  });

  it('25. Following keeps past events visible under an empty Upcoming notice and clears filtered-empty state', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const feedUrl = 'https://davaojs.org/past-only.atom';
    const pastDocUrl = 'https://davaojs.org/events/past-meetup.openajang.json';
    const pastEv = makeEvent({
      id: 'https://davaojs.org/events/past-meetup',
      url: 'https://davaojs.org/events/past-meetup/',
      title: 'DavaoJS October Retrospective',
      starts_at: '2026-10-10T18:00:00+08:00',
      ends_at: '2026-10-10T20:00:00+08:00',
      location: {
        type: 'physical',
        physical: {
          name: 'City Library',
          address: { locality: 'Davao City', country: 'PH' },
        },
      },
    });

    retrieval.setInspect(pastDocUrl, {
      kind: 'event',
      suppliedUrl: pastDocUrl,
      resolved: {
        event: pastEv,
        provenance: makeProvenance({
          suppliedUrl: pastDocUrl,
          documentUrl: pastDocUrl,
          finalFetchedUrl: pastDocUrl,
          declaredEventUrl: pastEv.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.subscribeFeed({
      kind: 'atom',
      id: feedUrl,
      title: 'DavaoJS',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'DavaoJS' },
      selfUrl: feedUrl,
      alternateUrl: 'https://davaojs.org',
      feedUrl,
      finalUrl: feedUrl,
      inferredRole: 'publisher',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: pastEv.id!,
          idStatus: 'origin-matched',
          title: pastEv.title,
          updated: pastEv.updated_at,
          eventUrl: pastEv.url,
          documentUrl: pastDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });

    const history = createMemoryHistory({ initialEntries: ['/?view=following'] });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    // With 0 upcoming events and 1 past event, the past event is already visible below the quiet-calendar empty state.
    expect(
      await screen.findByText('The calendar is quiet for now'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Follow more Davao communities to fill out your calendar, or look through past events below.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Browse communities' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('DavaoJS October Retrospective'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View 1 past event' }),
    ).not.toBeInTheDocument();
    const user = userEvent.setup();
    const upcomingJump = screen.getByRole('button', { name: 'Upcoming' });
    const pastJump = screen.getByRole('button', { name: 'Past (1)' });
    await user.click(screen.getByRole('button', { name: 'View past events' }));
    expect(pastJump).toHaveAttribute('aria-current', 'location');
    await user.click(upcomingJump);
    expect(upcomingJump).toHaveAttribute('aria-current', 'location');

    // Applying This week with 0 upcoming events shows filtered empty banner with Clear filters primary + View past events secondary.
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(
      await screen.findByText('Nothing upcoming fits these filters'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Clear a filter to see upcoming meetups, or look through past events below.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'View past events' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(
      await screen.findByText('The calendar is quiet for now'),
    ).toBeInTheDocument();

    // Turning on Online yields 0 matches -> crafted empty card + Clear filters restores the past event.
    await user.click(screen.getByRole('button', { name: 'Online' }));
    expect(
      await screen.findByText('No events match these filters.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(
      await screen.findByText('DavaoJS October Retrospective'),
    ).toBeInTheDocument();
  });

  it('26. /event keeps 1:1 square framing with contain fit for wide banners and renders a 1:1 placeholder when no photo is present', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const photoEv = makeEvent({
      id: 'https://davaojs.org/events/photo-poster',
      url: 'https://davaojs.org/events/photo-poster/',
      title: 'Photo Poster Summit',
      image: {
        url: 'https://davaojs.org/posters/banner.svg',
        alt: 'Wide banner poster',
        width: 1600,
        height: 900,
      },
    });
    const noPhotoEv = makeEvent({
      id: 'https://davaojs.org/events/no-photo-meetup',
      url: 'https://davaojs.org/events/no-photo-meetup/',
      title: 'No Photo Meetup',
      series: {
        id: 'urn:davaojs:series:monthly',
        title: 'Davao Monthly',
      },
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.saveEvent({
      event: photoEv,
      provenance: makeProvenance({
        documentUrl: 'https://davaojs.org/events/photo-poster/event.openajang.json',
        finalFetchedUrl:
          'https://davaojs.org/events/photo-poster/event.openajang.json',
        declaredEventUrl: photoEv.url,
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });
    await engine.saveEvent({
      event: noPhotoEv,
      provenance: makeProvenance({
        documentUrl:
          'https://davaojs.org/events/no-photo-meetup/event.openajang.json',
        finalFetchedUrl:
          'https://davaojs.org/events/no-photo-meetup/event.openajang.json',
        declaredEventUrl: noPhotoEv.url,
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const photoHistory = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(photoEv.id!)}`],
    });
    render(
      <App
        engine={engine}
        history={photoHistory}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const photoImg = await screen.findByRole('img', {
      name: 'Wide banner poster',
    });
    expect(photoImg.closest('figure')).toHaveAttribute(
      'data-cover-layout',
      'square',
    );
    expect(photoImg.closest('figure')).toHaveAttribute(
      'data-cover-fit',
      'contain',
    );
    // Utility buttons use crisp visible label "Calendar" with accessible label "Add to calendar (.ics)".
    expect(
      screen.getByRole('button', { name: 'Add to calendar (.ics)' }),
    ).toHaveTextContent('Calendar');

    cleanup();

    const noPhotoHistory = createMemoryHistory({
      initialEntries: [`/event?id=${encodeURIComponent(noPhotoEv.id!)}`],
    });
    render(
      <App
        engine={engine}
        history={noPhotoHistory}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const placeholder = await screen.findByLabelText('Event cover placeholder');
    expect(placeholder).toHaveAttribute('data-cover-layout', 'placeholder');
    expect(within(placeholder).getByText('In person')).toBeInTheDocument();
    expect(within(placeholder).getByText('Davao Monthly')).toBeInTheDocument();
  });

  it('27. Following and My Events load Past events on scroll in 20-item batches', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const feedUrl = 'https://davaojs.org/archive.atom';
    const entries = [];

    const observers: Array<{
      callback: IntersectionObserverCallback;
      elements: Set<Element>;
    }> = [];
    class MockIntersectionObserver {
      private readonly entry: {
        callback: IntersectionObserverCallback;
        elements: Set<Element>;
      };

      constructor(callback: IntersectionObserverCallback) {
        this.entry = { callback, elements: new Set() };
        observers.push(this.entry);
      }

      observe(element: Element) {
        this.entry.elements.add(element);
      }

      unobserve(element: Element) {
        this.entry.elements.delete(element);
      }

      disconnect() {
        this.entry.elements.clear();
      }

      takeRecords() {
        return [];
      }
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();

    // Create 23 past events (Oct 1..23, 2026) so pagination shows 20 then 3 remaining.
    for (let day = 1; day <= 23; day += 1) {
      const dd = String(day).padStart(2, '0');
      const id = `https://davaojs.org/events/archive-${dd}`;
      const url = `${id}/`;
      const docUrl = `${id}/event.openajang.json`;
      const ev = makeEvent({
        id,
        url,
        title: `Archive Session ${dd}`,
        starts_at: `2026-10-${dd}T18:00:00+08:00`,
        ends_at: `2026-10-${dd}T20:00:00+08:00`,
      });
      const prov = makeProvenance({
        suppliedUrl: docUrl,
        documentUrl: docUrl,
        finalFetchedUrl: docUrl,
        declaredEventUrl: url,
        viaDiscovery: false,
      });
      retrieval.setInspect(docUrl, {
        kind: 'event',
        suppliedUrl: docUrl,
        resolved: {
          event: ev,
          provenance: prov,
          relationshipWarnings: [],
          validationWarnings: [],
        },
        discoveredFeeds: [],
      });
      entries.push({
        index: entries.length,
        id,
        idStatus: 'origin-matched' as const,
        title: ev.title,
        updated: ev.updated_at,
        eventUrl: url,
        documentUrl: docUrl,
        categories: [],
        links: [],
        issues: [],
        usable: true,
      });
      await engine.saveEvent({
        event: ev,
        provenance: prov,
        relationshipWarnings: [],
        validationWarnings: [],
      });
    }

    await engine.subscribeFeed({
      kind: 'atom',
      id: feedUrl,
      title: 'DavaoJS Archive',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'DavaoJS' },
      selfUrl: feedUrl,
      alternateUrl: 'https://davaojs.org',
      feedUrl,
      finalUrl: feedUrl,
      inferredRole: 'publisher',
      totalEntries: entries.length,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries,
    });

    const history = createMemoryHistory({ initialEntries: ['/?view=following'] });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    // Following renders the timeline with the first 20 past events and loads the next batch when the sentinel intersects.
    expect(
      await screen.findByRole('button', { name: 'Past (23)' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Archive Session 23')).toBeInTheDocument();
    expect(screen.queryByText('Archive Session 01')).not.toBeInTheDocument();

    const sentinelObserver = observers.find(
      (observer) => observer.elements.size > 0,
    );
    expect(sentinelObserver).toBeDefined();
    const sentinel = [...sentinelObserver!.elements][0];
    await act(async () => {
      sentinelObserver!.callback(
        [{ isIntersecting: true, target: sentinel } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(await screen.findByText('Archive Session 01')).toBeInTheDocument();

    // This week remains available in the combined timeline and only filters the upcoming section.
    await user.click(await screen.findByRole('button', { name: 'This week' }));
    expect(
      await screen.findByText('Nothing upcoming fits these filters'),
    ).toBeInTheDocument();
    expect(screen.getByText('Archive Session 23')).toBeInTheDocument();

    // Navigate to My Events (/saved): the friendly upcoming empty card and Past timeline render together.
    const nav = await screen.findByRole('navigation', {
      name: 'Primary navigation',
    });
    await user.click(within(nav).getByRole('link', { name: /My Events/i }));

    expect(
      await screen.findByText('Nothing upcoming on your schedule right now'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'View past events' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Past (23)' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Archive Session 23')).toBeInTheDocument();
    expect(screen.queryByText('Archive Session 01')).not.toBeInTheDocument();

    const myEventsObserver = observers
      .filter((observer) => observer.elements.size > 0)
      .at(-1);
    expect(myEventsObserver).toBeDefined();
    const myEventsSentinel = [...myEventsObserver!.elements][0];
    await act(async () => {
      myEventsObserver!.callback(
        [
          {
            isIntersecting: true,
            target: myEventsSentinel,
          } as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      );
    });
    expect(await screen.findByText('Archive Session 01')).toBeInTheDocument();
  });

  it('28. Following starter pack subscribes to all directory communities in one tap and displays quiet native/bridged labels', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const [openWebSuggested, indieMakersSuggested] = getSuggestedFeeds();

    const makeDemoFeed = (feedUrl: string, title: string) => ({
      kind: 'feed' as const,
      suppliedUrl: feedUrl,
      fetchedAt: FIXED_NOW.toISOString(),
      validators: {},
      feed: {
        kind: 'atom' as const,
        id: feedUrl,
        title,
        updated: '2026-10-29T08:00:00Z',
        author: { name: title },
        selfUrl: feedUrl,
        alternateUrl: feedUrl,
        feedUrl,
        finalUrl: feedUrl,
        inferredRole: 'publisher' as const,
        totalEntries: 0,
        truncated: false,
        omittedEntries: 0,
        issues: [],
        entries: [],
      },
    });

    retrieval.setInspect(
      openWebSuggested.feedUrl,
      makeDemoFeed(openWebSuggested.feedUrl, openWebSuggested.title),
    );
    retrieval.setInspect(
      indieMakersSuggested.feedUrl,
      makeDemoFeed(indieMakersSuggested.feedUrl, indieMakersSuggested.title),
    );

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/?view=following'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    const starterBtn = await screen.findByRole('button', {
      name: 'Follow all Davao communities',
    });
    expect(screen.getByText('Davao Open Web')).toBeInTheDocument();
    expect(screen.getByText('Davao Indie Makers')).toBeInTheDocument();
    expect(screen.queryByText('Organizer site')).not.toBeInTheDocument();

    await user.click(starterBtn);

    await waitFor(() => {
      expect(engine.getSnapshot().feeds).toHaveLength(2);
    });
    expect(
      await screen.findByRole('button', { name: 'All communities' }),
    ).toBeInTheDocument();
  });

  it('29. All Davao saves bridged events with directoryRole and sourcePlatform intact and supports quick filters', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const bridgedDocUrl =
      'https://bridge.example.com/meetup/durianpy/events/oct-talk.openajang.json';
    const nativeDocUrl =
      'https://webdavao.org/events/css-lab.openajang.json';

    const bridgedEv = makeEvent({
      id: 'https://www.meetup.com/durianpy/events/oct-talk',
      url: 'https://www.meetup.com/durianpy/events/oct-talk/',
      title: 'DurianPy Python Night',
      starts_at: '2026-11-02T18:00:00+08:00',
      ends_at: '2026-11-02T20:00:00+08:00',
      organizer: { name: 'DurianPy', url: 'https://www.meetup.com/durianpy/' },
      location: { type: 'virtual', virtual: { platform: 'Zoom', url: 'https://zoom.us/j/123' } },
      tickets: [
        {
          id: 'free',
          name: 'Free Entry',
          price: { amount: '0', currency: 'PHP' },
          availability: 'available',
        },
      ],
    });

    const nativeEv = makeEvent({
      id: 'https://webdavao.org/events/css-lab',
      url: 'https://webdavao.org/events/css-lab/',
      title: 'webDavao CSS Workshop',
      starts_at: '2026-11-20T13:00:00+08:00',
      ends_at: '2026-11-20T17:00:00+08:00',
      organizer: { name: 'webDavao', url: 'https://webdavao.org/' },
      tickets: [
        {
          id: 'paid',
          name: 'Workshop Seat',
          price: { amount: '350', currency: 'PHP' },
          availability: 'available',
        },
      ],
    });

    retrieval.setDiscover({
      manifestTitle: 'Davao Tech Communities',
      manifestUpdatedAt: FIXED_NOW.toISOString(),
      fetchedAt: FIXED_NOW.toISOString(),
      cached: false,
      feeds: [
        {
          feedId: 'durianpy',
          feedUrl: 'https://bridge.example.com/meetup/durianpy/events.atom',
          title: 'DurianPy',
          role: 'converter',
          sourcePlatform: 'Meetup',
          isSample: false,
          outcome: 'ok',
          eventCount: 1,
        },
        {
          feedId: 'webdavao',
          feedUrl: 'https://webdavao.org/events.atom',
          title: 'webDavao',
          role: 'publisher',
          isSample: false,
          outcome: 'ok',
          eventCount: 1,
        },
      ],
      events: [
        {
          eventId: bridgedEv.id!,
          resolved: {
            event: bridgedEv,
            provenance: makeProvenance({
              suppliedUrl: bridgedDocUrl,
              documentUrl: bridgedDocUrl,
              finalFetchedUrl: bridgedDocUrl,
              declaredEventUrl: bridgedEv.url,
              sourceHost: 'bridge.example.com',
              viaDiscovery: false,
            }),
            relationshipWarnings: [],
            validationWarnings: [],
          },
          feedId: 'durianpy',
          feedUrl: 'https://bridge.example.com/meetup/durianpy/events.atom',
          feedTitle: 'DurianPy',
          feedRole: 'converter',
          sourcePlatform: 'Meetup',
          isSample: false,
          alsoInFeedTitles: [],
          entryUpdated: bridgedEv.updated_at,
        },
        {
          eventId: nativeEv.id!,
          resolved: {
            event: nativeEv,
            provenance: makeProvenance({
              suppliedUrl: nativeDocUrl,
              documentUrl: nativeDocUrl,
              finalFetchedUrl: nativeDocUrl,
              declaredEventUrl: nativeEv.url,
              sourceHost: 'webdavao.org',
              viaDiscovery: false,
            }),
            relationshipWarnings: [],
            validationWarnings: [],
          },
          feedId: 'webdavao',
          feedUrl: 'https://webdavao.org/events.atom',
          feedTitle: 'webDavao',
          feedRole: 'publisher',
          isSample: false,
          alsoInFeedTitles: [],
          entryUpdated: nativeEv.updated_at,
        },
      ],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(await screen.findByText('DurianPy Python Night')).toBeInTheDocument();
    expect(screen.getByText('webDavao CSS Workshop')).toBeInTheDocument();
    expect(screen.queryByText('Sample data')).not.toBeInTheDocument();

    const user = userEvent.setup();

    // Quick filters: Free + Online + This week keep only DurianPy Python Night.
    await user.click(screen.getByRole('button', { name: 'Free' }));
    expect(screen.getByText('DurianPy Python Night')).toBeInTheDocument();
    expect(screen.queryByText('webDavao CSS Workshop')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Online' }));
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(screen.getByText('DurianPy Python Night')).toBeInTheDocument();

    // Save from All Davao preserves full feedProvenance (directoryRole + sourcePlatform).
    await user.click(
      screen.getByRole('button', { name: 'Save DurianPy Python Night' }),
    );
    await waitFor(() => {
      expect(engine.getSnapshot().events).toHaveLength(1);
    });
    const saved = engine.getSnapshot().events[0];
    expect(saved.feedProvenance?.directoryRole).toBe('converter');
    expect(saved.feedProvenance?.sourcePlatform).toBe('Meetup');
    expect(saved.feedProvenance?.feedTitle).toBe('DurianPy');

    // Community dropdown switches cleanly to webDavao after clearing quick filters.
    await user.click(screen.getByRole('button', { name: 'Free' }));
    await user.click(screen.getByRole('button', { name: 'Online' }));
    await user.click(screen.getByRole('button', { name: 'This week' }));
    await user.click(
      screen.getByRole('button', { name: 'All communities' }),
    );
    await user.click(
      await screen.findByRole('menuitem', { name: 'webDavao (1)' }),
    );
    expect(screen.getByText('webDavao CSS Workshop')).toBeInTheDocument();
    expect(screen.queryByText('DurianPy Python Night')).not.toBeInTheDocument();
  });

  it('30. All Davao renders retry StateCard when discover fails with no cache and dismisses partial failure notice', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    let shouldFail = true;
    const ev = makeEvent({
      title: 'Davao Cloud Study Jam',
      starts_at: '2026-11-10T18:00:00+08:00',
      ends_at: '2026-11-10T20:00:00+08:00',
    });

    retrieval.setDiscover(async () => {
      if (shouldFail) {
        throw new Error('Proxy temporarily unavailable.');
      }
      return {
        manifestTitle: 'Davao Tech Communities',
        manifestUpdatedAt: FIXED_NOW.toISOString(),
        fetchedAt: FIXED_NOW.toISOString(),
        cached: false,
        feeds: [
          {
            feedId: 'webdavao',
            feedUrl: 'https://webdavao.org/events.atom',
            title: 'webDavao',
            role: 'publisher',
            isSample: false,
            outcome: 'ok',
            eventCount: 1,
          },
          {
            feedId: 'durianpy',
            feedUrl: 'https://bridge.example.com/meetup/durianpy/events.atom',
            title: 'DurianPy',
            role: 'converter',
            sourcePlatform: 'Meetup',
            isSample: false,
            outcome: 'failed',
            eventCount: 0,
            error: 'Timed out',
          },
        ],
        events: [
          {
            eventId: ev.id!,
            resolved: {
              event: ev,
              provenance: makeProvenance(),
              relationshipWarnings: [],
              validationWarnings: [],
            },
            feedId: 'webdavao',
            feedUrl: 'https://webdavao.org/events.atom',
            feedTitle: 'webDavao',
            feedRole: 'publisher',
            isSample: false,
            alsoInFeedTitles: [],
            entryUpdated: ev.updated_at,
          },
        ],
      };
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByText('Could not load Davao events'),
    ).toBeInTheDocument();
    expect(screen.getByText('Proxy temporarily unavailable.')).toBeInTheDocument();

    shouldFail = false;
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Davao Cloud Study Jam')).toBeInTheDocument();
    expect(
      screen.getByText(/Some feeds could not be reached: DurianPy/i),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Dismiss feed notice' }),
    );
    await waitFor(() => {
      expect(
        screen.queryByText(/Some feeds could not be reached/i),
      ).not.toBeInTheDocument();
    });
  });

  it('31. All Davao preserves bridged attribution on unsaved EventPage, supports nested ShareEventSheet, and refreshes with zero saved items', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const bridgedDocUrl =
      'https://bridge.example.com/meetup/durianpy/events/shared-talk.openajang.json';
    const bridgedEv = makeEvent({
      id: 'https://www.meetup.com/durianpy/events/shared-talk',
      url: 'https://www.meetup.com/durianpy/events/shared-talk/',
      title: 'DurianPy Shared Session',
      starts_at: '2026-11-05T18:00:00+08:00',
      ends_at: '2026-11-05T20:00:00+08:00',
      organizer: { name: 'DurianPy', url: 'https://www.meetup.com/durianpy/' },
      publisher: { name: 'lintas' },
    });

    let discoverCalls = 0;
    retrieval.setDiscover(async (opts) => {
      discoverCalls += 1;
      return {
        manifestTitle: 'Davao Tech Communities',
        manifestUpdatedAt: '2026-10-30T08:00:00Z',
        fetchedAt: '2026-10-30T08:00:00Z',
        cached: !opts?.force && discoverCalls > 1,
        feeds: [
          {
            feedId: 'durianpy',
            feedUrl: 'https://bridge.example.com/meetup/durianpy/events.atom',
            title: 'DurianPy',
            role: 'converter',
            sourcePlatform: 'Meetup',
            isSample: false,
            outcome: 'ok',
            eventCount: 1,
          },
        ],
        events: [
          {
            eventId: bridgedEv.id!,
            resolved: {
              event: bridgedEv,
              provenance: {
                ...makeProvenance({
                  suppliedUrl: bridgedDocUrl,
                  documentUrl: bridgedDocUrl,
                  declaredEventUrl: bridgedEv.url,
                  sourceHost: 'bridge.example.com',
                }),
              },
              relationshipWarnings: [],
              validationWarnings: [],
            },
            feedId: 'durianpy',
            feedUrl: 'https://bridge.example.com/meetup/durianpy/events.atom',
            feedTitle: 'DurianPy',
            feedRole: 'converter',
            sourcePlatform: 'Meetup',
            isSample: false,
            alsoInFeedTitles: [],
            entryUpdated: bridgedEv.updated_at,
          },
        ],
      };
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({ initialEntries: ['/'] });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    expect(await screen.findByText('DurianPy Shared Session')).toBeInTheDocument();
    expect(screen.getByText('DurianPy · Via Meetup bridge')).toBeInTheDocument();

    // Refresh all is visible even with 0 saved events and 0 followed feeds.
    await user.click(screen.getByRole('button', { name: 'Refresh all' }));
    expect(await screen.findByText('Refreshed Davao events')).toBeInTheDocument();
    expect(discoverCalls).toBe(2);

    // Open preview sheet, then open nested ShareEventSheet, then Escape closes only ShareEventSheet.
    await user.click(screen.getByText('DurianPy Shared Session'));
    const previewDialog = await screen.findByRole('dialog', { name: 'Event preview' });
    await user.click(within(previewDialog).getByRole('button', { name: 'Share event' }));
    expect(await screen.findByRole('dialog', { name: 'Share event' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Share event' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('dialog', { name: 'Event preview' })).toBeInTheDocument();

    // Expand to full EventPage (still unsaved) and confirm bridged attribution survives.
    await user.click(within(previewDialog).getByRole('button', { name: 'Full details' }));
    expect(
      await screen.findByText(
        /Converted from meetup\.com via lintas/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Found via DurianPy/i)).toBeInTheDocument();
  });

  it('32. shared /event?url=... link in a fresh browser lands cleanly with Discover back nav, Share, and Save', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const sharedUrl = 'https://davaojs.org/events/fresh-share/';
    const ev = makeEvent({
      id: 'https://davaojs.org/events/fresh-share',
      url: sharedUrl,
      title: 'Fresh Browser Share Event',
    });

    retrieval.setInspect(sharedUrl, {
      kind: 'event',
      suppliedUrl: sharedUrl,
      resolved: {
        event: ev,
        provenance: makeProvenance({
          suppliedUrl: sharedUrl,
          documentUrl: `${sharedUrl}event.openajang.json`,
          declaredEventUrl: sharedUrl,
          sourceHost: 'davaojs.org',
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    const history = createMemoryHistory({
      initialEntries: [`/event?url=${encodeURIComponent(sharedUrl)}`],
    });

    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const user = userEvent.setup();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Fresh Browser Share Event' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Discover' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(await screen.findByRole('dialog', { name: 'Share event' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Share event' })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Save event' }));
    expect(await screen.findByText('Saved to My Events')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Discover' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
    ).toBeInTheDocument();
  });

  it('33. desktop viewport renders top-bar primary navigation and Add link pill without duplicating the mobile bottom dock', async () => {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const desktopMql = {
      matches: true,
      media: '(min-width: 768px)',
      onchange: null,
      addEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
        listeners.add(cb);
      },
      removeEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
        listeners.delete(cb);
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    };

    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) => {
        if (query === '(min-width: 768px)') return desktopMql;
        return {
          matches: false,
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => true,
        };
      },
    });

    try {
      const retrieval = createFakeRetrievalAdapter();
      const storage = createMemoryStorageAdapter();
      const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
      const history = createMemoryHistory({ initialEntries: ['/'] });

      render(
        <App
          engine={engine}
          history={history}
          disableAutoRefresh
          nowOverride={FIXED_NOW}
        />,
      );

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
      ).toBeInTheDocument();

      const header = screen.getByRole('banner');
      const allNavs = screen.getAllByRole('navigation', {
        name: 'Primary navigation',
      });
      expect(allNavs).toHaveLength(1);
      expect(header).toContainElement(allNavs[0]);

      const allAddButtons = screen.getAllByRole('button', { name: 'Add link' });
      expect(allAddButtons).toHaveLength(1);
      expect(header).toContainElement(allAddButtons[0]);

      // Live switch back to mobile moves navigation out of the top header into the centered bottom dock,
      // while keeping the compact Add link icon inside the sticky top header.
      act(() => {
        desktopMql.matches = false;
        for (const cb of listeners) {
          cb({ matches: false, media: '(min-width: 768px)' } as MediaQueryListEvent);
        }
      });

      const mobileNav = screen.getByRole('navigation', {
        name: 'Primary navigation',
      });
      expect(header).not.toContainElement(mobileNav);
      expect(screen.getAllByRole('button', { name: 'Add link' })).toHaveLength(1);
      expect(header).toContainElement(
        screen.getByRole('button', { name: 'Add link' }),
      );
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('34. Manage link is hidden on All Davao and visible on Following when feeds are followed', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const feedUrl = 'https://davaojs.org/events.atom';
    const docUrl = 'https://davaojs.org/events/nov-meetup/event.openajang.json';
    const ev = makeEvent();

    retrieval.setInspect(docUrl, {
      kind: 'event',
      suppliedUrl: docUrl,
      resolved: {
        event: ev,
        provenance: makeProvenance({
          suppliedUrl: docUrl,
          documentUrl: docUrl,
          finalFetchedUrl: docUrl,
          declaredEventUrl: ev.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.subscribeFeed({
      kind: 'atom',
      id: feedUrl,
      title: 'DavaoJS',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'DavaoJS' },
      selfUrl: feedUrl,
      alternateUrl: 'https://davaojs.org',
      feedUrl,
      finalUrl: feedUrl,
      inferredRole: 'publisher',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: ev.id!,
          idStatus: 'origin-matched',
          title: ev.title,
          updated: ev.updated_at,
          eventUrl: ev.url,
          documentUrl: docUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });

    const history = createMemoryHistory({ initialEntries: ['/'] });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Davao events' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Manage' })).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: /Following/i }));
    expect(
      await screen.findByRole('link', { name: 'Manage' }),
    ).toBeInTheDocument();
  });

  it('35. past listing cards show date + time without Save when unsaved, and concluded /event promotes Visit organizer without Calendar (.ics)', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const feedUrl = 'https://davaojs.org/events.atom';
    const pastDocUrl = 'https://davaojs.org/events/retro-2025/event.openajang.json';
    const pastEv = makeEvent({
      id: 'https://davaojs.org/events/retro-2025',
      url: 'https://davaojs.org/events/retro-2025/',
      title: 'DavaoJS 2025 Year-End Retro',
      starts_at: '2025-12-12T18:30:00+08:00',
      ends_at: '2025-12-12T21:00:00+08:00',
      image: {
        url: 'https://davaojs.org/posters/retro-2025.jpg',
        alt: 'DavaoJS 2025 Retro cover',
      },
      organizer: { name: 'DavaoJS', url: 'https://davaojs.org' },
    });

    retrieval.setInspect(pastDocUrl, {
      kind: 'event',
      suppliedUrl: pastDocUrl,
      resolved: {
        event: pastEv,
        provenance: makeProvenance({
          suppliedUrl: pastDocUrl,
          documentUrl: pastDocUrl,
          finalFetchedUrl: pastDocUrl,
          declaredEventUrl: pastEv.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.subscribeFeed({
      kind: 'atom',
      id: feedUrl,
      title: 'DavaoJS',
      updated: '2025-12-01T08:00:00Z',
      author: { name: 'DavaoJS' },
      selfUrl: feedUrl,
      alternateUrl: 'https://davaojs.org',
      feedUrl,
      finalUrl: feedUrl,
      inferredRole: 'publisher',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: pastEv.id!,
          idStatus: 'origin-matched',
          title: pastEv.title,
          updated: pastEv.updated_at,
          eventUrl: pastEv.url,
          documentUrl: pastDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });

    const history = createMemoryHistory({ initialEntries: ['/?view=following'] });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    const pastSection = (await screen.findByText('DavaoJS 2025 Year-End Retro')).closest(
      'section',
    )!;
    // Past cards use full-color covers and keep the Ended badge and compact date.
    expect(
      within(pastSection).getByText(/Dec 12, 2025 · 6:30 PM/),
    ).toBeInTheDocument();
    expect(within(pastSection).getByText('Ended')).toBeInTheDocument();
    const pastThumb = pastSection.querySelector('img');
    expect(pastThumb).not.toBeNull();
    expect(pastThumb).not.toHaveClass('grayscale');
    expect(pastThumb).not.toHaveClass('opacity-70');
    const pastTitle = within(pastSection).getByText('DavaoJS 2025 Year-End Retro');
    expect(pastTitle).toHaveClass('text-ink');
    expect(pastTitle).not.toHaveClass('line-through');
    fireEvent.error(pastThumb!);
    expect(pastSection.querySelector('.tapok-date-ribbon')).toHaveTextContent('DEC');
    expect(
      within(pastSection).queryByRole('button', { name: /Save DavaoJS 2025 Year-End Retro/i }),
    ).not.toBeInTheDocument();

    // Open preview sheet and expand to concluded /event page.
    const user = userEvent.setup();
    const scrollTo = vi.spyOn(window, 'scrollTo');
    await user.click(pastTitle);
    const firstSheet = await screen.findByRole('dialog');
    expect(scrollTo).not.toHaveBeenCalled();

    await user.click(within(firstSheet).getByRole('button', { name: 'Close event preview' }));
    await waitFor(() => expect(history.location.pathname).toBe('/'));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(history.location.search).toBe('?view=following');

    await user.click(pastTitle);
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Ended')).toBeInTheDocument();
    const sheetRibbon = sheet.querySelector('.tapok-date-ribbon');
    expect(sheetRibbon).not.toBeNull();
    expect(sheetRibbon).not.toHaveClass('line-through');
    await user.click(within(sheet).getByRole('button', { name: /Full details/i }));

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'DavaoJS 2025 Year-End Retro',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Ended')).toBeInTheDocument();
    const pageRibbon = document.querySelector('article .tapok-date-ribbon');
    expect(pageRibbon).not.toBeNull();
    expect(pageRibbon).not.toHaveClass('line-through');
    expect(
      screen.getByRole('link', { name: 'Visit organizer' }),
    ).toHaveAttribute('href', 'https://davaojs.org');
    expect(
      screen.queryByRole('button', { name: 'Add to calendar (.ics)' }),
    ).not.toBeInTheDocument();
  });

  it('36. Demo badge renders on sample events and 1-click Remove demo data clears legacy demo data while preserving live items', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();
    const liveFeedUrl = 'https://davaojs.org/events.atom';
    const liveDocUrl = 'https://davaojs.org/events/live-meetup/event.openajang.json';
    const liveEv = makeEvent({
      id: 'https://davaojs.org/events/live-meetup',
      url: 'https://davaojs.org/events/live-meetup/',
      title: 'Live DavaoJS Meetup',
    });

    const demoFeedUrl = 'https://tapok.davao/demo/davao-open-web.atom';
    const demoDocUrl = 'https://tapok.davao/demo/events/sample-meetup.openajang.json';
    const demoEv = makeEvent({
      id: 'urn:openajang:demo:sample-meetup',
      url: 'https://tapok.davao/demo/events/sample-meetup',
      title: 'Built-In Demo Meetup',
      organizer: { name: 'Demo Organizers', url: 'https://tapok.davao/demo' },
    });

    retrieval.setInspect(liveDocUrl, {
      kind: 'event',
      suppliedUrl: liveDocUrl,
      resolved: {
        event: liveEv,
        provenance: makeProvenance({
          suppliedUrl: liveDocUrl,
          documentUrl: liveDocUrl,
          finalFetchedUrl: liveDocUrl,
          declaredEventUrl: liveEv.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });
    retrieval.setInspect(demoDocUrl, {
      kind: 'event',
      suppliedUrl: demoDocUrl,
      resolved: {
        event: demoEv,
        provenance: makeProvenance({
          suppliedUrl: demoDocUrl,
          documentUrl: demoDocUrl,
          finalFetchedUrl: demoDocUrl,
          declaredEventUrl: demoEv.url,
          sourceHost: 'tapok.davao',
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.subscribeFeed({
      kind: 'atom',
      id: liveFeedUrl,
      title: 'DavaoJS',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'DavaoJS' },
      selfUrl: liveFeedUrl,
      alternateUrl: 'https://davaojs.org',
      feedUrl: liveFeedUrl,
      finalUrl: liveFeedUrl,
      inferredRole: 'publisher',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: liveEv.id!,
          idStatus: 'origin-matched',
          title: liveEv.title,
          updated: liveEv.updated_at,
          eventUrl: liveEv.url,
          documentUrl: liveDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });
    await engine.subscribeFeed({
      kind: 'atom',
      id: demoFeedUrl,
      title: 'Demo Feed',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'Demo Organizers' },
      selfUrl: demoFeedUrl,
      alternateUrl: 'https://tapok.davao/demo',
      feedUrl: demoFeedUrl,
      finalUrl: demoFeedUrl,
      inferredRole: 'publisher',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: demoEv.id!,
          idStatus: 'origin-matched',
          title: demoEv.title,
          updated: demoEv.updated_at,
          eventUrl: demoEv.url,
          documentUrl: demoDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });
    await engine.saveEvent({
      event: liveEv,
      provenance: makeProvenance({
        documentUrl: liveDocUrl,
        finalFetchedUrl: liveDocUrl,
        declaredEventUrl: liveEv.url,
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });
    await engine.saveEvent({
      event: demoEv,
      provenance: makeProvenance({
        documentUrl: demoDocUrl,
        finalFetchedUrl: demoDocUrl,
        declaredEventUrl: demoEv.url,
        sourceHost: 'tapok.davao',
      }),
      relationshipWarnings: [],
      validationWarnings: [],
    });

    const history = createMemoryHistory({ initialEntries: ['/?view=following'] });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByText('Demo events are still saved in this browser'),
    ).toBeInTheDocument();
    expect(screen.getByText('Built-In Demo Meetup')).toBeInTheDocument();
    expect(screen.getByText('Live DavaoJS Meetup')).toBeInTheDocument();
    expect(screen.getByText('Demo')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Remove demo data' }));

    await waitFor(() => {
      expect(screen.queryByText('Built-In Demo Meetup')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Live DavaoJS Meetup')).toBeInTheDocument();
    expect(
      screen.queryByText('Demo events are still saved in this browser'),
    ).not.toBeInTheDocument();
    expect(engine.getSnapshot().feeds.map((f) => f.title)).toEqual(['DavaoJS']);
    expect(engine.getSnapshot().events.map((e) => e.event.title)).toEqual([
      'Live DavaoJS Meetup',
    ]);
  });

  it('37. Following deduplicates cross-linked same_as events across followed feeds', async () => {
    const retrieval = createFakeRetrievalAdapter();
    const storage = createMemoryStorageAdapter();

    const primaryFeedUrl = 'https://davaojs.org/events.atom';
    const primaryDocUrl = 'https://davaojs.org/events/shared-night/event.openajang.json';
    const primaryEv = makeEvent({
      id: 'https://davaojs.org/events/shared-night',
      url: 'https://davaojs.org/events/shared-night/',
      title: 'Davao Shared Build Night',
    });

    const mirrorFeedUrl = 'https://bridge.example.org/davao.atom';
    const mirrorDocUrl = 'https://bridge.example.org/events/shared-night.openajang.json';
    const mirrorEv = makeEvent({
      id: 'https://bridge.example.org/events/shared-night',
      url: 'https://bridge.example.org/events/shared-night/',
      same_as: ['https://www.davaojs.org/events/shared-night'],
      title: 'Davao Shared Build Night (Mirrored)',
    });

    retrieval.setInspect(primaryDocUrl, {
      kind: 'event',
      suppliedUrl: primaryDocUrl,
      resolved: {
        event: primaryEv,
        provenance: makeProvenance({
          suppliedUrl: primaryDocUrl,
          documentUrl: primaryDocUrl,
          finalFetchedUrl: primaryDocUrl,
          declaredEventUrl: primaryEv.url,
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });
    retrieval.setInspect(mirrorDocUrl, {
      kind: 'event',
      suppliedUrl: mirrorDocUrl,
      resolved: {
        event: mirrorEv,
        provenance: makeProvenance({
          suppliedUrl: mirrorDocUrl,
          documentUrl: mirrorDocUrl,
          finalFetchedUrl: mirrorDocUrl,
          declaredEventUrl: mirrorEv.url,
          sourceHost: 'bridge.example.org',
          viaDiscovery: false,
        }),
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const engine = createReaderEngine({ retrieval, storage, now: () => FIXED_NOW });
    await engine.init();
    await engine.subscribeFeed({
      kind: 'atom',
      id: primaryFeedUrl,
      title: 'DavaoJS',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'DavaoJS' },
      selfUrl: primaryFeedUrl,
      alternateUrl: 'https://davaojs.org',
      feedUrl: primaryFeedUrl,
      finalUrl: primaryFeedUrl,
      inferredRole: 'publisher',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: primaryEv.id!,
          idStatus: 'origin-matched',
          title: primaryEv.title,
          updated: primaryEv.updated_at,
          eventUrl: primaryEv.url,
          documentUrl: primaryDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });
    await engine.subscribeFeed({
      kind: 'atom',
      id: mirrorFeedUrl,
      title: 'Davao Community Mirror',
      updated: '2026-10-29T08:00:00Z',
      author: { name: 'Davao Community Mirror' },
      selfUrl: mirrorFeedUrl,
      alternateUrl: 'https://bridge.example.org',
      feedUrl: mirrorFeedUrl,
      finalUrl: mirrorFeedUrl,
      inferredRole: 'directory',
      totalEntries: 1,
      truncated: false,
      omittedEntries: 0,
      issues: [],
      entries: [
        {
          index: 0,
          id: mirrorEv.id!,
          idStatus: 'origin-matched',
          title: mirrorEv.title,
          updated: mirrorEv.updated_at,
          eventUrl: mirrorEv.url,
          documentUrl: mirrorDocUrl,
          categories: [],
          links: [],
          issues: [],
          usable: true,
        },
      ],
    });

    const history = createMemoryHistory({ initialEntries: ['/?view=following'] });
    render(
      <App
        engine={engine}
        history={history}
        disableAutoRefresh
        nowOverride={FIXED_NOW}
      />,
    );

    expect(
      await screen.findByText('Davao Shared Build Night'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Davao Shared Build Night (Mirrored)'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Also in Davao Community Mirror'),
    ).toBeInTheDocument();
  });
});
