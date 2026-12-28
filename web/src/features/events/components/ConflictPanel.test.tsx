import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OpenAjangEvent } from '@openajang/core';
import type { SavedEventRecord, SourceConflict } from '@/features/reader/types';
import { ConflictPanel } from './ConflictPanel';

afterEach(() => {
  cleanup();
});

function makeEvent(overrides: Partial<OpenAjangEvent> = {}): OpenAjangEvent {
  return {
    openajang: '0.1',
    type: 'event',
    id: 'urn:lintas:luma:evt-1',
    url: 'https://webdavao.org/events/build-night/',
    title: 'WebDavao Build Night',
    status: 'scheduled',
    starts_at: '2027-06-15T18:00:00+08:00',
    ends_at: '2027-06-15T21:00:00+08:00',
    time_zone: 'Asia/Manila',
    location: {
      type: 'physical',
      physical: { name: 'Community Hub', address: { locality: 'Davao City', country: 'PH' } },
    },
    organizer: { name: 'WebDavao' },
    publisher: { name: 'lintas' },
    registration: {
      required: true,
      status: 'open',
      url: 'https://luma.com/webdavao-register',
    },
    updated_at: '2027-05-01T08:00:00Z',
    ...overrides,
  };
}

function makeRecord(event: OpenAjangEvent = makeEvent()): SavedEventRecord {
  return {
    id: event.id!,
    event,
    savedAt: '2027-05-01T09:00:00Z',
    sourceBinding: {
      suppliedUrl: 'https://bridge.example/events/luma/evt-1.json',
      documentUrl: 'https://bridge.example/events/luma/evt-1.json',
      documentOrigin: 'https://bridge.example',
      htmlEventUrl: null,
      declaredEventUrl: 'https://webdavao.org/events/build-night/',
      trustLabel: 'unverified_source',
      sourceRelationship: 'unverified',
      relationshipWarnings: [],
      redirectHistory: [],
      validators: {},
      verifiedAt: '2027-05-01T09:00:00Z',
    },
    feedProvenance: null,
    refreshState: {
      freshness: 'stale',
      availability: 'removed_410',
      lastCheckedAt: '2027-05-01T09:00:00Z',
      lastAttemptAt: '2027-05-02T09:00:00Z',
      lastHttpStatus: 410,
      lastOutcome: 'gone',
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

describe('ConflictPanel', () => {
  it('shows Event ID, publisher, trust badges, and date/link warnings on different_event_id conflict and triggers onResolve', async () => {
    const user = userEvent.setup();
    const onResolve = vi.fn();
    const record = makeRecord();
    const candidateEvent = makeEvent({
      id: 'https://webdavao.org/events/build-night-2028/',
      publisher: { name: 'webDavao' },
      starts_at: '2028-06-15T18:00:00+08:00',
      ends_at: '2028-06-15T21:00:00+08:00',
      registration: {
        required: true,
        status: 'open',
        url: 'https://webdavao.org/register-2028',
      },
    });
    const conflict: SourceConflict = {
      detectedAt: '2027-05-02T09:00:00Z',
      reason: 'different_event_id',
      candidateEvent,
      candidateProvenance: {
        suppliedUrl: 'https://webdavao.org/events/build-night/',
        finalFetchedUrl: 'https://webdavao.org/events/build-night/event.openajang.json',
        documentUrl: 'https://webdavao.org/events/build-night/event.openajang.json',
        declaredEventUrl: 'https://webdavao.org/events/build-night/',
        retrievedAt: '2027-05-02T09:00:00Z',
        sourceHost: 'webdavao.org',
        redirectHistory: [],
        viaDiscovery: true,
        contentType: 'application/vnd.openajang+json',
        validators: {},
      },
      candidateSourceRelationship: 'source-linked',
      candidateRelationshipWarnings: [],
      candidateValidationWarnings: [],
      registrationUrlChanged: true,
      ticketUrlsChanged: false,
      datesChanged: true,
      changedFields: ['id', 'starts_at', 'ends_at', 'registration'],
    };

    render(
      <ConflictPanel
        record={record}
        conflict={conflict}
        onResolve={onResolve}
      />,
    );

    expect(screen.getByText('Source conflict')).toBeInTheDocument();
    expect(
      screen.getByText(/A source-linked publisher returned a document with a different event ID/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Unverified source')).toBeInTheDocument();
    expect(screen.getByText('Source-linked')).toBeInTheDocument();
    expect(screen.getAllByText('Effective Event ID')).toHaveLength(2);
    expect(screen.getByText(record.id)).toBeInTheDocument();
    expect(screen.getByText(candidateEvent.id!)).toBeInTheDocument();
    expect(screen.getByText('lintas')).toBeInTheDocument();
    expect(screen.getByText('webDavao')).toBeInTheDocument();
    expect(screen.getByText('Payment links and event dates changed')).toBeInTheDocument();
    expect(screen.getByText(/reused an annual event page/i)).toBeInTheDocument();
    expect(screen.getAllByText('Different')).toHaveLength(2);
    expect(screen.getAllByText('Changed')).toHaveLength(4);
    expect(
      screen.getByText('Switching replaces this saved listing with the new event ID.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Switch to new source' }));
    expect(onResolve).toHaveBeenCalledWith('switch_source');

    await user.click(screen.getByRole('button', { name: 'Keep current source' }));
    expect(onResolve).toHaveBeenCalledWith('keep_current');
  });

  it('shows standalone Event dates differ notice when dates change without payment link changes', () => {
    const record = makeRecord();
    const candidateEvent = makeEvent({
      id: 'https://webdavao.org/events/build-night-2028/',
      publisher: { name: 'webDavao' },
      starts_at: '2028-06-15T18:00:00+08:00',
      ends_at: '2028-06-15T21:00:00+08:00',
    });
    const conflict: SourceConflict = {
      detectedAt: '2027-05-02T09:00:00Z',
      reason: 'different_event_id',
      candidateEvent,
      candidateProvenance: {
        suppliedUrl: 'https://webdavao.org/events/build-night/',
        finalFetchedUrl: 'https://webdavao.org/events/build-night/event.openajang.json',
        documentUrl: 'https://webdavao.org/events/build-night/event.openajang.json',
        declaredEventUrl: 'https://webdavao.org/events/build-night/',
        retrievedAt: '2027-05-02T09:00:00Z',
        sourceHost: 'webdavao.org',
        redirectHistory: [],
        viaDiscovery: true,
        contentType: 'application/vnd.openajang+json',
        validators: {},
      },
      candidateSourceRelationship: 'source-linked',
      candidateRelationshipWarnings: [],
      candidateValidationWarnings: [],
      registrationUrlChanged: false,
      ticketUrlsChanged: false,
      datesChanged: true,
      changedFields: ['id', 'starts_at', 'ends_at'],
    };

    render(
      <ConflictPanel
        record={record}
        conflict={conflict}
        onResolve={vi.fn()}
      />,
    );

    expect(screen.getByText('Event dates differ')).toBeInTheDocument();
    expect(
      screen.queryByText('Payment or registration links changed'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Payment links and event dates changed'),
    ).not.toBeInTheDocument();
  });

  it('displays Not specified when publisher is omitted and avoids date warning when dates match on different_origin conflict', () => {
    const record = makeRecord(makeEvent({ publisher: undefined }));
    const candidateEvent = makeEvent({
      publisher: { name: 'Mirror Host' },
      registration: record.event.registration,
    });
    const conflict: SourceConflict = {
      detectedAt: '2027-05-02T09:00:00Z',
      reason: 'different_origin',
      candidateEvent,
      candidateProvenance: {
        suppliedUrl: 'https://mirror.example/event.json',
        finalFetchedUrl: 'https://mirror.example/event.json',
        documentUrl: 'https://mirror.example/event.json',
        declaredEventUrl: 'https://webdavao.org/events/build-night/',
        retrievedAt: '2027-05-02T09:00:00Z',
        sourceHost: 'mirror.example',
        redirectHistory: [],
        viaDiscovery: false,
        contentType: 'application/vnd.openajang+json',
        validators: {},
      },
      candidateSourceRelationship: 'unverified',
      candidateRelationshipWarnings: [],
      candidateValidationWarnings: [],
      registrationUrlChanged: false,
      ticketUrlsChanged: false,
      datesChanged: false,
      changedFields: ['publisher'],
    };

    render(
      <ConflictPanel
        record={record}
        conflict={conflict}
        onResolve={vi.fn()}
      />,
    );

    expect(screen.getByText('Not specified')).toBeInTheDocument();
    expect(screen.getByText('Mirror Host')).toBeInTheDocument();
    expect(screen.queryByText('Event dates differ')).not.toBeInTheDocument();
    expect(screen.queryByText('Payment or registration links changed')).not.toBeInTheDocument();
  });
});
