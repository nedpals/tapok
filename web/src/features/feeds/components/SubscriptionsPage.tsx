import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import type { ParsedAtomFeed } from '@shared/contracts';
import { isDemoFeedRecord } from '@shared/demo';
import {
  Compass,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Rss,
  Trash2,
} from 'lucide-react';
import { formatDisplayDomain } from '@/features/events';
import { AddLinkSheet } from '@/features/import';
import {
  DemoDataNotice,
  collectFollowedFeedUrls,
  findDirectoryEntryForFeed,
  useCommunityDirectoryQuery,
  useFollowSuggestedFeedMutation,
  useIsRefreshingAll,
  useReader,
  useReaderSnapshot,
  useRefreshAllMutation,
  useRefreshFeedMutation,
  useRefreshingFeedIds,
  useUnsubscribeFeedMutation,
} from '@/features/reader';
import type { SubscribedFeedRecord } from '@/features/reader/types';
import { formatRelativeTime, isSafeHttpUrl } from '@/lib/format';
import {
  hasConfiguredDirectoryUrl,
  type DirectoryFeedEntry,
} from '@/lib/suggestedFeeds';
import {
  Badge,
  Button,
  ButtonLink,
  Notice,
  OfflineBadge,
  Skeleton,
  StateCard,
  SubpageHeader,
  buttonClassName,
  useToastManager,
} from '@/ui';
import { classifyFeedEntryState } from '../entryState';
import { BrowseFeedsSheet } from './BrowseFeedsSheet';

export interface SubscriptionsPageProps {
  onNavigateBack: () => void;
}

