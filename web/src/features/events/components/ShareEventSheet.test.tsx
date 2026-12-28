import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OpenAjangEvent } from '@openajang/core';
import type { SavedEventRecord } from '@/features/reader/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router';
import {
  ReaderProvider,
  createReaderEngine,
} from '@/features/reader';
import { createFakeRetrievalAdapter } from '@/features/reader/adapters/fakeRetrieval';
import { createMemoryStorageAdapter } from '@/features/reader/adapters/memoryStorage';
import { ToastProvider } from '@/ui';
import { buildEventDisplayModel } from '../display';
import { EventPage } from './EventPage';
import { ListingRow } from './ListingRow';
import { ProvenanceDisclosure } from './ProvenanceDisclosure';
import { ShareEventSheet } from './ShareEventSheet';

function makeRecord(overrides?: {
  event?: Partial<OpenAjangEvent>;
  sourceBinding?: Partial<SavedEventRecord['sourceBinding']>;
  feedProvenance?: SavedEventRecord['feedProvenance'];
}): SavedEventRecord {
  const event: OpenAjangEvent = {
    openajang: '0.1',
    type: 'event',
    id: 'https://www.meetup.com/durianpy/events/123/',
    url: 'https://www.meetup.com/durianpy/events/123/',
    title: 'DurianPy Python Night',
    status: 'scheduled',
    updated_at: '2026-11-01T08:00:00Z',
    starts_at: '2026-11-18T18:00:00+08:00',
    ends_at: '2026-11-18T20:00:00+08:00',
    time_zone: 'Asia/Manila',
    organizer: { name: 'DurianPy' },
    publisher: { name: 'lintas' },
    location: {
      type: 'physical',
      physical: { name: 'The Annex', address: { locality: 'Davao City' } },
    },
    tickets: [
      { id: 'free', name: 'Community seat', price: { amount: '0', currency: 'PHP' } },
    ],
    ...overrides?.event,
  };

  return {
    id: event.id ?? 'https://www.meetup.com/durianpy/events/123/',
    event,
    savedAt: '2026-11-01T09:00:00Z',
    sourceBinding: {
      suppliedUrl: 'https://www.meetup.com/durianpy/events/123/',
      documentUrl: 'https://bridge.tapok.dev/meetup/durianpy/123.json',
      documentOrigin: 'https://bridge.tapok.dev',
      htmlEventUrl: null,
      declaredEventUrl: 'https://www.meetup.com/durianpy/events/123/',
      trustLabel: 'unverified_source',
      relationshipWarnings: [],
      redirectHistory: [],
      validators: {},
      verifiedAt: '2026-11-01T09:00:00Z',
      ...overrides?.sourceBinding,
    },
    feedProvenance: overrides?.feedProvenance ?? {
      feedId: 'durianpy-meetup',
      feedUrl: 'https://bridge.tapok.dev/meetup/durianpy.atom',
      feedTitle: 'DurianPy (Meetup)',
      feedRole: 'directory',
      directoryRole: 'converter',
      sourcePlatform: 'Meetup',
      entryId: 'entry-123',
      entryUpdated: '2026-11-01T08:00:00Z',
      discoveredAt: '2026-11-01T09:00:00Z',
    },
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

describe('ShareEventSheet', () => {
  const originalShare = navigator.share;

  beforeEach(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: undefined,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: originalShare,
    });
  });

  it('renders compact preview card, collapsible invite text, external intents, and copies links with inline feedback', async () => {
    const user = userEvent.setup();
    const record = makeRecord();
    const model = buildEventDisplayModel(record, new Date('2026-11-10T08:00:00Z'));
    const writeTextSpy = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined);

    render(
      <ToastProvider>
        <ShareEventSheet open onOpenChange={() => {}} model={model} />
      </ToastProvider>,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Share event' });
    expect(dialog).toBeVisible();
    expect(screen.getByText('Share event')).toBeVisible();
    expect(screen.getByText('DurianPy Python Night')).toBeVisible();
    expect(screen.getByText('Wed, Nov 18 · 6:00 PM · The Annex')).toBeVisible();
    expect(
      screen.getByText(`Direct link on ${window.location.hostname.replace(/^www\./i, '')}`),
    ).toBeVisible();
    expect(dialog.textContent ?? '').not.toContain('%3A');
    expect(dialog.textContent ?? '').not.toContain('?url=');
    expect(
      screen.queryByRole('region', { name: 'Invite message preview' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Share via device/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Preview chat invite/i }));
    const inviteRegion = await screen.findByRole('region', {
      name: 'Invite message preview',
    });
    expect(inviteRegion).toHaveTextContent('Free · Hosted by DurianPy');
    expect(inviteRegion).toHaveTextContent('6:00 PM to 8:00 PM');

    const expectedShareUrl = `${window.location.origin}/event?url=${encodeURIComponent(
      record.sourceBinding.documentUrl,
    )}`;

    await user.click(screen.getByRole('button', { name: 'Copy direct link' }));
    expect(writeTextSpy).toHaveBeenCalledWith(expectedShareUrl);
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await screen.findByText('Direct link copied')).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: 'Copy invite for Messenger' }),
    );
    expect(writeTextSpy).toHaveBeenLastCalledWith(
      expect.stringContaining(expectedShareUrl),
    );
    expect(await screen.findByRole('button', { name: 'Copied invite' })).toBeVisible();

    const fbLink = screen.getByRole('link', { name: 'Share on Facebook' });
    const waLink = screen.getByRole('link', { name: 'Share on WhatsApp' });
    const xLink = screen.getByRole('link', { name: 'Share on X' });
    const originalBtn = screen.getByRole('button', {
      name: 'Copy original page link (meetup.com)',
    });
    for (const link of [fbLink, waLink, xLink]) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link).toHaveClass('size-11', 'rounded-full');
      expect(link.querySelector('svg')).not.toBeNull();
      expect(link.textContent?.trim()).toBe('');
    }
    expect(fbLink).toHaveAttribute('title', 'Share on Facebook');
    expect(waLink).toHaveAttribute('title', 'Share on WhatsApp');
    expect(xLink).toHaveAttribute('title', 'Share on X');
    expect(fbLink.getAttribute('href')).toContain(
      'https://www.facebook.com/sharer/sharer.php?u=',
    );
    expect(waLink.getAttribute('href')).toContain('https://wa.me/?text=');
    expect(xLink.getAttribute('href')).toContain('https://x.com/intent/tweet?text=');

    expect(originalBtn).toHaveClass(
      'size-11',
      'rounded-full',
      'text-ink',
      'hover:text-accent-text',
    );
    expect(originalBtn).toHaveAttribute('title', 'Copy link to meetup.com');
    expect(originalBtn.querySelector('svg')).not.toBeNull();
    expect(originalBtn.textContent?.trim()).toBe('');

    await user.click(originalBtn);
    expect(writeTextSpy).toHaveBeenLastCalledWith(
      record.sourceBinding.declaredEventUrl,
    );
    expect(originalBtn).toHaveAttribute('title', 'Copied original link');
    expect(originalBtn.querySelector('svg')).toHaveClass('text-positive-text');
    expect(
      await screen.findByText('Original page link copied'),
    ).toBeVisible();
    expect(dialog.textContent ?? '').not.toMatch(/[\u2013\u2014]/);
  });

  it('shows safe thumbnail when event image is present and falls back on error', async () => {
    const record = makeRecord({
      event: {
        image: { url: 'https://cdn.example.org/poster.jpg', alt: 'Poster' },
      },
    });
    const model = buildEventDisplayModel(record, new Date('2026-11-10T08:00:00Z'));

    render(
      <ToastProvider>
        <ShareEventSheet open onOpenChange={() => {}} model={model} />
      </ToastProvider>,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Share event' });
    const img = dialog.querySelector('img');
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute('src', 'https://cdn.example.org/poster.jpg');
    fireEvent.error(img!);
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.textContent ?? '').toContain('NOV');
    expect(dialog.textContent ?? '').toContain('18');
  });

  it('shows Share via device when navigator.share is available and ignores AbortError', async () => {
    const user = userEvent.setup();
    const abortError = new Error('User cancelled');
    abortError.name = 'AbortError';
    const shareSpy = vi.fn().mockRejectedValueOnce(abortError);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: shareSpy,
    });

    const record = makeRecord();
    const model = buildEventDisplayModel(record, new Date('2026-11-10T08:00:00Z'));

    render(
      <ToastProvider>
        <ShareEventSheet open onOpenChange={() => {}} model={model} />
      </ToastProvider>,
    );

    const nativeBtn = await screen.findByRole('button', {
      name: 'Share via device',
    });
    expect(nativeBtn).toHaveClass(
      'size-11',
      'rounded-full',
      'text-ink',
      'hover:text-accent-text',
    );
    expect(nativeBtn).toHaveAttribute('title', 'Share via device');
    expect(nativeBtn.textContent?.trim()).toBe('');
    expect(nativeBtn.querySelector('svg')).not.toBeNull();
    await user.click(nativeBtn);
    expect(shareSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'DurianPy Python Night',
        url: expect.stringContaining('/event?url='),
      }),
    );
    expect(
      screen.queryByText('Could not open device share menu'),
    ).not.toBeInTheDocument();
  });

  it('hides Copy original page when declaredEventUrl is not safe http(s)', async () => {
    const record = makeRecord({
      sourceBinding: {
        declaredEventUrl: 'javascript:alert(1)',
      },
    });
    const model = buildEventDisplayModel(record, new Date('2026-11-10T08:00:00Z'));

    render(
      <ToastProvider>
        <ShareEventSheet open onOpenChange={() => {}} model={model} />
      </ToastProvider>,
    );

    await screen.findByRole('dialog', { name: 'Share event' });
    expect(
      screen.queryByRole('button', { name: /Copy original page link/i }),
    ).not.toBeInTheDocument();
  });
});

