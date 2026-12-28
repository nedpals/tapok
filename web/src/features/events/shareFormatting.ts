import type { EventDisplayModel } from '@/features/reader/types';

export interface ExternalShareIntents {
  facebook: string;
  whatsapp: string;
  x: string;
}

/**
 * Builds the direct Tapok event link used for sharing and rich link previews.
 */
export function buildTapokShareUrl(origin: string, documentUrl: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/event?url=${encodeURIComponent(documentUrl)}`;
}

/**
 * Returns a compact preview string for displaying a share URL inside cards.
 */
export function formatShareUrlPreview(shareUrl: string): string {
  try {
    const parsed = new URL(shareUrl);
    const displayHost = parsed.host.replace(/^www\./i, '');
    const query = parsed.search;
    if (query.length > 36) {
      return `${displayHost}${parsed.pathname}${query.slice(0, 33)}...`;
    }
    return `${displayHost}${parsed.pathname}${query}`;
  } catch {
    return shareUrl.length > 56 ? `${shareUrl.slice(0, 53)}...` : shareUrl;
  }
}

/**
 * Builds plain-text invite copy ready to paste into Messenger, Discord, or SMS.
 * Contains no Markdown formatting and preserves OpenAjang truthfulness.
 */
export function buildChatInviteText(
  model: EventDisplayModel,
  tapokShareUrl: string,
): string {
  const { record, dateDisplay, locationDisplay, pricing, isCancelled, isPostponed } =
    model;
  const { event } = record;

  const statusPrefix = isCancelled
    ? '[Cancelled] '
    : isPostponed
      ? '[Postponed] '
      : '';
  const titleLine = `${statusPrefix}${event.title.trim()}`;

  const lines: string[] = [titleLine];

  if (dateDisplay.primary.trim()) {
    lines.push(dateDisplay.primary.trim());
  }

  if (locationDisplay.summary.trim()) {
    lines.push(locationDisplay.summary.trim());
  }

  const organizerName = event.organizer.name?.trim();
  const metaParts: string[] = [];
  if (pricing === 'free') {
    metaParts.push('Free');
  }
  if (organizerName) {
    metaParts.push(`Hosted by ${organizerName}`);
  }
  if (metaParts.length > 0) {
    lines.push(metaParts.join(' · '));
  }

  return `${lines.join('\n')}\n\n${tapokShareUrl}`;
}

/**
 * Builds safe external share intent URLs for Facebook, WhatsApp, and X.
 */
export function buildExternalShareIntents(params: {
  title: string;
  inviteText: string;
  shareUrl: string;
}): ExternalShareIntents {
  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(params.shareUrl)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(params.inviteText)}`,
    x: `https://x.com/intent/tweet?text=${encodeURIComponent(params.title)}&url=${encodeURIComponent(params.shareUrl)}`,
  };
}
