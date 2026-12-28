import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { normalizeSubscribedFeed } from '../normalizeEntry';
import type { StoragePort, StoredReaderData } from '../ports';
import {
  DEFAULT_READER_SETTINGS,
  type ReaderSettings,
  type SavedEventRecord,
  type SubscribedFeedRecord
} from '../types';

interface TapokDbSchema extends DBSchema {
  events: {
    key: string;
    value: SavedEventRecord;
  };
  feeds: {
    key: string;
    value: SubscribedFeedRecord;
  };
  settings: {
    key: string;
    value: ReaderSettings;
  };
}

const SETTINGS_KEY = 'reader';

/**
 * Production StoragePort adapter backed by IndexedDB via `idb`.
 */
export function createIndexedDbStorageAdapter(
  dbName = 'tapok-reader-v1'
): StoragePort {
  let dbPromise: Promise<IDBPDatabase<TapokDbSchema>> | null = null;

  function getDb(): Promise<IDBPDatabase<TapokDbSchema>> {
    if (!dbPromise) {
      dbPromise = openDB<TapokDbSchema>(dbName, 1, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('events')) {
            db.createObjectStore('events', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('feeds')) {
            db.createObjectStore('feeds', { keyPath: 'feedId' });
          }
          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings');
          }
        }
      });
    }
    return dbPromise;
  }

  return {
    async loadAll(): Promise<StoredReaderData> {
      const db = await getDb();
      const [events, feeds, storedSettings] = await Promise.all([
        db.getAll('events'),
        db.getAll('feeds'),
        db.get('settings', SETTINGS_KEY)
      ]);
      return {
        events,
        feeds: feeds.map(normalizeSubscribedFeed),
        settings: storedSettings
          ? { ...DEFAULT_READER_SETTINGS, ...storedSettings }
          : { ...DEFAULT_READER_SETTINGS }
      };
    },

    async saveEvent(record: SavedEventRecord): Promise<void> {
      const db = await getDb();
      await db.put('events', record);
    },

    async deleteEvent(eventId: string): Promise<void> {
      const db = await getDb();
      await db.delete('events', eventId);
    },

    async saveFeed(record: SubscribedFeedRecord): Promise<void> {
      const db = await getDb();
      await db.put('feeds', record);
    },

    async deleteFeed(feedId: string): Promise<void> {
      const db = await getDb();
      await db.delete('feeds', feedId);
    },

    async saveSettings(settings: ReaderSettings): Promise<void> {
      const db = await getDb();
      await db.put('settings', settings, SETTINGS_KEY);
    },

    async replaceAll(data: StoredReaderData): Promise<void> {
      const db = await getDb();
      const tx = db.transaction(['events', 'feeds', 'settings'], 'readwrite');
      const eventsStore = tx.objectStore('events');
      const feedsStore = tx.objectStore('feeds');
      const settingsStore = tx.objectStore('settings');

      await Promise.all([
        eventsStore.clear(),
        feedsStore.clear(),
        settingsStore.clear()
      ]);

      for (const event of data.events) {
        await eventsStore.put(event);
      }
      for (const feed of data.feeds) {
        await feedsStore.put(feed);
      }
      await settingsStore.put(data.settings, SETTINGS_KEY);
      await tx.done;
    }
  };
}
