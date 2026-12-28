import { isValidUrl, type OpenAjangEvent } from '@openajang/core';

export const PROVENANCE_EXTENSION_KEY = 'openajang:provenance-unstable' as const;

export type ProvenanceMethod = 'converted' | 'editorial' | 'merged';
export type ProvenanceSourceRole = 'primary' | 'supplemental' | 'conflicting';

export interface ParsedProvenanceSource {
  url: string;
  role?: ProvenanceSourceRole;
  format?: string;
  upstreamModifiedAt?: string;
}

export interface ParsedProvenanceExtension {
  method: ProvenanceMethod;
  sources: ParsedProvenanceSource[];
  conflictedFields: string[];
  convertedBy?: string;
  note?: string;
}

const VALID_METHODS = new Set<string>(['converted', 'editorial', 'merged']);
const VALID_ROLES = new Set<string>(['primary', 'supplemental', 'conflicting']);
const BLANK_TEXT_RE = /^[\p{White_Space}\uFEFF\u001C-\u001F]*$/u;
const STAMP_RE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasNonBlankText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !BLANK_TEXT_RE.test(value);
}

function isFullDate(value: string): boolean {
  const parts = value.split('-').map(Number);
  if (parts.length !== 3) return false;
  const [y, m, d] = parts;
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (y === 0 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(0);
  dt.setUTCFullYear(y, m - 1, d);
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Validates core RFC 3339 known-offset timestamps per SPEC.md §4.1:
 * uppercase T/Z, up to 6 fractional digits, valid calendar date/time,
 * rejects unknown -00:00 offset and leap second :60.
 */
function isValidKnownOffsetStamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = STAMP_RE.exec(value);
  if (!match) return false;
  const base = match[1];
  const offset = match[3];
  if (offset === '-00:00') return false;
  if (offset !== 'Z') {
    const offH = Number(offset.slice(1, 3));
    const offM = Number(offset.slice(4, 6));
    if (offH > 23 || offM > 59) return false;
  }
  const [datePart, timePart] = base.split('T');
  if (!isFullDate(datePart)) return false;
  const [hh, mm, ss] = timePart.split(':').map(Number);
  if (hh > 23 || mm > 59 || ss > 59) return false;
  const isoStr = base + (offset === 'Z' ? '+00:00' : offset);
  return !Number.isNaN(Date.parse(isoStr));
}

/**
 * Normalizes a core-valid HTTP(S) URL per SPEC.md §8.2 discovery URL rules:
 * WHATWG URL serialization strips default ports, lowercases scheme/host,
 * resolves dot segments (including percent-encoded dot segments), and drops
 * fragments while preserving query parameters.
 */
function normalizeDiscoveryUrlForComparison(rawUrl: string): string | null {
  if (!isValidUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

/**
 * Safely validates and parses `extensions["openajang:provenance-unstable"]`
 * against all schema.json and PROFILE.md procedural rules.
 *
 * - Omitted: returns `null` (never infers native authorship or verification).
 * - Malformed: ignores the ENTIRE value and returns `null` without affecting
 *   core event validity.
 * - Unknown optional properties are ignored for forward compatibility.
 */
export function parseProvenanceExtensionValue(
  rawValue: unknown,
): ParsedProvenanceExtension | null {
  if (!isRecord(rawValue)) return null;

  const { method, sources, conflicted_fields, converted_by, note } = rawValue;
  if (typeof method !== 'string' || !VALID_METHODS.has(method)) return null;

  if (converted_by !== undefined && !hasNonBlankText(converted_by)) return null;
  if (note !== undefined && !hasNonBlankText(note)) return null;

  const parsedSources: ParsedProvenanceSource[] = [];
  const seenNormalizedUrls = new Set<string>();
  let primaryCount = 0;
  let hasConflicting = false;

  if (sources !== undefined) {
    if (!Array.isArray(sources) || sources.length === 0) return null;
    for (const item of sources) {
      if (!isRecord(item)) return null;
      if (typeof item.url !== 'string' || item.url.length === 0) return null;
      const normalizedUrl = normalizeDiscoveryUrlForComparison(item.url);
      if (normalizedUrl === null || seenNormalizedUrls.has(normalizedUrl)) {
        return null;
      }
      seenNormalizedUrls.add(normalizedUrl);

      let role: ProvenanceSourceRole | undefined;
      if (item.role !== undefined) {
        if (typeof item.role !== 'string' || !VALID_ROLES.has(item.role)) {
          return null;
        }
        role = item.role as ProvenanceSourceRole;
        if (role === 'primary') primaryCount += 1;
        if (role === 'conflicting') hasConflicting = true;
      }

      if (item.format !== undefined && !hasNonBlankText(item.format)) {
        return null;
      }

      if (
        item.upstream_modified_at !== undefined &&
        !isValidKnownOffsetStamp(item.upstream_modified_at)
      ) {
        return null;
      }

      parsedSources.push({
        url: item.url,
        ...(role ? { role } : {}),
        ...(typeof item.format === 'string' ? { format: item.format } : {}),
        ...(typeof item.upstream_modified_at === 'string'
          ? { upstreamModifiedAt: item.upstream_modified_at }
          : {}),
      });
    }
  }

  if (method === 'converted' && parsedSources.length < 1) return null;
  if (method === 'merged' && parsedSources.length < 2) return null;
  if (primaryCount > 1) return null;

  const parsedConflictedFields: string[] = [];
  if (conflicted_fields !== undefined) {
    if (!hasConflicting) return null;
    if (!Array.isArray(conflicted_fields) || conflicted_fields.length === 0) {
      return null;
    }
    const seenFields = new Set<string>();
    for (const field of conflicted_fields) {
      if (!hasNonBlankText(field)) return null;
      if (seenFields.has(field)) return null;
      seenFields.add(field);
      parsedConflictedFields.push(field);
    }
  }

  return {
    method: method as ProvenanceMethod,
    sources: parsedSources,
    conflictedFields: parsedConflictedFields,
    ...(typeof converted_by === 'string' ? { convertedBy: converted_by } : {}),
    ...(typeof note === 'string' ? { note } : {}),
  };
}

/**
 * Reads and validates `extensions["openajang:provenance-unstable"]` from an
 * OpenAjang event document. Returns `null` when absent or malformed.
 */
export function parseEventProvenanceExtension(
  event: Pick<OpenAjangEvent, 'extensions'>,
): ParsedProvenanceExtension | null {
  if (!isRecord(event.extensions)) return null;
  if (
    !Object.prototype.hasOwnProperty.call(
      event.extensions,
      PROVENANCE_EXTENSION_KEY,
    )
  ) {
    return null;
  }
  return parseProvenanceExtensionValue(
    event.extensions[PROVENANCE_EXTENSION_KEY],
  );
}

export function formatProvenanceMethodLabel(method: ProvenanceMethod): string {
  switch (method) {
    case 'converted':
      return 'Converted listing';
    case 'editorial':
      return 'Editorial listing';
    case 'merged':
      return 'Merged listing';
  }
}

export function formatProvenanceRoleLabel(
  role: ProvenanceSourceRole | undefined,
): string | null {
  switch (role) {
    case 'primary':
      return 'Primary source';
    case 'supplemental':
      return 'Supplemental source';
    case 'conflicting':
      return 'Conflicting source';
    default:
      return null;
  }
}
