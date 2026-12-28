import { describe, expect, it } from 'vitest';
import { classifyEventTiming, type OpenAjangEvent } from '@openajang/core';
import type { ResolvedEventPayload } from '@shared/contracts';
import {
  buildDirectionsUrl,
  buildPreviewDisplayModel,
  formatCompactDateTimeLead,
  formatCompactTimeLead,
  formatCountdownLabel,
  formatDateRange,
  formatDisplayDomain,
  formatInstantLabel,
  formatTicketPrice,
  formatViewerLocalTime,
} from './display';
import { getEventStatusBadge } from './eventStatus';

function makeEvent(overrides: Partial<OpenAjangEvent> = {}): OpenAjangEvent {
  return {
    openajang: '0.1',
    type: 'event',
    id: 'urn:uuid:22222222-2222-4222-8222-222222222222',
    url: 'https://davaojs.org/events/dec-meetup/',
    title: 'DavaoJS December Meetup',
    summary: 'Talks and lightning demos in Davao City.',
    description: 'Join us for talks and food.',
    status: 'scheduled',
    starts_at: '2026-11-14T18:00:00+08:00',
    ends_at: '2026-11-14T21:00:00+08:00',
    time_zone: 'Asia/Manila',
    updated_at: '2026-11-01T08:00:00+08:00',
    organizer: {
      name: 'DavaoJS',
      url: 'https://davaojs.org/',
    },
    location: {
      type: 'physical',
      physical: {
        status: 'confirmed',
        name: 'Coffee Spot',
        address: {
          locality: 'Davao City',
          country: 'PH',
        },
      },
    },
    ...overrides,
  };
}

function makeResolved(
  overrides: Partial<ResolvedEventPayload> = {},
): ResolvedEventPayload {
  const event = overrides.event ?? makeEvent();
  return {
    event,
    provenance: {
      suppliedUrl: 'https://davaojs.org/events/dec-meetup/',
      finalFetchedUrl: 'https://davaojs.org/events/dec-meetup/event.openajang.json',
      documentUrl: 'https://davaojs.org/events/dec-meetup/event.openajang.json',
      declaredEventUrl: 'https://davaojs.org/events/dec-meetup/',
      retrievedAt: '2026-11-01T09:00:00+08:00',
      sourceHost: 'davaojs.org',
      redirectHistory: [],
      viaDiscovery: true,
      contentType: 'application/vnd.openajang+json',
      validators: { etag: '"abc"' },
    },
    relationshipWarnings: [],
    validationWarnings: [],
    ...overrides,
  };
}

