import type { StoragePort, StoredReaderData } from '../ports';
import {
  DEFAULT_READER_SETTINGS,
  type ReaderSettings,
  type SavedEventRecord,
  type SubscribedFeedRecord
} from '../types';

function clone<T>(value: T): T {
  return structuredClone(value);
}

/**
 * In-memory StoragePort adapter for fast, deterministic tests.
 */
export function createMemoryStorageAdapter(
  initial?: Partial<StoredReaderData>
): StoragePort {
  const events = new Map<string, SavedEventRecord>(
    (initial?.events ?? []).map((record) => [record.id, clone(record)])
  );
  const feeds = new Map<string, SubscribedFeedRecord>(
    (initial?.feeds ?? []).map((record) => [record.feedId, clone(record)])
  );
  let settings: ReaderSettings = initial?.settings
    ? { ...DEFAULT_READER_SETTINGS, ...clone(initial.settings) }
    : { ...DEFAULT_READER_SETTINGS };

  return {
    async loadAll(): Promise<StoredReaderData> {
      return {
        events: Array.from(events.values(), clone),
        feeds: Array.from(feeds.values(), clone),
        settings: clone(settings)
      };
    },

    async saveEvent(record: SavedEventRecord): Promise<void> {
      events.set(record.id, clone(record));
    },

    async deleteEvent(eventId: string): Promise<void> {
      events.delete(eventId);
    },

    async saveFeed(record: SubscribedFeedRecord): Promise<void> {
      feeds.set(record.feedId, clone(record));
    },

    async deleteFeed(feedId: string): Promise<void> {
      feeds.delete(feedId);
    },

    async saveSettings(next: ReaderSettings): Promise<void> {
      settings = clone(next);
    },

    async replaceAll(data: StoredReaderData): Promise<void> {
      events.clear();
      feeds.clear();
      for (const record of data.events) {
        events.set(record.id, clone(record));
      }
      for (const record of data.feeds) {
        feeds.set(record.feedId, clone(record));
      }
      settings = clone(data.settings);
    }
  };
}
