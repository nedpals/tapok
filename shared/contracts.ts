import type { Diagnostic, OpenAjangEvent } from '@openajang/core';
import type {
  DiscoveredFeedLink,
  InspectUrlUnsupportedCode
} from '@openajang/feeds';
import type {
  FeedRole,
  ParsedAtomEntry,
  ParsedAtomFeed
} from '@openajang/feeds/pure';
import type {
  HttpValidators,
  RefreshFailureReason,
  RefreshProvenance,
  RetrievalProvenance,
  SourceRelationship
} from '@openajang/resolver';

import type {
  DirectoryFeedEntry,
  DirectoryFeedRole,
  DirectoryManifestV1
} from './directory.js';

export type {
  DirectoryFeedEntry,
  DirectoryFeedRole,
  DirectoryManifestV1,
  DiscoveredFeedLink,
  FeedRole,
  InspectUrlUnsupportedCode,
  ParsedAtomEntry,
  ParsedAtomFeed,
  SourceRelationship
};

/**
 * Shared wire contract between Tapok's stateless retrieval proxy (/api/*)
 * and the browser Reader Engine (RetrievalPort).
 */

export interface ResolvedEventPayload {
  event: OpenAjangEvent;
  provenance: RetrievalProvenance;
  sourceRelationship?: SourceRelationship;
  relationshipWarnings: string[];
  validationWarnings: Diagnostic[];
}

export type InspectResponse =
  | {
      kind: 'event';
      suppliedUrl: string;
      resolved: ResolvedEventPayload;
      discoveredFeeds: DiscoveredFeedLink[];
    }
  | {
      kind: 'feed';
      suppliedUrl: string;
      feed: ParsedAtomFeed;
      fetchedAt: string;
      validators: HttpValidators;
    }
  | {
      kind: 'unsupported';
      suppliedUrl: string;
      finalUrl: string | null;
      sourceHost: string | null;
      code: InspectUrlUnsupportedCode;
      message: string;
      diagnostics?: Diagnostic[];
    };

export interface InspectRequest {
  url: string;
}

export interface RefreshRequest {
  documentUrl: string;
  validators?: HttpValidators;
}

export type RefreshResponse =
  | {
      outcome: 'updated';
      status: 200;
      event: OpenAjangEvent;
      provenance: RetrievalProvenance;
      sourceRelationship?: SourceRelationship;
      relationshipWarnings: string[];
      validationWarnings: Diagnostic[];
    }
  | {
      outcome: 'unchanged';
      status: 304;
      provenance: RefreshProvenance;
    }
  | {
      outcome: 'not_found';
      status: 404;
      provenance: RefreshProvenance;
    }
  | {
      outcome: 'gone';
      status: 410;
      provenance: RefreshProvenance;
    }
  | {
      outcome: 'failed';
      status: number | null;
      reason: RefreshFailureReason;
      message: string;
      diagnostics?: Diagnostic[];
      provenance: RefreshProvenance;
    };

export interface KnownFeedEntryState {
  updated: string;
  documentUrl?: string | null;
  validators?: HttpValidators;
}

export interface HydratedFeedEntry {
  entryId: string;
  outcome: 'resolved' | 'unchanged' | 'id_mismatch' | 'error';
  resolved?: ResolvedEventPayload;
  error?: string;
}

export interface FeedFetchOptions {
  resolveEntries?: boolean;
  knownEntries?: Record<string, KnownFeedEntryState>;
}

export interface FeedFetchRequest {
  url: string;
  validators?: HttpValidators;
  resolveEntries?: boolean;
  knownEntries?: Record<string, KnownFeedEntryState>;
}

export type FeedFetchResponse =
  | {
      outcome: 'updated';
      status: 200;
      feed: ParsedAtomFeed;
      fetchedAt: string;
      validators: HttpValidators;
      hydratedEntries?: Record<string, HydratedFeedEntry>;
    }
  | {
      outcome: 'unchanged';
      status: 304;
      retrievedAt: string;
      validators: HttpValidators;
    }
  | {
      outcome: 'failed';
      status: number | null;
      code: 'security_blocked' | 'http_error' | 'invalid_feed' | 'network_error';
      message: string;
      retrievedAt: string;
    };

export interface DiscoverFeedStatus {
  feedId: string;
  feedUrl: string;
  title: string;
  role: DirectoryFeedRole;
  sourcePlatform?: string;
  isSample: boolean;
  outcome: 'ok' | 'failed';
  eventCount: number;
  error?: string;
}

export interface DiscoverEventItem {
  eventId: string;
  entryId?: string;
  resolved: ResolvedEventPayload;
  feedId: string;
  feedUrl: string;
  feedTitle: string;
  feedRole: DirectoryFeedRole;
  sourcePlatform?: string;
  isSample: boolean;
  /** Retained for compatibility with older clients. New responses return an empty array. */
  alsoInFeedTitles: string[];
  entryUpdated: string;
}

export interface DiscoverResponse {
  manifestTitle: string;
  manifestUpdatedAt: string;
  fetchedAt: string;
  cached: boolean;
  events: DiscoverEventItem[];
  feeds: DiscoverFeedStatus[];
}
