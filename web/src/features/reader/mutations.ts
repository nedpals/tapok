import { useMemo } from 'react';
import {
  useIsMutating,
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  DirectoryFeedEntry,
  DirectoryManifestV1,
  InspectResponse,
  ParsedAtomFeed,
  ResolvedEventPayload,
} from '@shared/contracts';
import { isDemoEventRecord, isDemoFeedRecord } from '@shared/demo';
import type { ReaderEngine } from './store';
import type {
  FeedProvenance,
  ReaderSettings,
  SavedEventRecord,
  SubscribedFeedRecord,
} from './types';
import { useReader } from './ReaderProvider';
import {
  collectFollowedFeedUrls,
  findDirectoryEntryForFeed,
  readerKeys,
  readerMutationKeys,
  seedEventPreviewCache,
} from './queries';

export interface SaveEventVariables {
  resolved: ResolvedEventPayload;
  feedProvenance?: FeedProvenance | null;
  alsoFollowFeedUrl?: string | null;
  entryKey?: string;
}

export interface RefreshEventVariables {
  eventId: string;
  force?: boolean;
}

export interface RefreshFeedVariables {
  feedId: string;
  force?: boolean;
}

export interface RefreshAllVariables {
  onlyStale?: boolean;
}

export interface ResolveConflictVariables {
  eventId: string;
  decision: 'keep_current' | 'switch_source';
}

export interface FollowSuggestedFeedVariables {
  feedUrl: string;
  title: string;
}

export interface FollowStarterPackResult {
  addedCount: number;
  skippedCount: number;
  failedCount: number;
}

export interface ClearDemoDataResult {
  removedEvents: number;
  removedFeeds: number;
}

export async function clearDemoDataFromEngine(
  engine: Pick<ReaderEngine, 'getSnapshot' | 'unsubscribeFeed' | 'removeEvent'>,
  directoryFeeds?:
    | readonly DirectoryFeedEntry[]
    | ReadonlyMap<string, DirectoryFeedEntry>,
): Promise<ClearDemoDataResult> {
  const snapshot = engine.getSnapshot();
  const demoFeeds = snapshot.feeds.filter((feed) =>
    isDemoFeedRecord(feed, findDirectoryEntryForFeed(feed, directoryFeeds)),
  );
  const demoEvents = snapshot.events.filter((event) =>
    isDemoEventRecord(event),
  );

  for (const feed of demoFeeds) {
    await engine.unsubscribeFeed(feed.feedId);
  }
  for (const event of demoEvents) {
    await engine.removeEvent(event.id);
  }

  return {
    removedEvents: demoEvents.length,
    removedFeeds: demoFeeds.length,
  };
}

const inFlightRefreshAllByEngine = new WeakMap<
  ReaderEngine,
  Promise<{ refreshedEvents: number; refreshedFeeds: number }>
>();

function syncSnapshotCache(
  queryClient: ReturnType<typeof useQueryClient>,
  engine: ReaderEngine,
): void {
  queryClient.setQueryData(readerKeys.snapshot(), engine.getSnapshot());
}

export function useInspectUrlMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<InspectResponse, Error, string>({
    mutationKey: readerMutationKeys.inspectUrl,
    mutationFn: (url) => engine.inspectUrl(url),
    onSuccess: (response) => {
      if (response.kind === 'event') {
        const targetUrl =
          response.resolved.provenance.documentUrl || response.suppliedUrl;
        seedEventPreviewCache(queryClient, {
          url: targetUrl,
          resolved: response.resolved,
          discoveredFeeds: response.discoveredFeeds,
          feedProvenance: null,
        });
      }
    },
  });
}