describe('formatCountdownLabel', () => {
  it('returns Happening now when timing is ongoing', () => {
    const event = makeEvent();
    const now = new Date('2026-11-14T19:00:00+08:00');
    expect(formatCountdownLabel(event, 'ongoing', now)).toBe('Happening now');
  });

  it('returns null for terminal, postponed, started, and unknown states', () => {
    const now = new Date('2026-11-10T10:00:00+08:00');
    expect(
      formatCountdownLabel(makeEvent({ status: 'cancelled' }), 'upcoming', now),
    ).toBeNull();
    expect(
      formatCountdownLabel(makeEvent({ status: 'postponed' }), 'upcoming', now),
    ).toBeNull();
    expect(
      formatCountdownLabel(makeEvent({ status: 'completed' }), 'upcoming', now),
    ).toBeNull();
    expect(formatCountdownLabel(makeEvent(), 'ended', now)).toBeNull();
    expect(formatCountdownLabel(makeEvent(), 'started', now)).toBeNull();
    expect(formatCountdownLabel(makeEvent(), 'unknown', now)).toBeNull();
  });

  it('formats Today, Tomorrow, days, weeks, and months accurately', () => {
    const event = makeEvent({
      starts_at: '2026-11-14T18:00:00+08:00',
      ends_at: '2026-11-14T21:00:00+08:00',
    });

    expect(
      formatCountdownLabel(event, 'upcoming', new Date('2026-11-14T09:00:00+08:00')),
    ).toBe('Today');
    expect(
      formatCountdownLabel(event, 'upcoming', new Date('2026-11-13T23:30:00+08:00')),
    ).toBe('Tomorrow');
    expect(
      formatCountdownLabel(event, 'upcoming', new Date('2026-11-12T10:00:00+08:00')),
    ).toBe('In 2 days');
    expect(
      formatCountdownLabel(event, 'upcoming', new Date('2026-11-01T10:00:00+08:00')),
    ).toBe('In 13 days');
    expect(
      formatCountdownLabel(event, 'upcoming', new Date('2026-10-31T10:00:00+08:00')),
    ).toBe('In 2 weeks');
    expect(
      formatCountdownLabel(event, 'upcoming', new Date('2026-09-20T10:00:00+08:00')),
    ).toBe('In 8 weeks');
    expect(
      formatCountdownLabel(event, 'upcoming', new Date('2026-09-19T10:00:00+08:00')),
    ).toBe('In 2 months');
    expect(
      formatCountdownLabel(event, 'upcoming', new Date('2026-08-14T10:00:00+08:00')),
    ).toBe('In 3 months');
  });

  it('never returns negative countdowns or invents clock times for date-only events', () => {
    const dateOnlyEvent = makeEvent({
      starts_at: '2026-11-14',
      ends_at: undefined,
      time_zone: 'Asia/Manila',
    });

    expect(
      formatCountdownLabel(
        dateOnlyEvent,
        'upcoming',
        new Date('2026-11-15T10:00:00+08:00'),
      ),
    ).toBeNull();
    expect(
      formatCountdownLabel(
        dateOnlyEvent,
        'upcoming',
        new Date('2026-11-13T10:00:00+08:00'),
      ),
    ).toBe('Tomorrow');
    expect(
      formatCountdownLabel(
        dateOnlyEvent,
        'upcoming',
        new Date('2026-11-14T08:00:00+08:00'),
      ),
    ).toBe('Today');
  });
});

describe('buildPreviewDisplayModel', () => {
  it('builds a full EventDisplayModel for unsaved resolved events', () => {
    const now = new Date('2026-11-10T10:00:00+08:00');
    const resolved = makeResolved();
    const model = buildPreviewDisplayModel(resolved, now);

    expect(model.record.id).toBe(resolved.event.id);
    expect(model.record.sourceBinding.trustLabel).toBe('source_linked');
    expect(model.record.sourceBinding.htmlEventUrl).toBe(
      'https://davaojs.org/events/dec-meetup/',
    );
    expect(model.record.refreshState.freshness).toBe('fresh');
    expect(model.record.revisions).toEqual([]);
    expect(model.record.conflict).toBeNull();
    expect(model.sourceHost).toBe('davaojs.org');
    expect(model.timing).toBe(classifyEventTiming(resolved.event, now));
    expect(model.dateDisplay.dateStub.month).toBe('NOV');
    expect(model.dateDisplay.dateStub.day).toBe('14');
    expect(model.locationDisplay.summary).toBe('Coffee Spot');
    expect(model.isEnded).toBe(false);
  });

  it('sets isEnded true when timing is ended or status is completed', () => {
    const pastModel = buildPreviewDisplayModel(
      makeResolved(),
      new Date('2026-11-15T10:00:00+08:00'),
    );
    expect(pastModel.timing).toBe('ended');
    expect(pastModel.isEnded).toBe(true);
    expect(getEventStatusBadge(pastModel)).toEqual({
      label: 'Ended',
      tone: 'neutral',
    });
    expect(getEventStatusBadge(pastModel, { includeEnded: false })).toBeNull();

    const completedModel = buildPreviewDisplayModel(
      makeResolved({
        event: makeEvent({ status: 'completed' }),
      }),
      new Date('2026-11-10T10:00:00+08:00'),
    );
    expect(completedModel.isEnded).toBe(true);
    expect(getEventStatusBadge(completedModel)).toEqual({
      label: 'Ended',
      tone: 'neutral',
    });

    const cancelledPastModel = buildPreviewDisplayModel(
      makeResolved({
        event: makeEvent({ status: 'cancelled' }),
      }),
      new Date('2026-11-15T10:00:00+08:00'),
    );
    expect(getEventStatusBadge(cancelledPastModel)).toEqual({
      label: 'Cancelled',
      tone: 'danger',
    });
  });

  it('marks preview as unverified_source when relationship warnings exist', () => {
    const resolved = makeResolved({
      relationshipWarnings: ['HTML page did not declare a matching link'],
    });
    const model = buildPreviewDisplayModel(resolved, new Date('2026-11-10T10:00:00+08:00'));
    expect(model.record.sourceBinding.trustLabel).toBe('unverified_source');
  });
});