export function SubscriptionsPage({ onNavigateBack }: SubscriptionsPageProps) {
  const { engine, isOnline, now } = useReader();
  const snapshot = useReaderSnapshot();
  const isRefreshingAll = useIsRefreshingAll();
  const refreshAllMutation = useRefreshAllMutation();
  const refreshingFeedIds = useRefreshingFeedIds();
  const refreshFeedMutation = useRefreshFeedMutation();
  const unsubscribeFeedMutation = useUnsubscribeFeedMutation();
  const directoryQuery = useCommunityDirectoryQuery();
  const followSuggestedMutation = useFollowSuggestedFeedMutation();
  const toast = useToastManager();

  const [browseOpen, setBrowseOpen] = useState(false);
  const [addLinkOpen, setAddLinkOpen] = useState(false);

  const feeds = snapshot.feeds;
  const directoryFeeds = directoryQuery.data?.feeds ?? [];

  const directoryByFeedUrl = useMemo(() => {
    const map = new Map<string, DirectoryFeedEntry>();
    for (const entry of directoryFeeds) {
      map.set(entry.feedUrl, entry);
    }
    return map;
  }, [directoryFeeds]);

  const demoFeedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const feed of feeds) {
      const dirEntry = findDirectoryEntryForFeed(feed, directoryByFeedUrl);
      if (isDemoFeedRecord(feed, dirEntry)) {
        ids.add(feed.feedId);
      }
    }
    return ids;
  }, [feeds, directoryByFeedUrl]);

  const followedFeedUrls = useMemo(
    () => collectFollowedFeedUrls(feeds),
    [feeds],
  );

  const { countsByFeedId, totalResolvedEntries } = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;

    for (const feed of feeds) {
      let resolvedCount = 0;
      for (const item of feed.entries) {
        const state = classifyFeedEntryState(item);
        if (
          state.kind === 'resolved' &&
          item.resolvedEvent &&
          item.resolvedProvenance
        ) {
          resolvedCount += 1;
        }
      }
      counts.set(feed.feedId, resolvedCount);
      total += resolvedCount;
    }

    return { countsByFeedId: counts, totalResolvedEntries: total };
  }, [feeds]);

  const handleRefreshAll = async () => {
    if (!isOnline) {
      toast.add({ title: 'You are offline', type: 'warning' });
      return;
    }
    try {
      const result = await refreshAllMutation.mutateAsync({ onlyStale: false });
      toast.add({
        title: `Checked ${result.refreshedEvents} events and ${result.refreshedFeeds} feeds`,
        type: 'success',
      });
    } catch (error) {
      toast.add({
        title:
          error instanceof Error
            ? error.message
            : 'Could not refresh saved items',
        type: 'error',
      });
    }
  };

  const handleFollowSuggested = async (suggested: DirectoryFeedEntry) => {
    try {
      const subscribed = await followSuggestedMutation.mutateAsync({
        feedUrl: suggested.feedUrl,
        title: suggested.title,
      });
      toast.add({ title: `Following ${subscribed.title}`, type: 'success' });
    } catch (error) {
      toast.add({
        title:
          error instanceof Error
            ? error.message
            : `Could not follow ${suggested.title}`,
        type: 'error',
      });
    }
  };

  const handleUnfollowFeed = async (feed: SubscribedFeedRecord) => {
    const snapshotFeed: ParsedAtomFeed = {
      kind: 'atom',
      feedUrl: feed.feedUrl,
      finalUrl: feed.feedUrl,
      id: feed.feedId,
      title: feed.title,
      updated: feed.feedUpdated,
      ...(feed.authorName ? { author: { name: feed.authorName } } : {}),
      ...(feed.selfUrl ? { selfUrl: feed.selfUrl } : {}),
      ...(feed.htmlUrl ? { alternateUrl: feed.htmlUrl } : {}),
      inferredRole: feed.role,
      entries: feed.entries.map((item) => item.entry),
      totalEntries: feed.entries.length,
      truncated: false,
      omittedEntries: 0,
      issues: [],
    };

    try {
      await unsubscribeFeedMutation.mutateAsync(feed.feedId);
      toast.add({
        title: `Unfollowed ${feed.title}`,
        type: 'success',
        actionProps: {
          children: 'Undo',
          onClick: () => {
            void engine
              .subscribeFeed(snapshotFeed)
              .then(() => {
                toast.add({
                  title: `Following ${feed.title}`,
                  type: 'success',
                });
              })
              .catch((error) => {
                toast.add({
                  title:
                    error instanceof Error
                      ? error.message
                      : `Could not restore ${feed.title}`,
                  type: 'error',
                });
              });
          },
        },
      });
    } catch (error) {
      toast.add({
        title:
          error instanceof Error
            ? error.message
            : `Could not unfollow ${feed.title}`,
        type: 'error',
      });
    }
  };

  const showDemoNotice =
    demoFeedIds.size > 0 &&
    (hasConfiguredDirectoryUrl() ||
      feeds.some((feed) => !demoFeedIds.has(feed.feedId)));

  const pendingFollowUrl = followSuggestedMutation.isPending
    ? (followSuggestedMutation.variables?.feedUrl ?? null)
    : null;

  if (!snapshot.loaded) {
    return (
      <div className="pb-8">
        <SubpageHeader backLabel="Discover" onBack={onNavigateBack} />
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="mx-auto w-full space-y-4 px-4 py-5 md:max-w-[760px] md:px-6"
        >
          <span className="sr-only">Loading followed sites</span>
          <div className="space-y-2">
            <Skeleton className="h-8 w-44 rounded-lg" />
            <Skeleton className="h-4 w-32 rounded" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-10 w-44 rounded-[10px]" />
            <Skeleton className="h-10 w-32 rounded-[10px]" />
          </div>
          <div className="tapok-card space-y-3 p-4">
            <Skeleton className="h-5 w-2/3 rounded" />
            <Skeleton className="h-4 w-full rounded" />
            <div className="flex gap-2 border-t border-line/70 pt-3">
              <Skeleton className="h-10 flex-1 rounded-[10px]" />
              <Skeleton className="h-10 flex-1 rounded-[10px]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-8">
      <SubpageHeader backLabel="Discover" onBack={onNavigateBack}>
        {!isOnline ? <OfflineBadge /> : null}

        {feeds.length > 0 ? (
          <Button
            variant="secondary"
            size="icon"
            shape="pill"
            loading={isRefreshingAll}
            onClick={() => void handleRefreshAll()}
            aria-label="Refresh all"
            className="text-ink-muted hover:text-ink"
          >
            {!isRefreshingAll ? (
              <RefreshCw
                className="size-5"
                strokeWidth={2}
                aria-hidden="true"
              />
            ) : null}
          </Button>
        ) : null}

        <Button
          variant="primary"
          size="icon"
          shape="pill"
          onClick={() => setAddLinkOpen(true)}
          aria-label="Add link"
        >
          <Plus className="size-5" strokeWidth={2} aria-hidden="true" />
        </Button>
      </SubpageHeader>

      <div className="mx-auto w-full md:max-w-[760px]">
        <div className="px-4 pb-3 pt-5 md:px-6">
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink">
          Followed sites
        </h1>
        <p className="tabular mt-1 text-sm text-ink-muted">
          {feeds.length} {feeds.length === 1 ? 'site' : 'sites'}
          {' · '}
          {totalResolvedEntries}{' '}
          {totalResolvedEntries === 1 ? 'event' : 'events'}
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setBrowseOpen(true)}
            className="min-h-10"
          >
            <Compass
              className="size-4 text-ink-muted"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>Browse communities</span>
          </Button>
          <Link
            to="/settings"
            search={{ from: 'following' }}
            className={buttonClassName({ variant: 'secondary', size: 'sm' })}
          >
            <Download
              className="size-4 text-ink-muted"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>OPML backup</span>
          </Link>
        </div>
      </div>

      {showDemoNotice ? (
        <div className="px-4 pb-3 md:px-6">
          <DemoDataNotice kind="feeds" />
        </div>
      ) : null}

      {feeds.length === 0 ? (
        <StateCard
          surface="card"
          tone="neutral"
          icon={<Rss className="size-6" />}
          title="No sites followed yet"
          description="Follow a community feed to keep upcoming meetups in your Following tab."
          action={
            <Button
              variant="primary"
              onClick={() => setBrowseOpen(true)}
              className="min-h-11"
            >
              Browse communities
            </Button>
          }
          secondaryAction={
            <Button
              variant="secondary"
              onClick={() => setAddLinkOpen(true)}
              className="min-h-11"
            >
              Add a link
            </Button>
          }
          className="mx-4 mt-2 md:mx-6"
        />
      ) : (
        <ul className="space-y-3 px-4 pt-1 md:px-6">
          {feeds.map((feed) => {
            const feedHtmlUrl = isSafeHttpUrl(feed.htmlUrl)
              ? feed.htmlUrl
              : null;
            const isRefreshing = refreshingFeedIds.has(feed.feedId);
            const resolvedCount = countsByFeedId.get(feed.feedId) ?? 0;
            const isDemoFeed = demoFeedIds.has(feed.feedId);

            return (
              <li key={feed.feedId} className="tapok-card space-y-3.5 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-ink">
                      {feed.title}
                    </span>
                    {isDemoFeed ? <Badge tone="mango">Demo</Badge> : null}
                    <Badge
                      tone={feed.role === 'publisher' ? 'accent' : 'neutral'}
                    >
                      {feed.role === 'publisher'
                        ? 'Publisher'
                        : feed.role === 'directory'
                          ? 'Directory'
                          : 'Community'}
                    </Badge>
                  </div>
                  <p className="tabular text-xs leading-4 text-ink-muted">
                    {formatDisplayDomain(feed.sourceHost)}
                    {' · '}
                    {resolvedCount} {resolvedCount === 1 ? 'event' : 'events'}
                    {' · Checked '}
                    {formatRelativeTime(feed.lastCheckedAt, now)}
                  </p>
                </div>

                {feed.lastError ? (
                  <Notice tone="danger" title="Refresh failed">
                    {feed.lastError}
                  </Notice>
                ) : null}

                <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={isRefreshing}
                    onClick={() =>
                      refreshFeedMutation.mutate({
                        feedId: feed.feedId,
                        force: true,
                      })
                    }
                    className="min-h-10 flex-1"
                  >
                    {!isRefreshing ? (
                      <RefreshCw
                        className="size-4"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    ) : null}
                    <span>Refresh</span>
                  </Button>
                  {feedHtmlUrl ? (
                    <ButtonLink
                      href={feedHtmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="secondary"
                      size="sm"
                      className="min-h-10 flex-1"
                    >
                      <span>Open site</span>
                      <ExternalLink
                        className="size-4"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </ButtonLink>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleUnfollowFeed(feed)}
                    className="min-h-10 text-ink-muted hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2
                      className="size-4"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>Unfollow</span>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      </div>

      <BrowseFeedsSheet
        open={browseOpen}
        onOpenChange={setBrowseOpen}
        feeds={directoryFeeds}
        followedFeedUrls={followedFeedUrls}
        pendingFeedUrl={pendingFollowUrl}
        loading={directoryQuery.isPending}
        error={
          directoryQuery.isError && directoryFeeds.length === 0
            ? directoryQuery.error instanceof Error
              ? directoryQuery.error.message
              : 'Check your connection and try again.'
            : null
        }
        onRetry={() => void directoryQuery.refetch()}
        retrying={directoryQuery.isFetching}
        onFollow={(entry) => void handleFollowSuggested(entry)}
      />

      <AddLinkSheet
        open={addLinkOpen}
        onOpenChange={setAddLinkOpen}
        from="following"
        onBrowseCommunities={() => {
          setAddLinkOpen(false);
          setBrowseOpen(true);
        }}
      />
    </div>
  );
}
