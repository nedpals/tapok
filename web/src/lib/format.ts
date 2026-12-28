import type { TrustLabel } from '@/features/reader/types';

export function isSafeHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getSafeHost(value: string | null | undefined): string {
  if (!value) return 'unknown host';
  try {
    return new URL(value).hostname;
  } catch {
    return value;
  }
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'Unknown date';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatRelativeTime(
  iso: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!iso) return 'never';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;

  const diffSeconds = Math.round((now.getTime() - ms) / 1000);
  if (diffSeconds < 0) return 'just now';
  if (diffSeconds < 45) return 'just now';
  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes} min ago`;
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`;
  }
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) {
    return diffDays === 1 ? '1 day ago' : `${diffDays} days ago`;
  }
  return formatShortDate(iso);
}

export function formatHttpStatus(status: number | null): string {
  if (status === null) return 'No HTTP response';
  const labels: Record<number, string> = {
    200: '200 OK',
    304: '304 Not Modified',
    404: '404 Not Found',
    410: '410 Gone',
    429: '429 Too Many Requests',
    500: '500 Server Error',
    502: '502 Bad Gateway',
    503: '503 Service Unavailable',
    504: '504 Gateway Timeout',
  };
  return labels[status] ?? `HTTP ${status}`;
}

export function formatTrustSummary(
  trustLabel: TrustLabel,
  declaredEventUrl: string,
  documentUrl: string,
): { heading: string; detail: string } {
  const eventHost = getSafeHost(declaredEventUrl);
  const documentHost = getSafeHost(documentUrl);
  if (trustLabel === 'source_linked') {
    return {
      heading: 'Source-linked',
      detail: `${eventHost} links directly to this event document.`,
    };
  }
  return {
    heading: 'Unverified source',
    detail: `Fetched directly from ${documentHost}. No link back from ${eventHost} was verified.`,
  };
}

export function formatAvailabilityLabel(availability?: string): string | null {
  switch (availability) {
    case 'available':
      return 'Available';
    case 'limited':
      return 'Limited';
    case 'waitlist':
      return 'Waitlist';
    case 'sold_out':
      return 'Sold out';
    case 'closed':
      return 'Closed';
    case 'unknown':
    default:
      return null;
  }
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}
