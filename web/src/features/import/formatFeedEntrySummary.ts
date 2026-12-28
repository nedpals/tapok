interface ParsedIsoDateTime {
  date: Date;
  offsetMinutes: number;
}

interface FormattedDateParts {
  dateLabel: string;
  timeLabel: string;
  usedTimeZone: boolean;
}

const ISO_DATETIME_EXACT_RE =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:([Zz])|([+-])(\d{2}):(\d{2}))$/;

const ISO_DATETIME_SOURCE =
  '\\d{4}-\\d{2}-\\d{2}[Tt]\\d{2}:\\d{2}(?::\\d{2}(?:\\.\\d{1,9})?)?(?:[Zz]|[+-]\\d{2}:\\d{2})';

const IANA_TZ_PAREN_SOURCE =
  '(\\s*\\(([A-Za-z_]+(?:\\/[A-Za-z0-9_+-]+)+|UTC|GMT)\\))?';

const STRUCTURED_WHEN_RANGE_RE = new RegExp(
  `\\b(When|Last scheduled):\\s+(${ISO_DATETIME_SOURCE})\\s+to\\s+(${ISO_DATETIME_SOURCE})${IANA_TZ_PAREN_SOURCE}(\\.\\s+Where:\\s+)?`,
  'g',
);

const STRUCTURED_WHEN_SINGLE_RE = new RegExp(
  `\\b(When|Last scheduled):\\s+(${ISO_DATETIME_SOURCE})${IANA_TZ_PAREN_SOURCE}(\\.\\s+Where:\\s+)?`,
  'g',
);

const GENERAL_RANGE_RE = new RegExp(
  `(?<![A-Za-z0-9_/-])(${ISO_DATETIME_SOURCE})\\s+to\\s+(${ISO_DATETIME_SOURCE})${IANA_TZ_PAREN_SOURCE}`,
  'g',
);

const GENERAL_SINGLE_RE = new RegExp(
  `(?<![A-Za-z0-9_/-])(${ISO_DATETIME_SOURCE})${IANA_TZ_PAREN_SOURCE}`,
  'g',
);

function normalizeSpaces(value: string): string {
  return value.replace(/[\u00a0\u202f]/g, ' ');
}

function parseIsoDateTime(raw: string): ParsedIsoDateTime | null {
  const match = ISO_DATETIME_EXACT_RE.exec(raw);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  // Reject calendar rollovers such as 2024-02-30.
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  let offsetMinutes = 0;
  if (!match[8]) {
    const sign = match[9] === '-' ? -1 : 1;
    const offsetHours = Number(match[10]);
    const offsetMins = Number(match[11]);
    if (offsetHours > 23 || offsetMins > 59) return null;
    offsetMinutes = sign * (offsetHours * 60 + offsetMins);
  }

  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;

  return { date, offsetMinutes };
}

function formatDateParts(
  parsed: ParsedIsoDateTime,
  timeZone?: string,
): FormattedDateParts {
  if (timeZone) {
    try {
      const dateLabel = normalizeSpaces(
        new Intl.DateTimeFormat('en-US', {
          timeZone,
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }).format(parsed.date),
      );
      const timeLabel = normalizeSpaces(
        new Intl.DateTimeFormat('en-US', {
          timeZone,
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        }).format(parsed.date),
      );
      return { dateLabel, timeLabel, usedTimeZone: true };
    } catch {
      // Fall through to timestamp offset formatting.
    }
  }

  const shifted = new Date(
    parsed.date.getTime() + parsed.offsetMinutes * 60_000,
  );
  const dateLabel = normalizeSpaces(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(shifted),
  );
  const timeLabel = normalizeSpaces(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(shifted),
  );
  return { dateLabel, timeLabel, usedTimeZone: false };
}

function formatIsoRange(
  startIso: string,
  endIso: string,
  rawTzParen?: string,
  timeZone?: string,
): string | null {
  const start = parseIsoDateTime(startIso);
  const end = parseIsoDateTime(endIso);
  if (!start || !end) return null;

  const startParts = formatDateParts(start, timeZone);
  const endParts = formatDateParts(end, timeZone);
  const unconsumedTz =
    rawTzParen && !startParts.usedTimeZone ? rawTzParen : '';

  if (
    start.date.getTime() === end.date.getTime() &&
    startParts.dateLabel === endParts.dateLabel &&
    startParts.timeLabel === endParts.timeLabel
  ) {
    return `${startParts.dateLabel}, ${startParts.timeLabel}${unconsumedTz}`;
  }

  if (startParts.dateLabel === endParts.dateLabel) {
    return `${startParts.dateLabel}, ${startParts.timeLabel} to ${endParts.timeLabel}${unconsumedTz}`;
  }

  return `${startParts.dateLabel}, ${startParts.timeLabel} to ${endParts.dateLabel}, ${endParts.timeLabel}${unconsumedTz}`;
}

