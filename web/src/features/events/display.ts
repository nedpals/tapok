import {
  classifyEventTiming,
  classifyPricing,
  eventActionPolicy,
  eventId,
  type EventTiming,
  type OpenAjangEvent
} from '@openajang/core';
import { toICalendar } from '@openajang/core/adapters';
import type { ResolvedEventPayload } from '@shared/contracts';
import { parseEventProvenanceExtension } from './provenanceExtension';
import { deriveTrustLabel, getHost, getOrigin } from './sourceUpdates';
import type {
  DateRangeDisplay,
  EventBucket,
  EventDisplayModel,
  FeedProvenance,
  IcsExportResult,
  LocationDisplay,
  PhysicalLocationDisplay,
  SavedEventRecord,
  VirtualLocationDisplay
} from '@/features/reader/types';

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const OFFSET_RE = /(Z|([+-])(\d{2}):(\d{2}))$/i;

const regionNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function formatCountryName(code?: string): string | null {
  if (!code) return null;
  if (!regionNames) return code;
  try {
    return regionNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/**
 * Splits multi-line plain-text fields on blank lines (\n\n) without parsing
 * HTML or Markdown.
 */
export function splitPlainTextParagraphs(text?: string): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function parseDateOnlyParts(value: string): { year: number; month: number; day: number } | null {
  const match = DATE_ONLY_RE.exec(value);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3])
  };
}

function formatMonthShort(monthIndex1Based: number): string {
  const date = new Date(Date.UTC(2026, monthIndex1Based - 1, 15));
  return new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
    .format(date)
    .toUpperCase();
}

function formatDateOnlyLabel(value: string): string {
  const parts = parseDateOnlyParts(value);
  if (!parts) return value;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date);
}

function formatDateOnlyWeekday(value: string): string | null {
  const parts = parseDateOnlyParts(value);
  if (!parts) return null;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(date);
}

function getOffsetMinutesFromStamp(stamp: string): number | null {
  const match = OFFSET_RE.exec(stamp);
  if (!match) return null;
  if (match[1].toUpperCase() === 'Z') return 0;
  const sign = match[2] === '-' ? -1 : 1;
  const hours = Number(match[3]);
  const minutes = Number(match[4]);
  return sign * (hours * 60 + minutes);
}

function getZoneOffsetMinutes(date: Date, timeZone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(date);
    const map: Record<string, number> = {};
    for (const part of parts) {
      if (part.type !== 'literal') map[part.type] = Number(part.value);
    }
    const asUtc = Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      map.hour,
      map.minute,
      map.second
    );
    return Math.round((asUtc - date.getTime()) / 60000);
  } catch {
    return null;
  }
}