describe('buildDirectionsUrl', () => {
  it('returns an OpenStreetMap pin URL when valid coordinates are provided', () => {
    const url = buildDirectionsUrl({
      status: 'confirmed',
      name: 'Coffee Spot',
      coordinates: {
        latitude: 7.0731,
        longitude: 125.6128,
      },
      address: {
        locality: 'Davao City',
        country: 'PH',
      },
    });

    expect(url).toBe(
      'https://www.openstreetmap.org/?mlat=7.0731&mlon=125.6128#map=16/7.0731/125.6128',
    );
  });

  it('returns an OpenStreetMap search URL when venue name and address exist without coordinates', () => {
    const url = buildDirectionsUrl({
      status: 'confirmed',
      name: 'Coffee Spot',
      address: {
        street: '123 Bonifacio St',
        locality: 'Davao City',
        region: 'Davao del Sur',
        postal_code: '8000',
        country: 'PH',
      },
    });

    expect(url).toBe(
      `https://www.openstreetmap.org/search?query=${encodeURIComponent(
        'Coffee Spot, 123 Bonifacio St, Davao City, Davao del Sur, 8000, PH',
      )}`,
    );
  });

  it('returns null when physical status is to_be_announced even if name or coordinates exist', () => {
    const url = buildDirectionsUrl({
      status: 'to_be_announced',
      name: 'Placeholder Hall',
      coordinates: {
        latitude: 7.0731,
        longitude: 125.6128,
      },
      address: {
        locality: 'Davao City',
      },
    });

    expect(url).toBeNull();
  });

  it('returns null when physical location has neither coordinates nor address text', () => {
    expect(buildDirectionsUrl({ status: 'confirmed' })).toBeNull();
    expect(
      buildDirectionsUrl({
        status: 'confirmed',
        name: '   ',
        address: {
          street: '',
          locality: '  ',
        },
      }),
    ).toBeNull();
    expect(buildDirectionsUrl(null)).toBeNull();
    expect(buildDirectionsUrl(undefined)).toBeNull();
  });
});

describe('formatTicketPrice', () => {
  it('returns Free for zero and decimal-zero prices', () => {
    expect(formatTicketPrice({ amount: '0', currency: 'PHP' })).toBe('Free');
    expect(formatTicketPrice({ amount: '0.00', currency: 'PHP' })).toBe('Free');
    expect(formatTicketPrice({ amount: '0.0', currency: 'USD' })).toBe('Free');
  });

  it('returns amount and currency for positive prices', () => {
    expect(formatTicketPrice({ amount: '350.00', currency: 'PHP' })).toBe('350.00 PHP');
  });

  it('returns Price not published when price is undefined', () => {
    expect(formatTicketPrice(undefined)).toBe('Price not published');
  });
});