describe('Source attribution wiring', () => {
  it('shows bridged source label in ListingRow and Source type in ProvenanceDisclosure', async () => {
    const user = userEvent.setup();
    const record = makeRecord();
    const model = buildEventDisplayModel(record, new Date('2026-11-10T08:00:00Z'));

    render(
      <div>
        <ListingRow model={model} onOpen={() => {}} />
        <ProvenanceDisclosure record={record} />
      </div>,
    );

    expect(screen.getByText('DurianPy · Via Meetup bridge')).toBeVisible();

    await user.click(screen.getByRole('button', { name: /Source & provenance/i }));
    expect(screen.getByText('Source type')).toBeVisible();
    expect(screen.getByText('Bridged listing (Meetup)')).toBeVisible();
  });
});

describe('EventPage topbar Share trigger', () => {
  it('exposes a 1-tap Share event button in the sticky header for unsaved events', async () => {
    const user = userEvent.setup();
    const record = makeRecord();
    const retrieval = createFakeRetrievalAdapter();
    retrieval.setInspect(record.sourceBinding.documentUrl, {
      kind: 'event',
      suppliedUrl: record.sourceBinding.documentUrl,
      resolved: {
        event: record.event,
        provenance: {
          suppliedUrl: record.sourceBinding.documentUrl,
          finalFetchedUrl: record.sourceBinding.documentUrl,
          documentUrl: record.sourceBinding.documentUrl,
          declaredEventUrl: record.sourceBinding.declaredEventUrl,
          retrievedAt: '2026-11-10T08:00:00Z',
          sourceHost: 'bridge.tapok.dev',
          redirectHistory: [],
          viaDiscovery: false,
          contentType: 'application/vnd.openajang+json',
          validators: {},
        },
        relationshipWarnings: [],
        validationWarnings: [],
      },
      discoveredFeeds: [],
    });

    const storage = createMemoryStorageAdapter();
    const fixedNow = new Date('2026-11-10T08:00:00Z');
    const engine = createReaderEngine({
      retrieval,
      storage,
      now: () => fixedNow,
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const rootRoute = createRootRoute({
      component: () => (
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <ReaderProvider engine={engine} disableAutoRefresh nowOverride={fixedNow}>
              <EventPage
                eventId={null}
                eventUrl={record.sourceBinding.documentUrl}
                from="following"
                feedId={null}
                onNavigateBack={() => {}}
                onSaved={() => {}}
                onRemoved={() => {}}
              />
            </ReaderProvider>
          </ToastProvider>
        </QueryClientProvider>
      ),
    });
    const router = createRouter({
      routeTree: rootRoute,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    await router.load();

    render(<RouterProvider router={router} />);

    const headerShareBtn = await screen.findByRole('button', {
      name: 'Share event',
    });
    expect(headerShareBtn).toBeVisible();
    await user.click(headerShareBtn);
    expect(await screen.findByRole('dialog', { name: 'Share event' })).toBeVisible();
  });
});