function formatOffsetLabel(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hh}:${mm}`;
}

function formatTimedParts(date: Date, timeZone?: string, fixedOffsetMinutes?: number | null): {
  dateLabel: string;
  timeLabel: string;
  month: string;
  day: string;
  weekday: string;
  zoneLabel: string;
} {
  if (timeZone) {
    try {
      const dateLabel = new Intl.DateTimeFormat('en-US', {
        timeZone,
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      }).format(date);
      const timeLabel = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour: 'numeric',
        minute: '2-digit'
      }).format(date);
      const month = new Intl.DateTimeFormat('en-US', {
        timeZone,
        month: 'short'
      })
        .format(date)
        .toUpperCase();
      const day = new Intl.DateTimeFormat('en-US', {
        timeZone,
        day: 'numeric'
      }).format(date);
      const weekday = new Intl.DateTimeFormat('en-US', {
        timeZone,
        weekday: 'short'
      }).format(date);
      return { dateLabel, timeLabel, month, day, weekday, zoneLabel: timeZone };
    } catch {
      // Fall through to fixed offset formatting.
    }
  }

  const offset = fixedOffsetMinutes ?? 0;
  const shifted = new Date(date.getTime() + offset * 60000);
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(shifted);
  const timeLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit'
  }).format(shifted);
  const month = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short'
  })
    .format(shifted)
    .toUpperCase();
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    day: 'numeric'
  }).format(shifted);
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short'
  }).format(shifted);
  return { dateLabel, timeLabel, month, day, weekday, zoneLabel: formatOffsetLabel(offset) };
}

/**
 * Formats an event's start/end dates conservatively.
 * - Date-only events never invent 00:00 or clock times.
 * - Offset vs IANA time_zone mismatches preserve the encoded instant and attach a note.
 */
export function formatDateRange(event: OpenAjangEvent): DateRangeDisplay {
  const muted = event.status === 'postponed' || event.status === 'cancelled';

  if (DATE_ONLY_RE.test(event.starts_at)) {
    const startParts = parseDateOnlyParts(event.starts_at)!;
    const startLabel = formatDateOnlyLabel(event.starts_at);
    const hasEnd = typeof event.ends_at === 'string' && DATE_ONLY_RE.test(event.ends_at);
    const primary =
      hasEnd && event.ends_at !== event.starts_at
        ? `${startLabel} to ${formatDateOnlyLabel(event.ends_at!)}`
        : startLabel;

    return {
      primary: event.status === 'postponed' ? `Was planned for ${primary}` : primary,
      secondary: 'Exact hours are not published. Check the event page for times.',
      isDateOnly: true,
      timezoneMismatchNote: null,
      dateStub: {
        month: formatMonthShort(startParts.month),
        day: String(startParts.day),
        weekday: formatDateOnlyWeekday(event.starts_at),
        muted
      }
    };
  }

  const startDate = new Date(event.starts_at);
  if (Number.isNaN(startDate.getTime())) {
    return {
      primary: event.starts_at,
      secondary: null,
      isDateOnly: false,
      timezoneMismatchNote: null,
      dateStub: {
        month: 'DATE',
        day: '?',
        weekday: null,
        muted: true
      }
    };
  }

  const encodedOffset = getOffsetMinutesFromStamp(event.starts_at);
  let timezoneMismatchNote: string | null = null;
  if (event.time_zone && encodedOffset !== null) {
    const zoneOffset = getZoneOffsetMinutes(startDate, event.time_zone);
    if (zoneOffset !== null && zoneOffset !== encodedOffset) {
      timezoneMismatchNote = `Published time zone (${event.time_zone}) and offset (${formatOffsetLabel(encodedOffset)}) disagree. Displayed using the exact encoded instant.`;
    }
  }

  const startFmt = formatTimedParts(startDate, event.time_zone, encodedOffset);
  let primary = `${startFmt.dateLabel}, ${startFmt.timeLabel}`;
  if (event.ends_at && !DATE_ONLY_RE.test(event.ends_at)) {
    const endDate = new Date(event.ends_at);
    if (!Number.isNaN(endDate.getTime())) {
      const endOffset = getOffsetMinutesFromStamp(event.ends_at);
      const endFmt = formatTimedParts(endDate, event.time_zone, endOffset);
      if (endFmt.dateLabel === startFmt.dateLabel) {
        primary = `${startFmt.dateLabel}, ${startFmt.timeLabel} to ${endFmt.timeLabel}`;
      } else {
        primary = `${startFmt.dateLabel}, ${startFmt.timeLabel} to ${endFmt.dateLabel}, ${endFmt.timeLabel}`;
      }
    }
  }

  if (event.status === 'postponed') {
    primary = `Was planned for ${primary}`;
  }

  return {
    primary: `${primary} (${startFmt.zoneLabel})`,
    secondary: !event.ends_at ? 'End time not published.' : null,
    isDateOnly: false,
    timezoneMismatchNote,
    dateStub: {
      month: startFmt.month,
      day: startFmt.day,
      weekday: startFmt.weekday,
      muted
    }
  };
}

/**
 * Formats a compact start-time lead for day-grouped lists (e.g. "6:00 PM").
 * Never repeats the date and never invents 00:00 for date-only or missing starts.
 */
export function formatCompactTimeLead(event: OpenAjangEvent): string {
  if (!event.starts_at || DATE_ONLY_RE.test(event.starts_at)) {
    return 'Time TBA';
  }

  const startDate = new Date(event.starts_at);
  if (Number.isNaN(startDate.getTime())) {
    return 'Time TBA';
  }

  if (event.time_zone) {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: event.time_zone,
        hour: 'numeric',
        minute: '2-digit'
      }).format(startDate);
    } catch {
      // Fall through to encoded offset formatting.
    }
  }

  const offset = getOffsetMinutesFromStamp(event.starts_at) ?? 0;
  const shifted = new Date(startDate.getTime() + offset * 60000);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit'
  }).format(shifted);
}

function getCalendarYear(
  date: Date,
  timeZone?: string,
  fixedOffsetMinutes?: number | null
): number | null {
  if (Number.isNaN(date.getTime())) return null;
  if (timeZone) {
    try {
      const year = Number(
        new Intl.DateTimeFormat('en-US', {
          timeZone,
          year: 'numeric'
        }).format(date)
      );
      if (Number.isFinite(year)) return year;
    } catch {
      // Fall through to fixed offset or local calendar year.
    }
  }
  if (fixedOffsetMinutes !== null && fixedOffsetMinutes !== undefined) {
    const shifted = new Date(date.getTime() + fixedOffsetMinutes * 60000);
    return shifted.getUTCFullYear();
  }
  return date.getFullYear();
}

function formatCompactMonthDay(value: string): string {
  const parts = parseDateOnlyParts(value);
  if (!parts) return value;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  }).format(date);
}

/**
 * Formats a compact date and start-time lead for floating cards.
 * Same-year events omit the year (e.g. "Thu, Mar 18 · 6:00 PM" or
 * "Jun 12 to 13 · Time TBA"). Cross-year events include the year
 * (e.g. "Sep 7, 2024 · 6:00 PM" or "Jun 12 to 13, 2024 · Time TBA").
 */
export function formatCompactDateTimeLead(
  event: OpenAjangEvent,
  now: Date | number = Date.now()
): string {
  if (!event.starts_at) {
    return 'Time TBA';
  }

  const nowDate = now instanceof Date ? now : new Date(now);

  if (DATE_ONLY_RE.test(event.starts_at)) {
    const startParts = parseDateOnlyParts(event.starts_at)!;
    const startLabel = formatCompactMonthDay(event.starts_at);
    const nowYear = getCalendarYear(nowDate, event.time_zone, null);
    const showYear = nowYear !== null && startParts.year !== nowYear;

    if (
      typeof event.ends_at === 'string' &&
      DATE_ONLY_RE.test(event.ends_at) &&
      event.ends_at !== event.starts_at
    ) {
      const endParts = parseDateOnlyParts(event.ends_at)!;
      if (startParts.year !== endParts.year) {
        return `${startLabel}, ${startParts.year} to ${formatCompactMonthDay(event.ends_at)}, ${endParts.year} · Time TBA`;
      }
      const yearSuffix = showYear ? `, ${startParts.year}` : '';
      if (startParts.month === endParts.month) {
        return `${startLabel} to ${endParts.day}${yearSuffix} · Time TBA`;
      }
      return `${startLabel} to ${formatCompactMonthDay(event.ends_at)}${yearSuffix} · Time TBA`;
    }
    return showYear
      ? `${startLabel}, ${startParts.year} · Time TBA`
      : `${startLabel} · Time TBA`;
  }

  const startDate = new Date(event.starts_at);
  if (Number.isNaN(startDate.getTime())) {
    return 'Time TBA';
  }

  const encodedOffset = getOffsetMinutesFromStamp(event.starts_at);
  const eventYear = getCalendarYear(startDate, event.time_zone, encodedOffset);
  const nowYear = getCalendarYear(nowDate, event.time_zone, encodedOffset);
  const showYear =
    eventYear !== null && nowYear !== null && eventYear !== nowYear;

  const dateFormatOptions: Intl.DateTimeFormatOptions = showYear
    ? { month: 'short', day: 'numeric', year: 'numeric' }
    : { weekday: 'short', month: 'short', day: 'numeric' };

  if (event.time_zone) {
    try {
      const dateLabel = new Intl.DateTimeFormat('en-US', {
        timeZone: event.time_zone,
        ...dateFormatOptions
      }).format(startDate);
      const timeLabel = new Intl.DateTimeFormat('en-US', {
        timeZone: event.time_zone,
        hour: 'numeric',
        minute: '2-digit'
      }).format(startDate);
      return `${dateLabel} · ${timeLabel}`;
    } catch {
      // Fall through to encoded offset formatting.
    }
  }

  const offset = encodedOffset ?? 0;
  const shifted = new Date(startDate.getTime() + offset * 60000);
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    ...dateFormatOptions
  }).format(shifted);
  const timeLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit'
  }).format(shifted);
  return `${dateLabel} · ${timeLabel}`;
}

/**
 * Normalizes a source host for attendee-facing display by trimming whitespace,
 * lowercasing, and stripping a leading "www.".
 */
export function formatDisplayDomain(host: string): string {
  return host.trim().toLowerCase().replace(/^www\./, '');
}

/**
 * Formats an event ticket price conservatively.
 * Zero amounts ("0", "0.00") display as "Free" per the OpenAjang consumer guide.
 */
export function formatTicketPrice(
  price: { amount: string; currency: string } | undefined
): string {
  if (!price) return 'Price not published';
  if (/^0(\.0+)?$/.test(price.amount.trim())) return 'Free';
  return `${price.amount} ${price.currency}`;
}

/**
 * Formats an event's start/end instant in the viewer's local time zone when it
 * differs from the event's declared IANA time_zone.
 * Returns null for date-only events, invalid timestamps, missing time_zone, or
 * matching zones.
 */
export function formatViewerLocalTime(
  event: OpenAjangEvent,
  viewerTimeZone?: string
): { formatted: string; timeZone: string } | null {
  if (DATE_ONLY_RE.test(event.starts_at) || !event.time_zone) return null;

  const startDate = new Date(event.starts_at);
  if (Number.isNaN(startDate.getTime())) return null;

  let viewerZone = viewerTimeZone;
  if (!viewerZone) {
    try {
      viewerZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return null;
    }
  }

  if (!viewerZone || viewerZone.toLowerCase() === event.time_zone.toLowerCase()) {
    return null;
  }

  try {
    const startFmt = new Intl.DateTimeFormat('en-US', {
      timeZone: viewerZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    }).format(startDate);

    let formatted = startFmt;

    if (event.ends_at && !DATE_ONLY_RE.test(event.ends_at)) {
      const endDate = new Date(event.ends_at);
      if (!Number.isNaN(endDate.getTime())) {
        const startDay = new Intl.DateTimeFormat('en-US', {
          timeZone: viewerZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(startDate);
        const endDay = new Intl.DateTimeFormat('en-US', {
          timeZone: viewerZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(endDate);

        if (startDay === endDay) {
          const endTime = new Intl.DateTimeFormat('en-US', {
            timeZone: viewerZone,
            hour: 'numeric',
            minute: '2-digit'
          }).format(endDate);
          formatted = `${startFmt} to ${endTime}`;
        } else {
          const endFmt = new Intl.DateTimeFormat('en-US', {
            timeZone: viewerZone,
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
          }).format(endDate);
          formatted = `${startFmt} to ${endFmt}`;
        }
      }
    }

    return { formatted, timeZone: viewerZone };
  } catch {
    return null;
  }
}

/**
 * Safely formats an ISO instant (such as registration opens_at/closes_at or
 * ticket sales_start/sales_end) into a compact date/time label.
 * Returns null if missing or invalid.
 */
export function formatInstantLabel(
  iso: string | undefined,
  timeZone?: string
): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  if (timeZone) {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone,
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      }).format(date);
    } catch {
      // Fall through to encoded offset formatting.
    }
  }

  const offset = getOffsetMinutesFromStamp(iso) ?? 0;
  const shifted = new Date(date.getTime() + offset * 60000);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(shifted);
}

type PhysicalLocation = NonNullable<OpenAjangEvent['location']['physical']>;

/**
 * Builds an OpenStreetMap directions/lookup URL for a physical venue.
 * Returns null for missing or to_be_announced venues and when neither valid
 * coordinates nor address/venue text are present.
 */
export function buildDirectionsUrl(
  physical: PhysicalLocation | null | undefined
): string | null {
  if (!physical || physical.status === 'to_be_announced') return null;

  const coords = physical.coordinates;
  if (
    coords &&
    typeof coords.latitude === 'number' &&
    typeof coords.longitude === 'number' &&
    Number.isFinite(coords.latitude) &&
    Number.isFinite(coords.longitude) &&
    coords.latitude >= -90 &&
    coords.latitude <= 90 &&
    coords.longitude >= -180 &&
    coords.longitude <= 180
  ) {
    const lat = encodeURIComponent(String(coords.latitude));
    const lon = encodeURIComponent(String(coords.longitude));
    return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
  }

  const parts = [
    physical.name,
    physical.address?.street,
    physical.address?.locality,
    physical.address?.region,
    physical.address?.postal_code,
    physical.address?.country
  ]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter((part) => part.length > 0);

  if (parts.length === 0) return null;

  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(parts.join(', '))}`;
}