describe('formatViewerLocalTime', () => {
  it('formats local time when viewer time zone differs from event time zone', () => {
    const event = makeEvent({
      starts_at: '2026-11-14T18:00:00+08:00',
      ends_at: '2026-11-14T21:00:00+08:00',
      time_zone: 'Asia/Manila',
    });

    const result = formatViewerLocalTime(event, 'UTC');
    expect(result).not.toBeNull();
    expect(result?.timeZone).toBe('UTC');
    expect(result?.formatted).toContain('10:00 AM');
    expect(result?.formatted).toContain('1:00 PM');
  });

  it('returns null when viewer time zone matches event time zone', () => {
    const event = makeEvent({
      time_zone: 'Asia/Manila',
    });

    expect(formatViewerLocalTime(event, 'Asia/Manila')).toBeNull();
    expect(formatViewerLocalTime(event, 'asia/manila')).toBeNull();
  });

  it('returns null for date-only starts_at', () => {
    const event = makeEvent({
      starts_at: '2026-11-14',
      ends_at: undefined,
      time_zone: 'Asia/Manila',
    });

    expect(formatViewerLocalTime(event, 'UTC')).toBeNull();
  });
});

describe('formatInstantLabel', () => {
  it('formats valid ISO instants in the provided time zone', () => {
    const formatted = formatInstantLabel('2027-02-15T01:00:00Z', 'Asia/Manila');
    expect(formatted).toBe('Feb 15, 2027, 9:00 AM');
  });

  it('formats valid ISO instants using the encoded offset when no time zone is given', () => {
    const formatted = formatInstantLabel('2027-02-15T09:00:00+08:00');
    expect(formatted).toBe('Feb 15, 2027, 9:00 AM');
  });

  it('returns null for invalid or undefined instants', () => {
    expect(formatInstantLabel(undefined, 'Asia/Manila')).toBeNull();
    expect(formatInstantLabel('', 'Asia/Manila')).toBeNull();
    expect(formatInstantLabel('not-a-date', 'Asia/Manila')).toBeNull();
  });
});

