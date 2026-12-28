import type { OpenAjangEvent } from '@openajang/core';
import type { RetrievalProvenance } from '@openajang/resolver';
import { isAmbiguousDocumentLink } from '@/features/reader/normalizeEntry';
import type { FeedEntryRecord } from '@/features/reader/types';

export type FeedEntryResolutionState =
  | {
      kind: 'resolved';
      event: OpenAjangEvent;
      provenance: RetrievalProvenance;
    }
  | {
      kind: 'id_mismatch';
      error: string;
    }
  | {
      kind: 'ambiguous_links';
      error: string;
    }
  | {
      kind: 'resolve_error';
      error: string;
    }
  | {
      kind: 'unresolved';
    };

/**
 * Classifies a FeedEntryRecord into an explicit discriminated state so UI
 * components never branch across multiple nullable fields in ad-hoc order.
 */
export function classifyFeedEntryState(item: FeedEntryRecord): FeedEntryResolutionState {
  if (item.idMismatchError) {
    return { kind: 'id_mismatch', error: item.idMismatchError };
  }
  if (isAmbiguousDocumentLink(item.entry)) {
    const issueMessage = item.entry.issues.find(
      (issue) => issue.code === 'ambiguous_document_link'
    )?.message;
    return {
      kind: 'ambiguous_links',
      error:
        item.resolveError ??
        issueMessage ??
        'Feed entry declares multiple distinct OpenAjang document links.'
    };
  }
  if (item.resolvedEvent && item.resolvedProvenance) {
    return {
      kind: 'resolved',
      event: item.resolvedEvent,
      provenance: item.resolvedProvenance
    };
  }
  if (item.resolveError) {
    return { kind: 'resolve_error', error: item.resolveError };
  }
  return { kind: 'unresolved' };
}
