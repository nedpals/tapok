import type { SavedEventRecord } from '@/features/reader/types';
import { formatDisplayDomain } from './display';
import {
  parseEventProvenanceExtension,
  type ProvenanceMethod,
} from './provenanceExtension';
import { getHost, getOrigin } from './sourceUpdates';

export type SourceAttributionKind =
  | 'direct_organizer'
  | 'bridged_listing'
  | 'directory_listing';

export interface SourceAttribution {
  kind: SourceAttributionKind;
  /** Quiet label for attendee-facing card footers. */
  cardSourceLabel: string;
  /** Calm one-line attribution for EventPage. */
  detailLine: string;
  /** Plain source classification label for provenance disclosures. */
  typeLabel: string;
  /** Normalized display domain of declaredEventUrl (falling back to documentUrl). */
  originalHost: string;
  /** Normalized display domain of documentUrl. */
  documentHost: string;
  /** Upstream platform name when provided by feed provenance (e.g. "Meetup"). */
  sourcePlatform: string | null;
  /** Distinct publisher name when present (e.g. "lintas"). */
  publisherName: string | null;
  /** Validated self-asserted provenance method when present on the event. */
  provenanceMethod?: ProvenanceMethod | null;
}

const BRIDGE_PUBLISHER_RE = /(?:^|[\s_-])(?:bridge|converter)(?:$|[\s_-])/i;

function normalizeUrlHost(url: string | null | undefined): string {
  if (!url || !url.trim()) return '';
  const host = getHost(url.trim());
  if (!host) return '';
  return formatDisplayDomain(host);
}

/**
 * Classifies how an event record reached Tapok using surviving protocol facts
 * and produces calm, truthful attribution strings with no fake trust claims.
 */
export function deriveSourceAttribution(
  record: SavedEventRecord,
): SourceAttribution {
  const { sourceBinding, feedProvenance, event } = record;
  const documentHost = normalizeUrlHost(sourceBinding.documentUrl);
  const declaredHost = normalizeUrlHost(sourceBinding.declaredEventUrl);
  const provenanceExt = parseEventProvenanceExtension(event);
  const primaryProvenanceSource = provenanceExt
    ? (provenanceExt.sources.find((src) => src.role === 'primary') ??
      provenanceExt.sources[0])
    : undefined;
  const provenancePrimaryHost = normalizeUrlHost(primaryProvenanceSource?.url);
  const originalHost = declaredHost || provenancePrimaryHost || documentHost;
  const provenanceMethod = provenanceExt?.method ?? null;

  const documentOrigin =
    sourceBinding.documentOrigin || getOrigin(sourceBinding.documentUrl);
  const declaredOrigin = getOrigin(sourceBinding.declaredEventUrl);
  const isCrossOrigin = Boolean(
    documentOrigin && declaredOrigin && documentOrigin !== declaredOrigin,
  );

  const rawPublisher = event.publisher?.name?.trim() || '';
  const rawOrganizer = event.organizer?.name?.trim() || '';
  const publisherDistinct =
    Boolean(rawPublisher) &&
    rawPublisher.toLowerCase() !== rawOrganizer.toLowerCase();
  const publisherName = publisherDistinct ? rawPublisher : null;
  const isBridgePublisher =
    publisherDistinct && BRIDGE_PUBLISHER_RE.test(rawPublisher);

  const sourcePlatform = feedProvenance?.sourcePlatform?.trim() || null;
  const directoryRole = feedProvenance?.directoryRole;
  const feedRole = feedProvenance?.feedRole;
  const feedTitle = feedProvenance?.feedTitle?.trim() || null;

  const isBridgedByProtocol =
    directoryRole === 'converter' ||
    isBridgePublisher ||
    (isCrossOrigin &&
      (directoryRole === 'directory' || feedRole === 'directory'));
  const isDirectoryByProtocol =
    directoryRole === 'directory' || feedRole === 'directory';

  let kind: SourceAttributionKind;
  if (
    isBridgedByProtocol ||
    provenanceExt?.method === 'converted' ||
    provenanceExt?.method === 'merged'
  ) {
    kind = 'bridged_listing';
  } else if (
    isDirectoryByProtocol ||
    provenanceExt?.method === 'editorial'
  ) {
    kind = 'directory_listing';
  } else {
    kind = 'direct_organizer';
  }

  if (kind === 'bridged_listing') {
    const cardSourceLabel = sourcePlatform
      ? `Via ${sourcePlatform} bridge`
      : originalHost
        ? `Via bridge · ${originalHost}`
        : 'Via bridge';

    const viaLabel = publisherName || provenanceExt?.convertedBy?.trim() || null;
    const originTarget = originalHost || sourcePlatform || documentHost;
    const detailLine =
      provenanceExt?.method === 'merged'
        ? viaLabel
          ? `Merged from multiple sources via ${viaLabel}. Check the original listing for updates.`
          : 'Merged from multiple sources via a third-party feed. Check the original listing for updates.'
        : originTarget
          ? viaLabel
            ? `Converted from ${originTarget} via ${viaLabel}. Check the original listing for updates.`
            : `Converted from ${originTarget} via a third-party feed. Check the original listing for updates.`
          : viaLabel
            ? `Converted via ${viaLabel}. Check the original listing for updates.`
            : 'Converted via a third-party feed. Check the original listing for updates.';

    return {
      kind,
      cardSourceLabel,
      detailLine,
      typeLabel: 'Bridged listing',
      originalHost,
      documentHost,
      sourcePlatform,
      publisherName,
      provenanceMethod,
    };
  }

  if (kind === 'directory_listing') {
    const cardSourceLabel = originalHost
      ? `Via directory · ${originalHost}`
      : 'Via directory';

    const hostTarget = originalHost || documentHost;
    let detailLine: string;
    if (provenanceExt?.method === 'editorial' && !feedTitle) {
      const editorialVia = publisherName || 'a third-party publisher';
      detailLine = hostTarget
        ? `Compiled editorially from ${hostTarget} via ${editorialVia}. Check the original listing for updates.`
        : `Compiled editorially via ${editorialVia}. Check the original listing for updates.`;
    } else {
      const viaLabel = feedTitle || publisherName || 'a directory feed';
      detailLine = hostTarget
        ? `Listed via ${viaLabel} from ${hostTarget}. Check the original listing for updates.`
        : `Listed via ${viaLabel}. Check the original listing for updates.`;
    }

    return {
      kind,
      cardSourceLabel,
      detailLine,
      typeLabel: 'Directory listing',
      originalHost,
      documentHost,
      sourcePlatform,
      publisherName,
      provenanceMethod,
    };
  }

  const hostTarget = originalHost || documentHost;
  return {
    kind: 'direct_organizer',
    cardSourceLabel: hostTarget,
    detailLine: hostTarget
      ? `Published directly on ${hostTarget}.`
      : 'Published directly by the organizer.',
    typeLabel: 'Direct organizer site',
    originalHost,
    documentHost,
    sourcePlatform,
    publisherName,
    provenanceMethod,
  };
}
