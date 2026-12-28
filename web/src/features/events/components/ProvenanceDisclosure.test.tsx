import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OpenAjangEvent } from '@openajang/core';
import type { SavedEventRecord } from '@/features/reader/types';
import { PROVENANCE_EXTENSION_KEY } from '../provenanceExtension';
import { ProvenanceDisclosure } from './ProvenanceDisclosure';

afterEach(() => {
  cleanup();
});

function makeRecord(
  eventOverrides: Partial<OpenAjangEvent> = {},
  recordOverrides: Partial<SavedEventRecord> = {},
): SavedEventRecord {
  const event: OpenAjangEvent = {
    openajang: '0.1',
    type: 'event',
    id: 'urn:lintas:luma:evt-1',
    url: 'https://luma.com/3nzv58t2',
    title: 'WebDavao Build Night',
    status: 'scheduled',
    starts_at: '2027-06-15T18:00:00+08:00',
    location: {
      type: 'physical',
      physical: { name: 'Community Hub', address: { locality: 'Davao City', country: 'PH' } },
    },
    organizer: { name: 'WebDavao' },
    publisher: { name: 'lintas' },
    updated_at: '2027-05-01T08:00:00Z',
    ...eventOverrides,
  };

  return {
    id: event.id!,
    event,
    savedAt: '2027-05-01T09:00:00Z',
    sourceBinding: {
      suppliedUrl: 'https://bridge.example/events/luma/abc.json',
      documentUrl: 'https://bridge.example/events/luma/abc.json',
      documentOrigin: 'https://bridge.example',
      htmlEventUrl: null,
      declaredEventUrl: 'https://luma.com/3nzv58t2',
      trustLabel: 'unverified_source',
      sourceRelationship: 'unverified',
      relationshipWarnings: [],
      redirectHistory: [],
      validators: {},
      verifiedAt: '2027-05-01T09:00:00Z',
    },
    feedProvenance: {
      feedId: 'urn:lintas:feed:luma:webdavao',
      feedUrl: 'https://bridge.example/feeds/luma/webdavao.atom',
      feedTitle: 'WebDavao',
      feedRole: 'directory',
      entryId: event.id!,
      entryIdStatus: 'unverified',
      entryUpdated: '2027-05-01T08:00:00Z',
      discoveredAt: '2027-05-01T09:00:00Z',
    },
    refreshState: {
      freshness: 'fresh',
      availability: 'active',
      lastCheckedAt: '2027-05-01T09:00:00Z',
      lastAttemptAt: '2027-05-01T09:00:00Z',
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
    ...recordOverrides,
  };
}

describe('ProvenanceDisclosure with openajang:provenance-unstable', () => {
  it('renders valid publisher-disclosed provenance as unverified self-assertion with safe links and conflict details', async () => {
    const user = userEvent.setup();
    const record = makeRecord({
      extensions: {
        [PROVENANCE_EXTENSION_KEY]: {
          method: 'merged',
          sources: [
            {
              url: 'https://luma.com/3nzv58t2',
              role: 'primary',
              format: 'html',
            },
            {
              url: 'https://listings.example.net/webdavao-2027',
              role: 'conflicting',
              format: 'schema.org',
              upstream_modified_at: '2027-04-30T10:00:00Z',
            },
          ],
          conflicted_fields: ['starts_at', 'location.physical.name'],
          converted_by: 'lintas/0.1.0',
          note: 'Secondary listing reports a later start time.',
        },
      },
    });

    render(<ProvenanceDisclosure record={record} />);
    await user.click(screen.getByRole('button', { name: /source & provenance/i }));

    // Core trust stays Unverified source — never Source-linked or Organizer verified.
    expect(screen.getByText('Unverified source')).toBeInTheDocument();
    expect(screen.queryByText('Source-linked')).not.toBeInTheDocument();
    expect(screen.queryByText(/organizer verified/i)).not.toBeInTheDocument();

    // Feed role and hardened idStatus surfaced cleanly.
    expect(screen.getByText(/Directory feed/)).toBeInTheDocument();
    expect(screen.getByText(/Entry ID authority unverified/)).toBeInTheDocument();

    // Publisher-disclosed provenance details.
    expect(screen.getByText('Publisher-disclosed provenance')).toBeInTheDocument();
    expect(screen.getByText('Merged listing')).toBeInTheDocument();
    expect(screen.getByText('Unverified self-assertion')).toBeInTheDocument();
    expect(
      screen.getByText(/Self-asserted by lintas; does not verify organizer authorization/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Secondary listing reports a later start time.'),
    ).toBeInTheDocument();
    expect(screen.getByText('starts_at')).toBeInTheDocument();
    expect(screen.getByText('location.physical.name')).toBeInTheDocument();
    expect(screen.getByText('Primary source')).toBeInTheDocument();
    expect(screen.getByText('Conflicting source')).toBeInTheDocument();
    expect(screen.getByText('lintas/0.1.0')).toBeInTheDocument();

    const primaryLink = screen.getByRole('link', { name: 'https://luma.com/3nzv58t2' });
    expect(primaryLink).toHaveAttribute('href', 'https://luma.com/3nzv58t2');
    expect(primaryLink).toHaveAttribute('rel', 'noopener noreferrer');

    const conflictLink = screen.getByRole('link', {
      name: 'https://listings.example.net/webdavao-2027',
    });
    expect(conflictLink).toHaveAttribute('href', 'https://listings.example.net/webdavao-2027');
    expect(screen.getByText(/Upstream modified/i)).toBeInTheDocument();
  });

  it('ignores malformed provenance extension completely while preserving core provenance UI', async () => {
    const user = userEvent.setup();
    const record = makeRecord({
      extensions: {
        [PROVENANCE_EXTENSION_KEY]: {
          method: 'converted',
          sources: [{ url: 'https://user:pass@luma.com/3nzv58t2', role: 'primary' }],
          note: 'Should be ignored because of credentials in URL.',
        },
      },
    });

    render(<ProvenanceDisclosure record={record} />);
    await user.click(screen.getByRole('button', { name: /source & provenance/i }));

    expect(screen.getByText('Unverified source')).toBeInTheDocument();
    expect(screen.queryByText('Publisher-disclosed provenance')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Should be ignored because of credentials in URL.'),
    ).not.toBeInTheDocument();
  });

  it('omits disclosed provenance section cleanly when extension is absent', async () => {
    const user = userEvent.setup();
    render(<ProvenanceDisclosure record={makeRecord()} />);
    await user.click(screen.getByRole('button', { name: /source & provenance/i }));

    expect(screen.getByText('Unverified source')).toBeInTheDocument();
    expect(screen.getByText('Publisher')).toBeInTheDocument();
    expect(screen.getByText('lintas')).toBeInTheDocument();
    expect(screen.queryByText('Publisher-disclosed provenance')).not.toBeInTheDocument();
  });

  it('shows Publisher safely linked for native source-linked records and Not specified when omitted', async () => {
    const user = userEvent.setup();
    const nativeRecord = makeRecord(
      {
        id: 'https://webdavao.org/events/build-night/',
        url: 'https://webdavao.org/events/build-night/',
        publisher: { name: 'webDavao', url: 'https://webdavao.org/' },
      },
      {
        id: 'https://webdavao.org/events/build-night/',
        sourceBinding: {
          suppliedUrl: 'https://webdavao.org/events/build-night/',
          documentUrl: 'https://webdavao.org/events/build-night/event.openajang.json',
          documentOrigin: 'https://webdavao.org',
          htmlEventUrl: 'https://webdavao.org/events/build-night/',
          declaredEventUrl: 'https://webdavao.org/events/build-night/',
          trustLabel: 'source_linked',
          sourceRelationship: 'source-linked',
          relationshipWarnings: [],
          redirectHistory: [],
          validators: {},
          verifiedAt: '2027-05-01T09:00:00Z',
        },
        feedProvenance: null,
      },
    );

    const { rerender } = render(<ProvenanceDisclosure record={nativeRecord} />);
    await user.click(screen.getByRole('button', { name: /source & provenance/i }));

    expect(screen.getByText('Source type')).toBeInTheDocument();
    expect(screen.getByText('Direct organizer site')).toBeInTheDocument();
    expect(screen.getByText('Effective Event ID')).toBeInTheDocument();
    const pubLink = screen.getByRole('link', { name: 'webDavao' });
    expect(pubLink).toHaveAttribute('href', 'https://webdavao.org/');
    expect(pubLink).toHaveAttribute('rel', 'noopener noreferrer');

    rerender(
      <ProvenanceDisclosure
        record={makeRecord({ publisher: undefined })}
      />,
    );
    expect(screen.getByText('Not specified')).toBeInTheDocument();
  });
});
