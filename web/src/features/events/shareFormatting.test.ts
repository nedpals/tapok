import { describe, expect, it } from 'vitest';
import type { OpenAjangEvent } from '@openajang/core';
import type { SavedEventRecord } from '@/features/reader/types';
import { buildEventDisplayModel, formatDateRange } from './display';
import {
  buildChatInviteText,
  buildExternalShareIntents,
  buildTapokShareUrl,
  formatShareUrlPreview,
} from './shareFormatting';

function makeModel(overrides?: Partial<OpenAjangEvent>) {
  const event: OpenAjangEvent = {
    openajang: '0.1',
    type: 'event',
    id: 'https://davaojs.org/events/nov',
    url: 'https://davaojs.org/events/nov',
    title: 'DavaoJS Monthly Meetup',
    status: 'scheduled',
    updated_at: '2026-11-01T08:00:00Z',
    starts_at: '2026-11-14T18:00:00+08:00',
    ends_at: '2026-11-14T20:00:00+08:00',
    time_zone: 'Asia/Manila',
    organizer: { name: 'DavaoJS' },
    location: {
      type: 'physical',
      physical: { name: 'The Annex', address: { locality: 'Davao City' } },
    },
    tickets: [
      { id: 'ga', name: 'General admission', price: { amount: '0', currency: 'PHP' } },
    ],
    ...overrides,
  };

  const record: SavedEventRecord = {
    id: event.id ?? 'https://davaojs.org/events/nov',
    event,
    savedAt: '2026-11-01T09:00:00Z',
    sourceBinding: {
      suppliedUrl: 'https://davaojs.org/events/nov',
      documentUrl: 'https://davaojs.org/events/nov.openajang.json',
      documentOrigin: 'https://davaojs.org',
      htmlEventUrl: null,
      declaredEventUrl: 'https://davaojs.org/events/nov',
      trustLabel: 'source_linked',
      relationshipWarnings: [],
      redirectHistory: [],
      validators: {},
      verifiedAt: '2026-11-01T09:00:00Z',
    },
    feedProvenance: null,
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

  return buildEventDisplayModel(record, new Date('2026-11-10T08:00:00Z'));
}

describe('shareFormatting', () => {
  it('builds direct /event?url= Tapok share URLs and trims trailing slashes', () => {
    const url = buildTapokShareUrl(
      'https://tapok.app///',
      'https://davaojs.org/events/nov.openajang.json?v=1',
    );
    expect(url).toBe(
      'https://tapok.app/event?url=https%3A%2F%2Fdavaojs.org%2Fevents%2Fnov.openajang.json%3Fv%3D1',
    );
    expect(url).not.toContain('/?add=');
  });

  it('formats compact share URL previews safely', () => {
    const longUrl = buildTapokShareUrl(
      'https://www.tapok.app',
      'https://davaojs.org/events/november-community-meetup-2026.openajang.json',
    );
    const preview = formatShareUrlPreview(longUrl);
    expect(preview.startsWith('tapok.app/event?url=')).toBe(true);
    expect(preview.endsWith('...')).toBe(true);

    expect(formatShareUrlPreview('not-a-valid-url')).toBe('not-a-valid-url');
  });

  it('builds honest plain-text chat invites for free events with URL on its own line', () => {
    const model = makeModel();
    const shareUrl = buildTapokShareUrl(
      'https://tapok.app',
      model.record.sourceBinding.documentUrl,
    );
    const text = buildChatInviteText(model, shareUrl);

    expect(text).toContain('DavaoJS Monthly Meetup');
    expect(text).toContain(model.dateDisplay.primary);
    expect(text).toContain('6:00 PM');
    expect(text).toContain('8:00 PM');
    expect(text).not.toContain('18:00');
    expect(text).not.toContain('20:00');
    expect(text).toContain('The Annex');
    expect(text).toContain('Free · Hosted by DavaoJS');
    expect(text.endsWith(`\n\n${shareUrl}`)).toBe(true);
    expect(text).not.toMatch(/[\u2013\u2014]/);
    expect(text).not.toMatch(/\*\*|__|\[[^\]]+\]\([^)]+\)/);
  });

  it('formats timed event ranges in 12-hour clock format', () => {
    const model = makeModel();
    expect(formatDateRange(model.record.event).primary).toBe(
      'Nov 14, 2026, 6:00 PM to 8:00 PM (Asia/Manila)',
    );
  });

  it('prefixes [Cancelled] and [Postponed] and never invents Free for mixed or paid events', () => {
    const shareUrl = 'https://tapok.app/event?url=https%3A%2F%2Fdavaojs.org%2F1';

    const cancelled = makeModel({
      status: 'cancelled',
      tickets: [
        { id: 'free', name: 'Student', price: { amount: '0', currency: 'PHP' } },
        { id: 'paid', name: 'Pro', price: { amount: '500', currency: 'PHP' } },
      ],
      location: {
        type: 'physical',
        physical: { status: 'to_be_announced' },
      },
    });
    const cancelledText = buildChatInviteText(cancelled, shareUrl);
    expect(cancelledText.startsWith('[Cancelled] DavaoJS Monthly Meetup')).toBe(true);
    expect(cancelledText).toContain('Venue to be announced');
    expect(cancelledText).not.toContain('Free');

    const postponed = makeModel({
      status: 'postponed',
      starts_at: '2026-12-01',
      ends_at: undefined,
      tickets: undefined,
    });
    const postponedText = buildChatInviteText(postponed, shareUrl);
    expect(postponedText.startsWith('[Postponed] DavaoJS Monthly Meetup')).toBe(true);
    expect(postponedText).not.toContain('00:00');
    expect(postponedText).not.toContain('Free');
  });

  it('builds safe external share intent URLs for Facebook, WhatsApp, and X', () => {
    const shareUrl = 'https://tapok.app/event?url=https%3A%2F%2Fdavaojs.org%2F1';
    const inviteText = `DavaoJS Meetup\n\n${shareUrl}`;
    const intents = buildExternalShareIntents({
      title: 'DavaoJS Meetup',
      inviteText,
      shareUrl,
    });

    expect(intents.facebook).toBe(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
    );
    expect(intents.whatsapp).toBe(
      `https://wa.me/?text=${encodeURIComponent(inviteText)}`,
    );
    expect(intents.x).toBe(
      `https://x.com/intent/tweet?text=${encodeURIComponent('DavaoJS Meetup')}&url=${encodeURIComponent(shareUrl)}`,
    );
  });
});