function formatIsoSingle(
  iso: string,
  rawTzParen?: string,
  timeZone?: string,
): string | null {
  const parsed = parseIsoDateTime(iso);
  if (!parsed) return null;

  const parts = formatDateParts(parsed, timeZone);
  const unconsumedTz = rawTzParen && !parts.usedTimeZone ? rawTzParen : '';
  return `${parts.dateLabel}, ${parts.timeLabel}${unconsumedTz}`;
}

function humanizeStatusPrefix(text: string): string {
  const patterns: Array<{
    re: RegExp;
    format: (match: RegExpExecArray) => string;
  }> = [
    {
      re: /^COMPLETED\.(?:\s+([\s\S]+))?$/,
      format: (m) => (m[1] ? `Ended · ${m[1]}` : 'Ended'),
    },
    {
      re: /^CANCELLED\.(?:\s+([\s\S]+))?$/,
      format: (m) => (m[1] ? `Cancelled · ${m[1]}` : 'Cancelled'),
    },
    {
      re: /^POSTPONED,\s*replacement date not confirmed\.(?:\s+([\s\S]+))?$/,
      format: (m) => (m[1] ? `Postponed · ${m[1]}` : 'Postponed'),
    },
    {
      re: /^POSTPONED\.(?:\s+([\s\S]+))?$/,
      format: (m) => (m[1] ? `Postponed · ${m[1]}` : 'Postponed'),
    },
    {
      re: /^RESCHEDULED from ([^.]+)\.(?:\s+([\s\S]+))?$/,
      format: (m) =>
        m[2]
          ? `Rescheduled from ${m[1]} · ${m[2]}`
          : `Rescheduled from ${m[1]}`,
    },
    {
      re: /^RESCHEDULED\.(?:\s+([\s\S]+))?$/,
      format: (m) => (m[1] ? `Rescheduled · ${m[1]}` : 'Rescheduled'),
    },
  ];

  for (const { re, format } of patterns) {
    const match = re.exec(text);
    if (match) return format(match);
  }

  return text;
}

/**
 * Formats an Atom feed entry summary as clean plain text:
 * - Returns `null` for empty/blank input.
 * - Converts raw ISO-8601 date-time ranges and standalone timestamps into
 *   concise 12-hour human dates in the declared IANA timezone (or timestamp offset).
 * - Gently humanizes `@openajang/feeds` ALL-CAPS status prefixes and
 *   `When: ... Where: ...` labels while leaving human-written summaries intact.
 */
export function formatFeedEntrySummary(
  summary: string | null | undefined,
): string | null {
  if (typeof summary !== 'string') return null;
  const trimmed = summary.trim();
  if (trimmed.length === 0) return null;

  let result = trimmed.replace(
    STRUCTURED_WHEN_RANGE_RE,
    (
      match,
      label: string,
      startIso: string,
      endIso: string,
      rawTzParen: string | undefined,
      tz: string | undefined,
      whereConnector: string | undefined,
    ) => {
      const formatted = formatIsoRange(startIso, endIso, rawTzParen, tz);
      if (!formatted) return match;
      const prefix = label === 'When' ? '' : `${label}: `;
      const suffix = whereConnector ? ' · ' : '';
      return `${prefix}${formatted}${suffix}`;
    },
  );

  result = result.replace(
    STRUCTURED_WHEN_SINGLE_RE,
    (
      match,
      label: string,
      iso: string,
      rawTzParen: string | undefined,
      tz: string | undefined,
      whereConnector: string | undefined,
    ) => {
      const formatted = formatIsoSingle(iso, rawTzParen, tz);
      if (!formatted) return match;
      const prefix = label === 'When' ? '' : `${label}: `;
      const suffix = whereConnector ? ' · ' : '';
      return `${prefix}${formatted}${suffix}`;
    },
  );

  result = result.replace(
    GENERAL_RANGE_RE,
    (
      match,
      startIso: string,
      endIso: string,
      rawTzParen: string | undefined,
      tz: string | undefined,
    ) => formatIsoRange(startIso, endIso, rawTzParen, tz) ?? match,
  );

  result = result.replace(
    GENERAL_SINGLE_RE,
    (
      match,
      iso: string,
      rawTzParen: string | undefined,
      tz: string | undefined,
    ) => formatIsoSingle(iso, rawTzParen, tz) ?? match,
  );

  result = humanizeStatusPrefix(result);

  return result;
}
