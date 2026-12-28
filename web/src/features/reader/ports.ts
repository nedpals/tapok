import type { HttpValidators } from '@openajang/resolver';
import type {
  DiscoverResponse,
  FeedFetchOptions,
  FeedFetchResponse,
  InspectResponse,
  RefreshResponse
} from '@shared/contracts';
import type {
  ReaderSettings,
  SavedEventRecord,
  SubscribedFeedRecord
} from './types';

export interface StoredReaderData {
  events: SavedEventRecord[];
  feeds: SubscribedFeedRecord[];
  settings: ReaderSettings;
}

export interface RetrievalPort {
  inspect(url: string): Promise<InspectResponse>;
  refresh(documentUrl: string, validators?: HttpValidators): Promise<RefreshResponse>;
  fetchFeed(
    url: string,
    validators?: HttpValidators,
    options?: FeedFetchOptions
  ): Promise<FeedFetchResponse>;
  fetchDiscover?(options?: { force?: boolean }): Promise<DiscoverResponse>;
}

export interface StoragePort {
  loadAll(): Promise<StoredReaderData>;
  saveEvent(record: SavedEventRecord): Promise<void>;
  deleteEvent(eventId: string): Promise<void>;
  saveFeed(record: SubscribedFeedRecord): Promise<void>;
  deleteFeed(feedId: string): Promise<void>;
  saveSettings(settings: ReaderSettings): Promise<void>;
  replaceAll(data: StoredReaderData): Promise<void>;
}
