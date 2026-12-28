import { describe, expect, it } from 'vitest';
import type { OpenAjangEvent } from '@openajang/core';
import {
  buildHostProfiles,
  computeMonogramInitials,
  deriveEventViewState,
  sanitizeEmail,
  sanitizePhone,
} from './eventViewState';

const BASE_EVENT: OpenAjangEvent = {
  openajang: '0.1',
  type: 'event',
  id: 'https://davaojs.org/events/nov',
  url: 'https://davaojs.org/events/nov/',
  title: 'DavaoJS Meetup',
  status: 'scheduled',
  updated_at: '2026-10-29T08:00:00Z',
  starts_at: '2026-11-14T18:00:00+08:00',
  organizer: {
    name: 'Davao Open Web',
    url: 'https://www.davaoopenweb.org',
    email: 'hello@davaoopenweb.org',
    phone: '+63 82 555 0101',
  },
  co_organizers: [
    { name: 'Mindanao Indie Makers', url: 'https://indie.davao.dev' },
  ],
  location: { type: 'virtual', virtual: { name: 'Jitsi' } },
};

describe('eventViewState', () => {
  it('computes deterministic monogram initials and sanitizes email/phone safely', () => {
    expect(computeMonogramInitials('Davao Open Web')).toBe('DO');
    expect(computeMonogramInitials('DavaoJS')).toBe('DA');
    expect(computeMonogramInitials('   ')).toBe('?');

    expect(sanitizeEmail('hello@davao.dev')).toBe('hello@davao.dev');
    expect(sanitizeEmail('not an email')).toBeNull();
    expect(sanitizePhone('+63 917 555 0101')).toBe('+63 917 555 0101');
    expect(sanitizePhone('no digits here')).toBeNull();
  });

  it('builds structured HostProfile entries for primary organizer and co-organizers', () => {
    const hosts = buildHostProfiles(BASE_EVENT);
    expect(hosts).toHaveLength(2);
    expect(hosts[0]).toMatchObject({
      name: 'Davao Open Web',
      role: 'organizer',
      initials: 'DO',
      domain: 'davaoopenweb.org',
      email: 'hello@davaoopenweb.org',
      phone: '+63 82 555 0101',
    });
    expect(hosts[1]).toMatchObject({
      name: 'Mindanao Indie Makers',
      role: 'co_organizer',
      initials: 'MI',
      domain: 'indie.davao.dev',
    });
  });

  it('derives loading and error states cleanly when no displayModel is ready', () => {
    expect(
      deriveEventViewState({
        snapshotLoaded: false,
        savedRecord: null,
        displayModel: null,
        loadingPreview: false,
        previewError: null,
        hasEventUrl: false,
      }),
    ).toEqual({ kind: 'loading' });

    expect(
      deriveEventViewState({
        snapshotLoaded: true,
        savedRecord: null,
        displayModel: null,
        loadingPreview: false,
        previewError: 'Network failed',
        hasEventUrl: true,
      }),
    ).toEqual({
      kind: 'error',
      reason: 'preview_failed',
      message: 'Network failed',
      canRetry: true,
    });

    expect(
      deriveEventViewState({
        snapshotLoaded: true,
        savedRecord: null,
        displayModel: null,
        loadingPreview: false,
        previewError: null,
        hasEventUrl: false,
      }),
    ).toEqual({
      kind: 'error',
      reason: 'missing',
      message: 'This saved event could not be found on this device.',
      canRetry: false,
    });
  });
});
