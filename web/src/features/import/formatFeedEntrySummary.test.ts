import { describe, expect, it } from 'vitest';
import { formatFeedEntrySummary } from './formatFeedEntrySummary';

describe('formatFeedEntrySummary', () => {
  it('returns null for null, undefined, empty, or whitespace-only input', () => {
    expect(formatFeedEntrySummary(null)).toBeNull();
    expect(formatFeedEntrySummary(undefined)).toBeNull();
    expect(formatFeedEntrySummary('')).toBeNull();
    expect(formatFeedEntrySummary('   \n\t  ')).toBeNull();
  });

  it('humanizes the live webdavao.org/events.atom COMPLETED summary cleanly', () => {
    const raw =
      'COMPLETED. When: 2024-09-07T10:00:00.000Z to 2024-09-07T13:00:00.000Z (Asia/Manila). Where: Space-Arabica Café, Davao City. PWA Pilipinas Davao’s September 2024 meetup focused on Progressive Web Apps.';

    expect(formatFeedEntrySummary(raw)).toBe(
      'Ended · Sep 7, 2024, 6:00 PM to 9:00 PM · Space-Arabica Café, Davao City. PWA Pilipinas Davao’s September 2024 meetup focused on Progressive Web Apps.',
    );
  });

  it('formats multi-day ISO ranges with both dates, including ranges that cross midnight in the target timezone', () => {
    const multiDay =
      'When: 2024-09-07T10:00:00.000Z to 2024-09-08T13:00:00.000Z (Asia/Manila). Where: Davao Convention Center.';
    expect(formatFeedEntrySummary(multiDay)).toBe(
      'Sep 7, 2024, 6:00 PM to Sep 8, 2024, 9:00 PM · Davao Convention Center.',
    );

    // Same UTC calendar day (Sep 7), but crosses midnight in Asia/Manila (11 PM -> 1 AM Sep 8).
    const crossesMidnightInZone =
      '2024-09-07T15:00:00.000Z to 2024-09-07T17:00:00.000Z (Asia/Manila)';
    expect(formatFeedEntrySummary(crossesMidnightInZone)).toBe(
      'Sep 7, 2024, 11:00 PM to Sep 8, 2024, 1:00 AM',
    );
  });

  it('formats ISO ranges and standalone timestamps without an IANA timezone using their encoded offset', () => {
    expect(
      formatFeedEntrySummary(
        '2027-05-15T18:00:00+08:00 to 2027-05-15T21:00:00+08:00',
      ),
    ).toBe('May 15, 2027, 6:00 PM to 9:00 PM');

    expect(
      formatFeedEntrySummary('Doors open at 2024-09-07T10:00:00.000Z sharp.'),
    ).toBe('Doors open at Sep 7, 2024, 10:00 AM sharp.');

    expect(
      formatFeedEntrySummary(
        'Starts 2024-09-07T10:00:00.000Z (Asia/Manila) at the main hall.',
      ),
    ).toBe('Starts Sep 7, 2024, 6:00 PM at the main hall.');
  });

  it('humanizes CANCELLED, POSTPONED, and RESCHEDULED default feed prefixes', () => {
    expect(
      formatFeedEntrySummary(
        'CANCELLED. Venue maintenance. When: 2027-04-10T01:00:00.000Z to 2027-04-10T09:00:00.000Z (Asia/Manila). Where: Matina Civic Hall, Davao City.',
      ),
    ).toBe(
      'Cancelled · Venue maintenance. Apr 10, 2027, 9:00 AM to 5:00 PM · Matina Civic Hall, Davao City.',
    );

    expect(
      formatFeedEntrySummary(
        'POSTPONED, replacement date not confirmed. Last scheduled: 2027-04-10T01:00:00.000Z (Asia/Manila). Where: Davao City.',
      ),
    ).toBe('Postponed · Last scheduled: Apr 10, 2027, 9:00 AM · Davao City.');

    expect(
      formatFeedEntrySummary(
        'POSTPONED. New date will be announced next week.',
      ),
    ).toBe('Postponed · New date will be announced next week.');

    expect(
      formatFeedEntrySummary(
        'RESCHEDULED from 2027-04-10T01:00:00.000Z. When: 2027-04-17T01:00:00.000Z to 2027-04-17T05:00:00.000Z (Asia/Manila). Where: Online.',
      ),
    ).toBe(
      'Rescheduled from Apr 10, 2027, 1:00 AM · Apr 17, 2027, 9:00 AM to 1:00 PM · Online.',
    );
  });

  it('preserves invalid ISO timestamps and unknown timezones safely without producing Invalid Date', () => {
    const invalidMonth =
      'When: 2024-13-45T99:00:00.000Z (Asia/Manila). Where: Davao City.';
    expect(formatFeedEntrySummary(invalidMonth)).toBe(invalidMonth);

    const rolloverDate = 'Starts 2024-02-30T10:00:00Z.';
    expect(formatFeedEntrySummary(rolloverDate)).toBe(rolloverDate);

    const unknownZone = '2024-09-07T10:00:00.000Z (Mars/Olympus)';
    expect(formatFeedEntrySummary(unknownZone)).toBe(
      'Sep 7, 2024, 10:00 AM (Mars/Olympus)',
    );
  });

  it('preserves already-human demo summaries untouched', () => {
    const demoSummaries = [
      'Mar 18, 2027 (6:00 PM Asia/Manila) · In person at Davao Co-working Space, Davao City · Open registration (free community and paid workshop tickets).',
      'Jun 12 to 13, 2027 (exact hours not published) · Venue to be announced, Davao City, PH · Open registration.',
      'Cancelled: was scheduled Apr 10, 2027 in Davao City. Venue maintenance; registration links are no longer active.',
      'Jun 19, 2027 (2:00 PM Asia/Manila) · In person at Kapehan sa Barrio, Davao City · Drop in, free admission.',
    ];

    for (const demo of demoSummaries) {
      expect(formatFeedEntrySummary(demo)).toBe(demo);
    }
  });
});