describe('formatCompactTimeLead', () => {
  it('returns only the start time for timed events in the event time zone', () => {
    const event = makeEvent({
      starts_at: '2027-03-18T18:00:00+08:00',
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactTimeLead(event)).toBe('6:00 PM');

    const evening = makeEvent({
      starts_at: '2027-07-03T19:30:00+08:00',
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactTimeLead(evening)).toBe('7:30 PM');
  });

  it('uses the encoded offset when no time_zone is declared', () => {
    const event = makeEvent({
      starts_at: '2027-03-18T14:15:00+08:00',
      time_zone: undefined,
    });
    expect(formatCompactTimeLead(event)).toBe('2:15 PM');
  });

  it('returns Time TBA for date-only and invalid starts without inventing 00:00', () => {
    const dateOnly = makeEvent({
      starts_at: '2027-06-12',
      ends_at: '2027-06-13',
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactTimeLead(dateOnly)).toBe('Time TBA');
    expect(formatCompactTimeLead(dateOnly)).not.toContain('00:00');
    expect(formatCompactTimeLead(dateOnly)).not.toContain('12:00');

    const invalid = makeEvent({
      starts_at: 'not-a-date',
    });
    expect(formatCompactTimeLead(invalid)).toBe('Time TBA');
  });
});

describe('formatCompactDateTimeLead', () => {
  const nowIn2026 = new Date('2026-04-15T10:00:00+08:00');
  const nowIn2027 = new Date('2027-01-15T10:00:00+08:00');

  it('formats same-year timed single-day events with weekday, month, day, and start time', () => {
    const event = makeEvent({
      starts_at: '2027-03-18T18:00:00+08:00',
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactDateTimeLead(event, nowIn2027)).toBe('Thu, Mar 18 · 6:00 PM');
  });

  it('includes the year for cross-year timed events', () => {
    const historical = makeEvent({
      starts_at: '2024-09-07T18:00:00+08:00',
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactDateTimeLead(historical, nowIn2026)).toBe('Sep 7, 2024 · 6:00 PM');

    const futureYear = makeEvent({
      starts_at: '2027-03-18T18:00:00+08:00',
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactDateTimeLead(futureYear, nowIn2026)).toBe('Mar 18, 2027 · 6:00 PM');

    const fixedOffsetPast = makeEvent({
      starts_at: '2024-09-07T18:00:00+08:00',
      time_zone: undefined,
    });
    expect(formatCompactDateTimeLead(fixedOffsetPast, nowIn2026)).toBe('Sep 7, 2024 · 6:00 PM');
  });

  it('formats date-only single-day and multi-day events honestly with Time TBA', () => {
    const singleDay = makeEvent({
      starts_at: '2027-06-12',
      ends_at: undefined,
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactDateTimeLead(singleDay, nowIn2027)).toBe('Jun 12 · Time TBA');
    expect(formatCompactDateTimeLead(singleDay, nowIn2026)).toBe('Jun 12, 2027 · Time TBA');

    const multiDaySameMonth = makeEvent({
      starts_at: '2027-06-12',
      ends_at: '2027-06-13',
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactDateTimeLead(multiDaySameMonth, nowIn2027)).toBe('Jun 12 to 13 · Time TBA');
    expect(formatCompactDateTimeLead(multiDaySameMonth, nowIn2026)).toBe('Jun 12 to 13, 2027 · Time TBA');

    const multiDayCrossMonth = makeEvent({
      starts_at: '2027-06-30',
      ends_at: '2027-07-02',
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactDateTimeLead(multiDayCrossMonth, nowIn2027)).toBe('Jun 30 to Jul 2 · Time TBA');
    expect(formatCompactDateTimeLead(multiDayCrossMonth, nowIn2026)).toBe('Jun 30 to Jul 2, 2027 · Time TBA');

    const multiDayCrossYear = makeEvent({
      starts_at: '2024-12-31',
      ends_at: '2025-01-02',
      time_zone: 'Asia/Manila',
    });
    expect(formatCompactDateTimeLead(multiDayCrossYear, nowIn2026)).toBe('Dec 31, 2024 to Jan 2, 2025 · Time TBA');

    expect(formatCompactDateTimeLead(multiDaySameMonth, nowIn2027)).not.toContain('00:00');
    expect(formatCompactDateTimeLead(multiDaySameMonth, nowIn2027)).not.toMatch(/[\u2013\u2014]/);
  });

  it('returns Time TBA for invalid starts', () => {
    expect(formatCompactDateTimeLead(makeEvent({ starts_at: 'invalid' }))).toBe('Time TBA');
  });
});

describe('formatDateRange', () => {
  it('formats timed single-day and multi-day ranges in 12-hour time', () => {
    const sameDay = makeEvent({
      starts_at: '2026-11-14T18:00:00+08:00',
      ends_at: '2026-11-14T21:00:00+08:00',
      time_zone: 'Asia/Manila',
    });
    expect(formatDateRange(sameDay).primary).toBe(
      'Nov 14, 2026, 6:00 PM to 9:00 PM (Asia/Manila)',
    );

    const fixedOffset = makeEvent({
      starts_at: '2026-11-14T18:00:00+08:00',
      ends_at: '2026-11-14T21:00:00+08:00',
      time_zone: undefined,
    });
    expect(formatDateRange(fixedOffset).primary).toBe(
      'Nov 14, 2026, 6:00 PM to 9:00 PM (UTC+08:00)',
    );
  });
});

describe('formatDisplayDomain', () => {
  it('trims whitespace, lowercases, and strips a leading www.', () => {
    expect(formatDisplayDomain('  WWW.DavaoOpenWeb.ORG  ')).toBe('davaoopenweb.org');
    expect(formatDisplayDomain('www.davaojs.org')).toBe('davaojs.org');
    expect(formatDisplayDomain('events.example.org')).toBe('events.example.org');
    expect(formatDisplayDomain('   ')).toBe('');
  });
});