function buildPhysicalDisplay(event: OpenAjangEvent): PhysicalLocationDisplay | null {
  const p = event.location.physical;
  if (!p) return null;

  const tentative = p.status === 'tentative';
  const toBeAnnounced = p.status === 'to_be_announced';

  const localityParts = [
    p.address?.locality,
    p.address?.region,
    formatCountryName(p.address?.country)
  ].filter((part): part is string => Boolean(part && part.trim()));

  let headline: string;
  if (toBeAnnounced) {
    headline =
      localityParts.length > 0
        ? `Venue to be announced, ${localityParts.join(', ')}`
        : 'Venue to be announced';
  } else if (p.name) {
    headline = tentative ? `${p.name} (tentative)` : p.name;
  } else if (localityParts.length > 0) {
    headline = localityParts.join(', ');
  } else {
    headline = 'Venue details not published';
  }

  const addressLines: string[] = [];
  if (p.address?.street) addressLines.push(p.address.street);
  if (p.address?.postal_code && localityParts.length > 0) {
    addressLines.push(`${localityParts.join(', ')} ${p.address.postal_code}`);
  } else if (!toBeAnnounced && localityParts.length > 0) {
    addressLines.push(localityParts.join(', '));
  }

  return {
    headline,
    addressLines,
    instructions: splitPlainTextParagraphs(p.instructions),
    tentative,
    toBeAnnounced
  };
}