export function useSaveEventMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<
    { status: 'saved' | 'updated' | 'conflict'; record: SavedEventRecord },
    Error,
    SaveEventVariables
  >({
    mutationKey: readerMutationKeys.saveEvent,
    mutationFn: async ({ resolved, feedProvenance, alsoFollowFeedUrl }) => {
      const saved = await engine.saveEvent(resolved, { feedProvenance });

      if (alsoFollowFeedUrl) {
        try {
          const feedRes = await engine.inspectUrl(alsoFollowFeedUrl);
          if (feedRes.kind === 'feed') {
            await engine.subscribeFeed(feedRes.feed);
          }
        } catch {
          // Saving the event still succeeded; keep the flow calm.
        }
      }

      return saved;
    },
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useRemoveEventMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationKey: readerMutationKeys.removeEvent,
    mutationFn: (eventId) => engine.removeEvent(eventId),
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useRefreshEventMutation() {
  const { engine, bumpClock } = useReader();
  const queryClient = useQueryClient();

  return useMutation<SavedEventRecord | null, Error, RefreshEventVariables>({
    mutationKey: readerMutationKeys.refreshEvent,
    mutationFn: ({ eventId, force }) => engine.refreshEvent(eventId, { force }),
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
    onSettled: () => {
      bumpClock();
    },
  });
}

export function useRefreshAllMutation() {
  const { engine, bumpClock } = useReader();
  const queryClient = useQueryClient();

  return useMutation<
    { refreshedEvents: number; refreshedFeeds: number },
    Error,
    RefreshAllVariables | undefined
  >({
    mutationKey: readerMutationKeys.refreshAll,
    mutationFn: (options) => {
      const existing = inFlightRefreshAllByEngine.get(engine);
      if (existing) return existing;

      const promise = engine.refreshAll(options).finally(() => {
        if (inFlightRefreshAllByEngine.get(engine) === promise) {
          inFlightRefreshAllByEngine.delete(engine);
        }
      });
      inFlightRefreshAllByEngine.set(engine, promise);
      return promise;
    },
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
    onSettled: () => {
      bumpClock();
    },
  });
}

export function useAcknowledgeChangesMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<void, Error, string | string[]>({
    mutationKey: readerMutationKeys.acknowledgeChanges,
    mutationFn: async (target) => {
      const ids = Array.isArray(target) ? target : [target];
      await Promise.all(ids.map((id) => engine.acknowledgeChanges(id)));
    },
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useResolveConflictMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<SavedEventRecord | null, Error, ResolveConflictVariables>({
    mutationKey: readerMutationKeys.resolveConflict,
    mutationFn: ({ eventId, decision }) =>
      engine.resolveConflict(eventId, decision),
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useSubscribeFeedMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<SubscribedFeedRecord, Error, ParsedAtomFeed>({
    mutationKey: readerMutationKeys.subscribeFeed,
    mutationFn: (feed) => engine.subscribeFeed(feed),
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useFollowSuggestedFeedMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<SubscribedFeedRecord, Error, FollowSuggestedFeedVariables>({
    mutationKey: readerMutationKeys.followSuggestedFeed,
    mutationFn: async ({ feedUrl }) => {
      const res = await engine.inspectUrl(feedUrl);
      if (res.kind !== 'feed') {
        throw new Error(
          res.kind === 'unsupported'
            ? res.message
            : 'Suggested feed URL did not return an Atom feed.',
        );
      }
      return engine.subscribeFeed(res.feed);
    },
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useFollowStarterPackMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<
    FollowStarterPackResult,
    Error,
    readonly DirectoryFeedEntry[]
  >({
    mutationKey: readerMutationKeys.followStarterPack,
    mutationFn: async (entries) => {
      const followedUrls = collectFollowedFeedUrls(engine.getSnapshot().feeds);
      let addedCount = 0;
      let skippedCount = 0;
      let failedCount = 0;

      for (const entry of entries) {
        if (followedUrls.has(entry.feedUrl)) {
          skippedCount += 1;
          continue;
        }
        try {
          const res = await engine.inspectUrl(entry.feedUrl);
          if (res.kind !== 'feed') {
            failedCount += 1;
            continue;
          }
          const subscribed = await engine.subscribeFeed(res.feed);
          followedUrls.add(entry.feedUrl);
          followedUrls.add(subscribed.feedUrl);
          if (subscribed.selfUrl) followedUrls.add(subscribed.selfUrl);
          addedCount += 1;
        } catch {
          failedCount += 1;
        }
      }

      return { addedCount, skippedCount, failedCount };
    },
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useUnsubscribeFeedMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationKey: readerMutationKeys.unsubscribeFeed,
    mutationFn: (feedId) => engine.unsubscribeFeed(feedId),
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useRefreshFeedMutation() {
  const { engine, bumpClock } = useReader();
  const queryClient = useQueryClient();

  return useMutation<SubscribedFeedRecord | null, Error, RefreshFeedVariables>({
    mutationKey: readerMutationKeys.refreshFeed,
    mutationFn: ({ feedId, force }) => engine.refreshFeed(feedId, { force }),
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
    onSettled: () => {
      bumpClock();
    },
  });
}

export function useUpdateSettingsMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<ReaderSettings, Error, Partial<ReaderSettings>>({
    mutationKey: readerMutationKeys.updateSettings,
    mutationFn: (patch) => engine.updateSettings(patch),
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export interface ImportBackupVariables {
  raw: string;
  mode?: 'replace' | 'merge';
}

export function useImportBackupMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<
    { importedEvents: number; importedFeeds: number },
    Error,
    string | ImportBackupVariables
  >({
    mutationKey: readerMutationKeys.importBackup,
    mutationFn: (input) =>
      typeof input === 'string'
        ? engine.importBackup(input)
        : engine.importBackup(input.raw, { mode: input.mode }),
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useImportOpmlMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<
    { addedFeeds: number; skippedFeeds: number; failedFeeds: number },
    Error,
    string
  >({
    mutationKey: readerMutationKeys.importOpml,
    mutationFn: (xml) => engine.importOpml(xml),
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useClearDemoDataMutation() {
  const { engine } = useReader();
  const queryClient = useQueryClient();

  return useMutation<ClearDemoDataResult, Error, void>({
    mutationKey: readerMutationKeys.clearDemoData,
    mutationFn: async () => {
      const manifest = queryClient.getQueryData<DirectoryManifestV1>(
        readerKeys.directory(),
      );
      return clearDemoDataFromEngine(engine, manifest?.feeds);
    },
    onSuccess: () => {
      syncSnapshotCache(queryClient, engine);
    },
  });
}

export function useIsRefreshingAll(): boolean {
  return useIsMutating({ mutationKey: readerMutationKeys.refreshAll }) > 0;
}

export function useRefreshingEventIds(): ReadonlySet<string> {
  const ids = useMutationState({
    filters: {
      mutationKey: readerMutationKeys.refreshEvent,
      status: 'pending',
    },
    select: (mutation) =>
      (mutation.state.variables as RefreshEventVariables | undefined)?.eventId,
  });

  return useMemo(
    () => new Set(ids.filter((id): id is string => Boolean(id))),
    [ids],
  );
}

export function useRefreshingFeedIds(): ReadonlySet<string> {
  const ids = useMutationState({
    filters: {
      mutationKey: readerMutationKeys.refreshFeed,
      status: 'pending',
    },
    select: (mutation) =>
      (mutation.state.variables as RefreshFeedVariables | undefined)?.feedId,
  });

  return useMemo(
    () => new Set(ids.filter((id): id is string => Boolean(id))),
    [ids],
  );
}