function buildVirtualDisplay(event: OpenAjangEvent): VirtualLocationDisplay | null {
  const v = event.location.virtual;
  if (!v) return null;

  const tentative = v.status === 'tentative';
  const toBeAnnounced = v.status === 'to_be_announced';

  let headline: string;
  if (toBeAnnounced) {
    headline = v.platform
      ? `Online details to be announced (${v.platform})`
      : 'Online details to be announced';
  } else if (v.platform) {
    headline = tentative ? `${v.platform} (tentative)` : v.platform;
  } else {
    headline = tentative ? 'Online (tentative)' : 'Online';
  }

  return {
    headline,
    platform: v.platform ?? null,
    url: v.url ?? null,
    linkLabel: 'Online access details',
    instructions: splitPlainTextParagraphs(v.instructions),
    tentative,
    toBeAnnounced
  };
}

/**
 * Formats physical, virtual, and hybrid locations conservatively without
 * injecting placeholder venue names.
 */
export function formatLocation(event: OpenAjangEvent): LocationDisplay {
  const physical = buildPhysicalDisplay(event);
  const virtual = buildVirtualDisplay(event);

  let summary: string;
  if (physical && virtual) {
    summary = `${physical.headline} · ${virtual.headline}`;
  } else if (physical) {
    summary = physical.headline;
  } else if (virtual) {
    summary = virtual.headline;
  } else {
    summary = 'Location not published';
  }

  return {
    mode: event.location.type,
    summary,
    physical,
    virtual
  };
}

export function classifyBucket(record: SavedEventRecord, timing: EventTiming): EventBucket {
  const status = record.event.status;
  if (status === 'cancelled' || status === 'completed' || timing === 'ended') {
    return 'past_cancelled';
  }
  if (status === 'postponed') {
    return 'postponed';
  }
  if (timing === 'ongoing' || timing === 'started') {
    return 'ongoing';
  }
  return 'upcoming';
}

function slugifyFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'event'}.ics`;
}

/**
 * Safely calls @openajang/core/adapters toICalendar. Returns null when the
 * event cannot be converted faithfully (e.g. date-only, postponed, no end).
 */
export function buildIcsExport(event: OpenAjangEvent): IcsExportResult | null {
  try {
    const converted = toICalendar(event);
    if (!converted.result) return null;
    return {
      ics: converted.result,
      filename: slugifyFilename(event.title)
    };
  } catch {
    return null;
  }
}

function getCalendarDayUtcMs(
  date: Date,
  timeZone?: string,
  fixedOffsetMinutes?: number | null
): number {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(date);
      const map: Record<string, number> = {};
      for (const part of parts) {
        if (part.type !== 'literal') map[part.type] = Number(part.value);
      }
      if (Number.isFinite(map.year) && Number.isFinite(map.month) && Number.isFinite(map.day)) {
        return Date.UTC(map.year, map.month - 1, map.day);
      }
    } catch {
      // Fall through to fixed offset or local calendar date.
    }
  }

  if (fixedOffsetMinutes !== null && fixedOffsetMinutes !== undefined) {
    const shifted = new Date(date.getTime() + fixedOffsetMinutes * 60000);
    return Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  }

  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Computes a short, calm countdown label for upcoming and ongoing events.
 * Uses whole calendar days in the event's time zone (or encoded offset / local)
 * and never invents clock times or returns negative numbers.
 */
export function formatCountdownLabel(
  event: OpenAjangEvent,
  timing: EventTiming,
  now: Date | number = Date.now()
): string | null {
  if (
    event.status === 'cancelled' ||
    event.status === 'postponed' ||
    event.status === 'completed'
  ) {
    return null;
  }

  if (timing === 'ongoing') {
    return 'Happening now';
  }

  if (timing === 'ended' || timing === 'started' || timing === 'unknown') {
    return null;
  }

  const nowDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(nowDate.getTime())) return null;

  let startDayMs: number;
  let nowDayMs: number;

  const dateOnly = parseDateOnlyParts(event.starts_at);
  if (dateOnly) {
    startDayMs = Date.UTC(dateOnly.year, dateOnly.month - 1, dateOnly.day);
    nowDayMs = getCalendarDayUtcMs(nowDate, event.time_zone, null);
  } else {
    const startDate = new Date(event.starts_at);
    if (Number.isNaN(startDate.getTime())) return null;
    const encodedOffset = getOffsetMinutesFromStamp(event.starts_at);
    startDayMs = getCalendarDayUtcMs(startDate, event.time_zone, encodedOffset);
    nowDayMs = getCalendarDayUtcMs(nowDate, event.time_zone, encodedOffset);
  }

  const diffDays = Math.round((startDayMs - nowDayMs) / 86_400_000);
  if (diffDays < 0) return null;
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays <= 13) return `In ${diffDays} days`;
  if (diffDays <= 55) {
    const weeks = Math.round(diffDays / 7);
    return `In ${weeks} weeks`;
  }
  const months = Math.max(2, Math.round(diffDays / 30));
  return `In ${months} months`;
}

export function buildEventDisplayModel(
  record: SavedEventRecord,
  now: Date | number = Date.now()
): EventDisplayModel {
  const timing = classifyEventTiming(record.event, now);
  const actionPolicy = eventActionPolicy(record.event, {
    now,
    freshness: record.refreshState.freshness
  });
  const pricing = classifyPricing(record.event);
  const bucket = classifyBucket(record, timing);
  const unreadRevisions = record.revisions.filter((revision) => !revision.acknowledged);

  return {
    record,
    timing,
    actionPolicy,
    pricing,
    bucket,
    dateDisplay: formatDateRange(record.event),
    locationDisplay: formatLocation(record.event),
    descriptionParagraphs: splitPlainTextParagraphs(record.event.description),
    statusNoteParagraphs: splitPlainTextParagraphs(record.event.status_note),
    icsExport: buildIcsExport(record.event),
    hasUnreadUpdates: unreadRevisions.length > 0 || record.conflict !== null,
    unreadRevisions,
    isStale: record.refreshState.freshness === 'stale',
    isRemoved: record.refreshState.availability === 'removed_410',
    isUnavailable: record.refreshState.availability === 'unavailable_404',
    isPostponed: record.event.status === 'postponed',
    isCancelled: record.event.status === 'cancelled',
    isRescheduled: record.event.status === 'rescheduled',
    isEnded: record.event.status === 'completed' || timing === 'ended',
    sourceHost: getHost(record.sourceBinding.documentUrl),
    disclosedProvenance: parseEventProvenanceExtension(record.event)
  };
}

/**
 * Builds an EventDisplayModel for an unsaved preview event (such as a sample,
 * community feed item, or URL lookup) so preview surfaces share the same
 * display model directly with saved records.
 */
export function buildPreviewDisplayModel(
  resolved: ResolvedEventPayload,
  now: Date | number = Date.now(),
  feedProvenance: FeedProvenance | null = null
): EventDisplayModel {
  const {
    event,
    provenance,
    sourceRelationship,
    relationshipWarnings,
    validationWarnings
  } = resolved;
  const trustLabel = deriveTrustLabel(
    provenance,
    relationshipWarnings,
    sourceRelationship
  );
  const record: SavedEventRecord = {
    id: eventId(event),
    event,
    savedAt: provenance.retrievedAt,
    sourceBinding: {
      suppliedUrl: provenance.suppliedUrl,
      documentUrl: provenance.documentUrl,
      documentOrigin: getOrigin(provenance.documentUrl),
      htmlEventUrl: provenance.viaDiscovery ? provenance.suppliedUrl : null,
      declaredEventUrl: provenance.declaredEventUrl,
      trustLabel,
      sourceRelationship:
        trustLabel === 'source_linked' ? 'source-linked' : 'unverified',
      relationshipWarnings: [...relationshipWarnings],
      redirectHistory: [...provenance.redirectHistory],
      validators: provenance.validators ? { ...provenance.validators } : {},
      verifiedAt: provenance.retrievedAt
    },
    feedProvenance: feedProvenance ?? null,
    refreshState: {
      freshness: 'fresh',
      availability: 'active',
      lastCheckedAt: provenance.retrievedAt,
      lastAttemptAt: provenance.retrievedAt,
      lastHttpStatus: 200,
      lastOutcome: 'initial',
      lastError: null,
      consecutiveFailures: 0,
      nextRetryAfter: null
    },
    validationWarnings: [...validationWarnings],
    conflict: null,
    revisions: [],
    sourceHistory: []
  };

  return buildEventDisplayModel(record, now);
}

export interface GroupedEvents {
  ongoing: EventDisplayModel[];
  upcoming: EventDisplayModel[];
  postponed: EventDisplayModel[];
  pastCancelled: EventDisplayModel[];
  updatedModels: EventDisplayModel[];
  /** Ordered IDs for keyboard navigation (matches active left-rail sections). */
  activeOrderedIds: string[];
}

function compareStartAsc(a: EventDisplayModel, b: EventDisplayModel): number {
  const aMs = Date.parse(a.record.event.starts_at);
  const bMs = Date.parse(b.record.event.starts_at);
  const aValid = Number.isFinite(aMs);
  const bValid = Number.isFinite(bMs);
  if (aValid && bValid && aMs !== bMs) return aMs - bMs;
  if (aValid !== bValid) return aValid ? -1 : 1;
  return a.record.id.localeCompare(b.record.id);
}

function compareStartDesc(a: EventDisplayModel, b: EventDisplayModel): number {
  const aMs = Date.parse(a.record.event.starts_at);
  const bMs = Date.parse(b.record.event.starts_at);
  const aValid = Number.isFinite(aMs);
  const bValid = Number.isFinite(bMs);
  if (aValid && bValid && aMs !== bMs) return bMs - aMs;
  if (aValid !== bValid) return aValid ? -1 : 1;
  return a.record.id.localeCompare(b.record.id);
}

/**
 * Single source of truth for grouping and sorting saved events across the
 * EventsHome sections.
 */
export function groupAndSortEvents(
  events: readonly SavedEventRecord[],
  now: Date | number = Date.now()
): GroupedEvents {
  const groups = {
    ongoing: [] as EventDisplayModel[],
    upcoming: [] as EventDisplayModel[],
    postponed: [] as EventDisplayModel[],
    pastCancelled: [] as EventDisplayModel[],
    updatedModels: [] as EventDisplayModel[]
  };

  for (const record of events) {
    const model = buildEventDisplayModel(record, now);
    if (model.hasUnreadUpdates) {
      groups.updatedModels.push(model);
    }
    switch (model.bucket) {
      case 'ongoing':
        groups.ongoing.push(model);
        break;
      case 'upcoming':
        groups.upcoming.push(model);
        break;
      case 'postponed':
        groups.postponed.push(model);
        break;
      case 'past_cancelled':
        groups.pastCancelled.push(model);
        break;
    }
  }

  groups.ongoing.sort(compareStartAsc);
  groups.upcoming.sort(compareStartAsc);
  groups.postponed.sort(compareStartAsc);
  groups.pastCancelled.sort(compareStartDesc);

  const activeOrderedIds = [
    ...groups.ongoing,
    ...groups.upcoming,
    ...groups.postponed
  ].map((model) => model.record.id);

  return {
    ...groups,
    activeOrderedIds
  };
}
