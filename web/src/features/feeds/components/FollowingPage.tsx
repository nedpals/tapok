import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  AlertCircle,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  Link2,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import {
  buildPreviewDisplayModel,
  ListingRow,
  SectionJumpNav,
  useTimelineScrollState,
} from '@/features/events';
import { AddLinkSheet } from '@/features/import';
import {
  DemoDataNotice,
  collectFollowedFeedUrls,
  findDirectoryEntryForFeed,
  seedEventPreviewCache,
  useCommunityDirectoryQuery,
  useDiscoverQuery,
  useFollowStarterPackMutation,
  useFollowSuggestedFeedMutation,
  useIsRefreshingAll,
  useReader,
  useReaderSnapshot,
  useRefreshFeedMutation,
  useRefreshingFeedIds,
  useSaveEventMutation,
} from '@/features/reader';
import type {
  EventDisplayModel,
  FeedEntryRecord,
  FeedProvenance,
  SubscribedFeedRecord,
} from '@/features/reader/types';
import {
  hasConfiguredDirectoryUrl,
  type DirectoryFeedEntry,
  type DirectoryFeedRole,
} from '@/lib/suggestedFeeds';
import {
  Button,
  FilterPill,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  Notice,
  SegmentedTabs,
  Skeleton,
  StateCard,
  buttonClassName,
  cn,
  useToastManager,
} from '@/ui';
import type { FeedRole, ResolvedEventPayload } from '@shared/contracts';
import {
  deduplicateEventCandidates,
  type DedupCandidate,
} from '@shared/dedup';
import {
  hasDemoDataInSnapshot,
  isDemoEventRecord,
  isDemoFeedRecord,
} from '@shared/demo';
import { classifyFeedEntryState } from '../entryState';
import {
  deriveFollowingViewState,
  type FollowingViewMode,
} from '../followingViewState';
import {
  BrowseFeedsSheet,
  CommunityDirectoryList,
} from './BrowseFeedsSheet';

export interface FollowingPageProps {
  tagParam?: string | null;
  viewParam?: FollowingViewMode | null;
  onChangeView?: (view: FollowingViewMode) => void;
  onOpenSavedEvent: (eventId: string) => void;
  onOpenPreviewEvent: (url: string, options?: { feedId?: string }) => void;
  onClearTagParam?: () => void;
}

interface ResolvedAnnouncement {
  key: string;
  eventId: string;
  feedId: string;
  feedTitle: string;
  resolved: ResolvedEventPayload;
  feedProvenance: FeedProvenance;
  model: EventDisplayModel;
  alsoInFeedTitles: string[];
  isSample: boolean;
  startMs: number;
  hasValidStart: boolean;
  displayDayMs: number | null;
  nowDayMs: number;
}

interface TimelineGroup {
  id: string;
  primaryHeading: string;
  secondaryHeading?: string;
  isToday?: boolean;
  items: ResolvedAnnouncement[];
}

interface WarningAnnouncement {
  key: string;
  feed: SubscribedFeedRecord;
  item: FeedEntryRecord;
  state: ReturnType<typeof classifyFeedEntryState>;
}

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const OFFSET_RE = /(Z|([+-])(\d{2}):(\d{2}))$/i;
const MS_PER_DAY = 86_400_000;
const PAST_PAGE_SIZE = 20;

function getRolePriority(role: DirectoryFeedRole | FeedRole): number {
  if (role === 'publisher') return 0;
  if (role === 'community') return 1;
  if (role === 'directory') return 2;
  if (role === 'converter') return 3;
  return 4;
}

function toFeedRole(role: DirectoryFeedRole): FeedRole {
  if (role === 'publisher') return 'publisher';
  if (role === 'directory') return 'directory';
  return 'unknown';
}

function getOffsetMinutesFromStamp(stamp: string): number | null {
  const match = OFFSET_RE.exec(stamp);
  if (!match) return null;
  if (match[1].toUpperCase() === 'Z') return 0;
  const sign = match[2] === '-' ? -1 : 1;
  return sign * (Number(match[3]) * 60 + Number(match[4]));
}

function getCalendarDayUtcMs(
  date: Date,
  timeZone?: string,
  fixedOffsetMinutes?: number | null,
): number {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const map: Record<string, number> = {};
      for (const part of parts) {
        if (part.type !== 'literal') map[part.type] = Number(part.value);
      }
      if (
        Number.isFinite(map.year) &&
        Number.isFinite(map.month) &&
        Number.isFinite(map.day)
      ) {
        return Date.UTC(map.year, map.month - 1, map.day);
      }
    } catch {
      // Fall through to fixed offset or local calendar date.
    }
  }

  if (fixedOffsetMinutes !== null && fixedOffsetMinutes !== undefined) {
    const shifted = new Date(date.getTime() + fixedOffsetMinutes * 60_000);
    return Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate(),
    );
  }

  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

function getEventDayWindow(
  startsAt: string,
  timeZone: string | undefined,
  now: Date,
): { displayDayMs: number | null; nowDayMs: number } {
  const dateOnlyMatch = DATE_ONLY_RE.exec(startsAt);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    return {
      displayDayMs: Date.UTC(year, month - 1, day),
      nowDayMs: getCalendarDayUtcMs(now, timeZone, null),
    };
  }

  const startDate = new Date(startsAt);
  if (Number.isNaN(startDate.getTime())) {
    return {
      displayDayMs: null,
      nowDayMs: getCalendarDayUtcMs(now, timeZone, null),
    };
  }

  const encodedOffset = getOffsetMinutesFromStamp(startsAt);
  return {
    displayDayMs: getCalendarDayUtcMs(startDate, timeZone, encodedOffset),
    nowDayMs: getCalendarDayUtcMs(now, timeZone, encodedOffset),
  };
}

function formatDateGroupHeading(
  dayUtcMs: number,
  nowDayUtcMs: number,
): { primaryHeading: string; secondaryHeading?: string; isToday?: boolean } {
  const diffDays = Math.round((dayUtcMs - nowDayUtcMs) / MS_PER_DAY);
  const dayDate = new Date(dayUtcMs);
  const nowDate = new Date(nowDayUtcMs);
  const sameYear = dayDate.getUTCFullYear() === nowDate.getUTCFullYear();

  const shortMonthDay = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(dayDate);

  if (diffDays === 0) {
    return {
      primaryHeading: 'Today',
      secondaryHeading: shortMonthDay,
      isToday: true,
    };
  }
  if (diffDays === 1) {
    return {
      primaryHeading: 'Tomorrow',
      secondaryHeading: shortMonthDay,
    };
  }

  const weekdayLong = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(dayDate);

  return {
    primaryHeading: shortMonthDay,
    secondaryHeading: weekdayLong,
  };
}

function compareStartAsc(a: ResolvedAnnouncement, b: ResolvedAnnouncement): number {
  if (a.hasValidStart && b.hasValidStart && a.startMs !== b.startMs) {
    return a.startMs - b.startMs;
  }
  if (a.hasValidStart !== b.hasValidStart) return a.hasValidStart ? -1 : 1;
  return a.eventId.localeCompare(b.eventId);
}

function compareStartDesc(a: ResolvedAnnouncement, b: ResolvedAnnouncement): number {
  if (a.hasValidStart && b.hasValidStart && a.startMs !== b.startMs) {
    return b.startMs - a.startMs;
  }
  if (a.hasValidStart !== b.hasValidStart) return a.hasValidStart ? -1 : 1;
  return a.eventId.localeCompare(b.eventId);
}

function compareStrings(a: string, b: string): number {
  const lowerA = a.toLowerCase();
  const lowerB = b.toLowerCase();
  if (lowerA < lowerB) return -1;
  if (lowerA > lowerB) return 1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareCandidatePriority(
  a: {
    feed: SubscribedFeedRecord;
    item: FeedEntryRecord;
    effectiveRole: DirectoryFeedRole | FeedRole;
  },
  b: {
    feed: SubscribedFeedRecord;
    item: FeedEntryRecord;
    effectiveRole: DirectoryFeedRole | FeedRole;
  },
): number {
  const roleDiff =
    getRolePriority(a.effectiveRole) - getRolePriority(b.effectiveRole);
  if (roleDiff !== 0) return roleDiff;
  const titleDiff = compareStrings(a.feed.title, b.feed.title);
  if (titleDiff !== 0) return titleDiff;
  const feedDiff = compareStrings(a.feed.feedId, b.feed.feedId);
  if (feedDiff !== 0) return feedDiff;
  return compareStrings(a.item.entry.id ?? '', b.item.entry.id ?? '');
}

function TimelineSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="mx-auto w-full space-y-4 px-4 pt-5 md:max-w-[760px] md:px-6"
    >
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((index) => (
        <div key={index} className="tapok-card p-4">
          <div className="flex items-start gap-3.5">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-20 rounded" />
              <Skeleton className="h-5 w-3/4 rounded" />
              <Skeleton className="h-4 w-1/2 rounded" />
            </div>
            <Skeleton className="size-20 shrink-0 rounded-xl" />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line/70 pt-2.5">
            <Skeleton className="h-4 w-40 rounded" />
            <Skeleton className="h-8 w-20 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function FollowingPage({
  tagParam,
  viewParam,
  onChangeView,
  onOpenSavedEvent,
  onOpenPreviewEvent,
  onClearTagParam,
}: FollowingPageProps) {
  const { isOnline, now } = useReader();
  const snapshot = useReaderSnapshot();
  const queryClient = useQueryClient();
  const isRefreshingAll = useIsRefreshingAll();
  const refreshingFeedIds = useRefreshingFeedIds();
  const directoryQuery = useCommunityDirectoryQuery();
  const discoverQuery = useDiscoverQuery();
  const followSuggestedMutation = useFollowSuggestedFeedMutation();
  const followStarterPackMutation = useFollowStarterPackMutation();
  const saveEventMutation = useSaveEventMutation();
  const refreshFeedMutation = useRefreshFeedMutation();
  const toast = useToastManager();

  const [localView, setLocalView] = useState<FollowingViewMode>(
    viewParam === 'following' ? 'following' : 'discover',
  );
  const activeView: FollowingViewMode = onChangeView
    ? viewParam === 'following'
      ? 'following'
      : 'discover'
    : localView;

  const setActiveView = (next: FollowingViewMode) => {
    if (onChangeView) {
      onChangeView(next);
    } else {
      setLocalView(next);
    }
  };

  const [selectedFeedId, setSelectedFeedId] = useState<string>('all');
  const [browseOpen, setBrowseOpen] = useState(false);
  const [addLinkSheet, setAddLinkSheet] = useState<
    { open: false } | { open: true; initialUrl: string | null }
  >({ open: false });
  const inspectSheetUrl = addLinkSheet.open ? addLinkSheet.initialUrl : null;
  const [recentlySavedIds, setRecentlySavedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [filterThisWeek, setFilterThisWeek] = useState(false);
  const [filterFree, setFilterFree] = useState(false);
  const [filterOnline, setFilterOnline] = useState(false);
  const [visiblePastCount, setVisiblePastCount] = useState(PAST_PAGE_SIZE);
  const [dismissedPartialNoticeKey, setDismissedPartialNoticeKey] = useState<
    string | null
  >(null);

  const pastSentinelRef = useRef<HTMLDivElement | null>(null);

  const directoryFeeds = directoryQuery.data?.feeds ?? [];
  const directoryErrorMessage =
    directoryQuery.isError && directoryFeeds.length === 0
      ? directoryQuery.error instanceof Error
        ? directoryQuery.error.message
        : 'Check your connection and try again.'
      : null;
  const directoryByFeedUrl = useMemo(() => {
    const map = new Map<string, DirectoryFeedEntry>();
    for (const entry of directoryFeeds) {
      map.set(entry.feedUrl, entry);
    }
    return map;
  }, [directoryFeeds]);
  const demoSummary = useMemo(
    () => hasDemoDataInSnapshot(snapshot, directoryByFeedUrl),
    [snapshot, directoryByFeedUrl],
  );

  const discoverData = discoverQuery.data;
  const discoverFailedFeeds = useMemo(
    () => (discoverData?.feeds ?? []).filter((feed) => feed.outcome === 'failed'),
    [discoverData],
  );
  const allDiscoverEventsAreSample = Boolean(
    discoverData &&
      discoverData.events.length > 0 &&
      discoverData.events.every((item) => item.isSample),
  );
  const partialNoticeKey = discoverData
    ? `${discoverData.fetchedAt}:${discoverFailedFeeds.map((f) => f.feedId).join(',')}`
    : null;

  const savedEventIds = useMemo(
    () => new Set(snapshot.events.map((e) => e.id)),
    [snapshot.events],
  );

  const followedFeedUrls = useMemo(
    () => collectFollowedFeedUrls(snapshot.feeds),
    [snapshot.feeds],
  );

  const unfollowedDirectoryFeeds = useMemo(
    () => directoryFeeds.filter((entry) => !followedFeedUrls.has(entry.feedUrl)),
    [directoryFeeds, followedFeedUrls],
  );

  // Build community list and event counts for the active view.
  const followingFeedStats = useMemo(() => {
    const counts = new Map<string, number>();
    const uniqueEventIds = new Set<string>();
    for (const feed of snapshot.feeds) {
      let resolvedCount = 0;
      for (const item of feed.entries) {
        const state = classifyFeedEntryState(item);
        if (
          state.kind === 'resolved' &&
          item.resolvedEvent &&
          item.resolvedProvenance
        ) {
          resolvedCount += 1;
          const model = buildPreviewDisplayModel(
            {
              event: item.resolvedEvent,
              provenance: item.resolvedProvenance,
              ...(item.sourceRelationship
                ? { sourceRelationship: item.sourceRelationship }
                : {}),
              relationshipWarnings: item.relationshipWarnings,
              validationWarnings: item.validationWarnings,
            },
            now,
          );
          uniqueEventIds.add(model.record.id);
        }
      }
      counts.set(feed.feedId, resolvedCount);
    }
    return { counts, total: uniqueEventIds.size };
  }, [snapshot.feeds, now]);

  const discoverFeedStats = useMemo(() => {
    const counts = new Map<string, number>();
    const feedOptions: Array<{ feedId: string; title: string }> = [];
    const seen = new Set<string>();

    for (const item of discoverData?.events ?? []) {
      counts.set(item.feedId, (counts.get(item.feedId) ?? 0) + 1);
      if (!seen.has(item.feedId)) {
        seen.add(item.feedId);
        feedOptions.push({ feedId: item.feedId, title: item.feedTitle });
      }
    }

    for (const feed of discoverData?.feeds ?? []) {
      if (feed.outcome === 'ok' && !seen.has(feed.feedId)) {
        seen.add(feed.feedId);
        feedOptions.push({ feedId: feed.feedId, title: feed.title });
      }
    }

    feedOptions.sort((a, b) => a.title.localeCompare(b.title));

    return {
      counts,
      feedOptions,
      total: discoverData?.events.length ?? 0,
    };
  }, [discoverData]);

  const activeFeedOptions = useMemo(
    () =>
      activeView === 'discover'
        ? discoverFeedStats.feedOptions
        : snapshot.feeds.map((feed) => ({
            feedId: feed.feedId,
            title: feed.title,
          })),
    [activeView, discoverFeedStats.feedOptions, snapshot.feeds],
  );

  const activeFeedCounts =
    activeView === 'discover'
      ? discoverFeedStats.counts
      : followingFeedStats.counts;
  const activeFeedTotal =
    activeView === 'discover'
      ? discoverFeedStats.total
      : followingFeedStats.total;

  useEffect(() => {
    if (
      selectedFeedId !== 'all' &&
      !activeFeedOptions.some((feed) => feed.feedId === selectedFeedId)
    ) {
      setSelectedFeedId('all');
    }
  }, [selectedFeedId, activeFeedOptions]);

  const discoverAnnouncements = useMemo<ResolvedAnnouncement[]>(() => {
    if (!discoverData) return [];
    const filtered =
      selectedFeedId === 'all'
        ? discoverData.events
        : discoverData.events.filter((item) => item.feedId === selectedFeedId);

    return filtered.map((item) => {
      const feedProvenance: FeedProvenance = {
        feedId: item.feedId,
        feedUrl: item.feedUrl,
        feedTitle: item.feedTitle,
        feedRole: toFeedRole(item.feedRole),
        directoryRole: item.feedRole,
        ...(item.sourcePlatform ? { sourcePlatform: item.sourcePlatform } : {}),
        entryId: item.eventId,
        entryUpdated: item.entryUpdated,
        discoveredAt: discoverData.fetchedAt,
      };
      const model = buildPreviewDisplayModel(item.resolved, now, feedProvenance);
      const startMs = Date.parse(model.record.event.starts_at);
      const hasValidStart = Number.isFinite(startMs);
      const { displayDayMs, nowDayMs } = getEventDayWindow(
        model.record.event.starts_at,
        model.record.event.time_zone,
        now,
      );

      return {
        key: `discover:${item.feedId}:${item.eventId}`,
        eventId: model.record.id,
        feedId: item.feedId,
        feedTitle: item.feedTitle,
        resolved: item.resolved,
        feedProvenance,
        model,
        alsoInFeedTitles: item.alsoInFeedTitles,
        isSample: item.isSample,
        startMs,
        hasValidStart,
        displayDayMs,
        nowDayMs,
      };
    });
  }, [discoverData, selectedFeedId, now]);

  const {
    followingAnnouncements,
    warnings,
    feedErrors,
  } = useMemo(() => {
    const visibleFeeds =
      selectedFeedId === 'all'
        ? snapshot.feeds
        : snapshot.feeds.filter((feed) => feed.feedId === selectedFeedId);

    type FollowingCandidate = {
      key: string;
      feed: SubscribedFeedRecord;
      item: FeedEntryRecord;
      resolved: ResolvedEventPayload;
      model: EventDisplayModel;
      effectiveRole: DirectoryFeedRole | FeedRole;
    };

    const candidates: DedupCandidate<FollowingCandidate>[] = [];
    const warningList: WarningAnnouncement[] = [];
    const errorList: Array<{ feedId: string; title: string; error: string }> =
      [];

    for (const feed of visibleFeeds) {
      if (feed.lastError) {
        errorList.push({
          feedId: feed.feedId,
          title: feed.title,
          error: feed.lastError,
        });
      }
      const dirEntry = findDirectoryEntryForFeed(feed, directoryByFeedUrl);
      const effectiveRole: DirectoryFeedRole | FeedRole =
        dirEntry?.role ?? feed.role;
      for (const item of feed.entries) {
        const state = classifyFeedEntryState(item);
        const key = `${feed.feedId}:${item.entry.id}`;
        if (
          state.kind === 'resolved' &&
          item.resolvedEvent &&
          item.resolvedProvenance
        ) {
          const resolved: ResolvedEventPayload = {
            event: item.resolvedEvent,
            provenance: item.resolvedProvenance,
            ...(item.sourceRelationship
              ? { sourceRelationship: item.sourceRelationship }
              : {}),
            relationshipWarnings: item.relationshipWarnings,
            validationWarnings: item.validationWarnings,
          };
          const model = buildPreviewDisplayModel(resolved, now);
          candidates.push({
            value: { key, feed, item, resolved, model, effectiveRole },
            eventId: model.record.id,
            url: model.record.event.url,
            sameAs: model.record.event.same_as,
            feedTitle: feed.title,
          });
        } else {
          warningList.push({ key, feed, item, state });
        }
      }
    }

    const dedupedGroups = deduplicateEventCandidates(candidates, {
      comparePriority: compareCandidatePriority,
    });
    const dedupedList: ResolvedAnnouncement[] = [];
    for (const group of dedupedGroups) {
      const primary = group.winner;
      const dirEntry = findDirectoryEntryForFeed(
        primary.feed,
        directoryByFeedUrl,
      );
      const feedProvenance: FeedProvenance = {
        feedId: primary.feed.feedId,
        feedUrl: primary.feed.feedUrl,
        feedTitle: primary.feed.title,
        feedRole: primary.feed.role,
        ...(dirEntry ? { directoryRole: dirEntry.role } : {}),
        ...(dirEntry?.sourcePlatform
          ? { sourcePlatform: dirEntry.sourcePlatform }
          : {}),
        entryId: primary.item.entry.id ?? '',
        entryIdStatus: primary.item.entry.idStatus,
        entryUpdated: primary.item.entry.updated ?? now.toISOString(),
        discoveredAt: now.toISOString(),
      };
      const model = buildPreviewDisplayModel(
        primary.resolved,
        now,
        feedProvenance,
      );
      const startMs = Date.parse(model.record.event.starts_at);
      const hasValidStart = Number.isFinite(startMs);
      const { displayDayMs, nowDayMs } = getEventDayWindow(
        model.record.event.starts_at,
        model.record.event.time_zone,
        now,
      );

      dedupedList.push({
        key: primary.key,
        eventId: model.record.id,
        feedId: primary.feed.feedId,
        feedTitle: primary.feed.title,
        resolved: primary.resolved,
        feedProvenance,
        model,
        alsoInFeedTitles: group.alsoInFeedTitles,
        isSample: isDemoFeedRecord(primary.feed, dirEntry),
        startMs,
        hasValidStart,
        displayDayMs,
        nowDayMs,
      });
    }

    return {
      followingAnnouncements: dedupedList,
      warnings: warningList,
      feedErrors: errorList,
    };
  }, [snapshot.feeds, selectedFeedId, directoryByFeedUrl, now]);

  const announcements =
    activeView === 'discover' ? discoverAnnouncements : followingAnnouncements;

  const activeTag = tagParam?.trim() || null;
  const hasSharedFilter =
    filterFree || filterOnline || Boolean(activeTag) || selectedFeedId !== 'all';
  const hasAnyFilter = hasSharedFilter || filterThisWeek;

  useEffect(() => {
    setVisiblePastCount(PAST_PAGE_SIZE);
  }, [
    activeView,
    selectedFeedId,
    filterFree,
    filterOnline,
    activeTag,
    filterThisWeek,
  ]);

  const baseFilteredAnnouncements = useMemo(() => {
    const normalizedTag = activeTag ? activeTag.toLowerCase() : null;
    return announcements.filter((entry) => {
      if (normalizedTag) {
        const eventTags = entry.model.record.event.tags ?? [];
        const hasMatch = eventTags.some(
          (tag) => tag.toLowerCase() === normalizedTag,
        );
        if (!hasMatch) return false;
      }

      if (filterFree && entry.model.pricing !== 'free') {
        return false;
      }

      if (filterOnline) {
        const mode = entry.model.record.event.location.type;
        if (mode !== 'virtual' && mode !== 'hybrid') return false;
      }

      return true;
    });
  }, [announcements, activeTag, filterFree, filterOnline]);

  const { activeGroups, pastCancelledItems } = useMemo<{
    activeGroups: TimelineGroup[];
    pastCancelledItems: ResolvedAnnouncement[];
  }>(() => {
    const datedMap = new Map<
      number,
      {
        primaryHeading: string;
        secondaryHeading?: string;
        isToday?: boolean;
        items: ResolvedAnnouncement[];
      }
    >();
    const undatedActive: ResolvedAnnouncement[] = [];
    const postponed: ResolvedAnnouncement[] = [];
    const pastCancelled: ResolvedAnnouncement[] = [];

    for (const entry of baseFilteredAnnouncements) {
      if (entry.model.bucket === 'past_cancelled') {
        pastCancelled.push(entry);
        continue;
      }

      if (filterThisWeek) {
        if (entry.model.bucket === 'ongoing') {
          // Ongoing events qualify regardless of when they started.
        } else if (entry.model.bucket === 'upcoming') {
          if (entry.displayDayMs === null) continue;
          const diffDays = Math.round(
            (entry.displayDayMs - entry.nowDayMs) / MS_PER_DAY,
          );
          if (diffDays < 0 || diffDays > 7) continue;
        } else {
          continue;
        }
      }

      if (entry.model.bucket === 'postponed') {
        postponed.push(entry);
      } else if (entry.displayDayMs !== null) {
        const existing = datedMap.get(entry.displayDayMs);
        if (existing) {
          existing.items.push(entry);
        } else {
          const headingParts = formatDateGroupHeading(
            entry.displayDayMs,
            entry.nowDayMs,
          );
          datedMap.set(entry.displayDayMs, {
            ...headingParts,
            items: [entry],
          });
        }
      } else {
        undatedActive.push(entry);
      }
    }

    const groups: TimelineGroup[] = [];
    const sortedDayKeys = Array.from(datedMap.keys()).sort((a, b) => a - b);
    for (const dayKey of sortedDayKeys) {
      const bucket = datedMap.get(dayKey)!;
      bucket.items.sort(compareStartAsc);
      groups.push({
        id: `day-${dayKey}`,
        primaryHeading: bucket.primaryHeading,
        secondaryHeading: bucket.secondaryHeading,
        isToday: bucket.isToday,
        items: bucket.items,
      });
    }

    if (undatedActive.length > 0) {
      undatedActive.sort(compareStartAsc);
      groups.push({
        id: 'date-tba',
        primaryHeading: 'Upcoming',
        items: undatedActive,
      });
    }

    if (postponed.length > 0) {
      postponed.sort(compareStartAsc);
      groups.push({
        id: 'postponed',
        primaryHeading: 'Postponed',
        items: postponed,
      });
    }

    pastCancelled.sort(compareStartDesc);

    return {
      activeGroups: groups,
      pastCancelledItems: pastCancelled,
    };
  }, [baseFilteredAnnouncements, filterThisWeek]);

  const showTimelineControls =
    activeView === 'discover'
      ? Boolean(discoverData) &&
        (discoverData!.events.length > 0 || Boolean(activeTag))
      : snapshot.loaded && snapshot.feeds.length > 0;
  const hasPastCancelled = pastCancelledItems.length > 0;
  const showSectionJump = showTimelineControls && hasPastCancelled;
  const visiblePastItems = pastCancelledItems.slice(0, visiblePastCount);
  const remainingPastCount = Math.max(
    0,
    pastCancelledItems.length - visiblePastItems.length,
  );

  const {
    activeSection,
    controlsStuck,
    stickyControlsRef,
    sectionScrollMarginTop,
    jumpToSection,
  } = useTimelineScrollState({
    enabled: showTimelineControls,
    upcomingSectionId: 'following-upcoming',
    pastSectionId: 'following-past',
    controlsVisible: showTimelineControls,
    layoutVersion: `${activeView}:${activeGroups.length}:${pastCancelledItems.length}:${visiblePastCount}:${showSectionJump}`,
  });

  useEffect(() => {
    if (remainingPastCount <= 0) return;
    const sentinel = pastSentinelRef.current;
    if (!sentinel) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisiblePastCount(pastCancelledItems.length);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setVisiblePastCount((prev) =>
          Math.min(prev + PAST_PAGE_SIZE, pastCancelledItems.length),
        );
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [remainingPastCount, pastCancelledItems.length, visiblePastCount]);

  const handleClearFilters = () => {
    setSelectedFeedId('all');
    setFilterThisWeek(false);
    setFilterFree(false);
    setFilterOnline(false);
    onClearTagParam?.();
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

  const handleFollowStarterPack = async (
    entries: readonly DirectoryFeedEntry[] = directoryFeeds,
  ) => {
    if (entries.length === 0) return;
    try {
      const result = await followStarterPackMutation.mutateAsync(entries);
      if (result.addedCount > 0 && result.failedCount === 0) {
        toast.add({
          title: `Following ${result.addedCount} ${
            result.addedCount === 1 ? 'community' : 'communities'
          }`,
          type: 'success',
        });
      } else if (result.addedCount > 0 && result.failedCount > 0) {
        toast.add({
          title: `Followed ${result.addedCount}; ${result.failedCount} could not be loaded`,
          type: 'warning',
        });
      } else if (result.failedCount > 0) {
        toast.add({
          title: 'Could not follow the listed communities right now',
          type: 'error',
        });
      } else {
        toast.add({
          title: 'Already following all listed communities',
          type: 'success',
        });
      }
    } catch (error) {
      toast.add({
        title:
          error instanceof Error
            ? error.message
            : 'Could not follow communities',
        type: 'error',
      });
    }
  };

  const handleSaveEntry = async (entry: ResolvedAnnouncement) => {
    try {
      const saved = await saveEventMutation.mutateAsync({
        resolved: entry.resolved,
        feedProvenance: entry.feedProvenance,
        entryKey: entry.key,
      });
      setRecentlySavedIds((prev) => {
        if (prev.has(saved.record.id)) return prev;
        const next = new Set(prev);
        next.add(saved.record.id);
        return next;
      });
      toast.add({
        title:
          saved.status === 'conflict'
            ? 'Source conflict detected'
            : 'Saved to My Events',
        type: saved.status === 'conflict' ? 'warning' : 'success',
      });
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : 'Could not save event',
        type: 'error',
      });
    }
  };

  const handleOpenEntryPreview = (entry: ResolvedAnnouncement) => {
    const docUrl = entry.resolved.provenance.documentUrl;
    seedEventPreviewCache(queryClient, {
      url: docUrl,
      resolved: entry.resolved,
      discoveredFeeds: [],
      feedProvenance: entry.feedProvenance,
    });
    onOpenPreviewEvent(docUrl, { feedId: entry.feedId });
  };

  const pendingFollowUrl = followSuggestedMutation.isPending
    ? (followSuggestedMutation.variables?.feedUrl ?? null)
    : null;

  if (!snapshot.loaded) {
    return (
      <div role="status" aria-live="polite" aria-busy="true" className="pb-8">
        <span className="sr-only">Loading Davao events</span>
        <div className="border-b border-line">
          <div className="mx-auto w-full space-y-3 px-4 pb-4 pt-4 md:max-w-[760px] md:px-6">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-8 w-40 rounded-lg" />
              <Skeleton className="h-10 w-24 rounded-[10px]" />
            </div>
            <Skeleton className="h-4 w-3/4 rounded" />
            <Skeleton className="h-10 w-full rounded-full" />
          </div>
        </div>
        <TimelineSkeleton label="Loading event list" />
      </div>
    );
  }

  const activeFeedOption =
    selectedFeedId === 'all'
      ? null
      : (activeFeedOptions.find((feed) => feed.feedId === selectedFeedId) ??
        null);
  const allMenuLabel = 'All communities';
  const allMenuItemLabel = `All communities (${activeFeedTotal} ${
    activeFeedTotal === 1 ? 'event' : 'events'
  })`;
  const activeFeedLabel = activeFeedOption
    ? `${activeFeedOption.title} (${activeFeedCounts.get(activeFeedOption.feedId) ?? 0})`
    : allMenuLabel;
  const allFollowingFeedsAreSample =
    snapshot.feeds.length > 0 &&
    snapshot.feeds.every((feed) =>
      isDemoFeedRecord(
        feed,
        findDirectoryEntryForFeed(feed, directoryByFeedUrl),
      ),
    );
  const isSampleOnly =
    activeView === 'discover'
      ? allDiscoverEventsAreSample
      : allFollowingFeedsAreSample;
  const showFollowingDemoNotice =
    activeView === 'following' &&
    snapshot.feeds.length > 0 &&
    demoSummary.hasDemo &&
    (hasConfiguredDirectoryUrl() || !allFollowingFeedsAreSample);
  const showBrowseButton = !(
    activeView === 'following' && snapshot.feeds.length === 0
  );

  const viewState = deriveFollowingViewState({
    mode: activeView,
    loaded:
      activeView === 'discover' ? Boolean(discoverData) : snapshot.loaded,
    feedCount:
      activeView === 'discover'
        ? (discoverData?.feeds.length ?? 0)
        : snapshot.feeds.length,
    activeGroupCount: activeGroups.length,
    pastCount: pastCancelledItems.length,
    totalUniqueEvents: activeFeedTotal,
    hasAnyFilter,
    hasWarningsOrErrors:
      activeView === 'discover'
        ? discoverFailedFeeds.length > 0
        : warnings.length > 0 || feedErrors.length > 0,
  });

  const renderAnnouncementRow = (
    entry: ResolvedAnnouncement,
    options?: { staggerIndex?: number; isPast?: boolean },
  ) => {
    const isPast = options?.isPast ?? false;
    const isSaved = savedEventIds.has(entry.eventId);
    const isSavingThis =
      saveEventMutation.isPending &&
      saveEventMutation.variables?.entryKey === entry.key;
    const isDemo = isDemoEventRecord({
      ...entry.model.record,
      isSample: entry.isSample,
    });

    const footerAction = isSaved ? (
      <Button
        variant="positive"
        size="xs"
        shape="pill"
        onClick={() => onOpenSavedEvent(entry.eventId)}
        aria-label={`Open saved event ${entry.model.record.event.title}`}
      >
        <Check
          className={cn(
            'size-4',
            recentlySavedIds.has(entry.eventId) && 'tapok-bookmark-pop',
          )}
          strokeWidth={2}
          aria-hidden="true"
        />
        <span>Saved</span>
      </Button>
    ) : isPast ? undefined : (
      <Button
        variant="secondary"
        size="xs"
        shape="pill"
        disabled={isSavingThis}
        loading={isSavingThis}
        onClick={() => void handleSaveEntry(entry)}
        aria-label={`Save ${entry.model.record.event.title}`}
        className="hover:text-accent-text"
      >
        {!isSavingThis ? (
          <Bookmark
            className="size-4"
            strokeWidth={2}
            aria-hidden="true"
          />
        ) : null}
        <span>Save</span>
      </Button>
    );

    return (
      <ListingRow
        key={entry.key}
        layout="timeline"
        showDate={isPast}
        now={now}
        isDemo={isDemo}
        model={entry.model}
        index={options?.staggerIndex}
        onOpen={() => handleOpenEntryPreview(entry)}
        secondaryMeta={
          entry.alsoInFeedTitles.length > 0
            ? `Also in ${entry.alsoInFeedTitles.join(', ')}`
            : null
        }
        footerAction={footerAction}
      />
    );
  };

  let activeCardIndex = 0;

  return (
    <div className="pb-8">
      <section className="bg-ground">
        <div className="mx-auto w-full px-4 pb-3 pt-4 md:max-w-[760px] md:px-6">
          <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h1 className="whitespace-nowrap text-2xl font-bold tracking-[-0.025em] text-ink">
              Davao events
            </h1>
            <div className="flex shrink-0 items-center gap-1.5">
              {showBrowseButton ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setBrowseOpen(true)}
                  className="min-h-10"
                >
                  Browse
                </Button>
              ) : null}
              {activeView === 'following' && snapshot.feeds.length > 0 ? (
                <Link
                  to="/subscriptions"
                  className={buttonClassName({ variant: 'secondary', size: 'sm' })}
                >
                  Manage
                </Link>
              ) : null}
            </div>
          </div>
          <p className="text-sm leading-5 text-ink-muted">
            {isSampleOnly ? (
              <>
                Updated from local organizer sites and community feeds{' '}
                <span className="whitespace-nowrap">
                  ·{' '}
                  <span className="font-medium text-ink-subtle">Sample data</span>
                </span>
              </>
            ) : (
              'Updated from local organizer sites and community feeds.'
            )}
          </p>
        </div>

        <div className="mt-3 md:max-w-[300px]">
          <SegmentedTabs<FollowingViewMode>
            value={activeView}
            onValueChange={setActiveView}
            fullWidth
            aria-label="Event feed view"
            options={[
              { value: 'discover', label: 'All Davao' },
              {
                value: 'following',
                label:
                  snapshot.feeds.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span>Following</span>
                      <span className="tabular inline-flex min-w-5 items-center justify-center rounded-full bg-canvas/75 px-1.5 py-0.5 text-xs font-semibold leading-none text-ink">
                        {snapshot.feeds.length}
                      </span>
                    </span>
                  ) : (
                    'Following'
                  ),
              },
            ]}
          />
        </div>
        </div>
      </section>

      {showTimelineControls ? (
        <div
          ref={stickyControlsRef}
          className={cn(
            'sticky top-14 z-20 border-b border-line bg-ground/95 backdrop-blur-md transition-shadow duration-150',
            controlsStuck && 'shadow-[var(--shadow-card)]',
          )}
        >
          {activeView === 'following' &&
          (isRefreshingAll || refreshingFeedIds.size > 0) ? (
            <div
              role="status"
              aria-live="polite"
              className="border-b border-accent-border bg-accent-soft"
            >
              <div className="mx-auto flex w-full items-center gap-2 px-4 py-2 text-xs font-medium text-accent-text md:max-w-[760px] md:px-6">
                <Loader2
                  className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
                <span>Checking followed feeds for updates...</span>
              </div>
            </div>
          ) : null}

          {activeView === 'discover' &&
          discoverQuery.isFetching &&
          discoverData ? (
            <div
              role="status"
              aria-live="polite"
              className="border-b border-accent-border bg-accent-soft"
            >
              <div className="mx-auto flex w-full items-center gap-2 px-4 py-2 text-xs font-medium text-accent-text md:max-w-[760px] md:px-6">
                <Loader2
                  className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
                <span>Refreshing Davao events...</span>
              </div>
            </div>
          ) : null}

          <div className="mx-auto w-full md:max-w-[760px]">
          {showSectionJump ? (
            <div className="px-4 pt-2.5 md:px-6">
              <SectionJumpNav
                activeSection={activeSection}
                onJump={jumpToSection}
                upcomingId="following-upcoming"
                pastId="following-past"
                pastCount={pastCancelledItems.length}
                ariaLabel="Jump to events section"
              />
            </div>
          ) : null}

          <div
            role="group"
            aria-label="Filter events"
            className={cn(
              'tapok-filter-scroll flex items-center gap-2 overflow-x-auto pb-2.5 pl-4 pr-6 md:px-6',
              showSectionJump ? 'pt-2' : 'pt-2.5',
            )}
          >
            <Menu>
              <MenuTrigger
                render={
                  <button
                    type="button"
                    className={cn(
                      'tabular inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                      selectedFeedId === 'all'
                        ? 'tapok-clay-secondary text-ink'
                        : 'tapok-clay-pill-active',
                    )}
                  >
                    <span className="max-w-44 truncate">{activeFeedLabel}</span>
                    <ChevronDown
                      className="size-4 shrink-0"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </button>
                }
              />
              <MenuContent align="start">
                <MenuItem onClick={() => setSelectedFeedId('all')}>
                  <span className="tabular flex-1">{allMenuItemLabel}</span>
                  {selectedFeedId === 'all' ? (
                    <Check
                      className="size-4 shrink-0 text-accent-text"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : null}
                </MenuItem>
                {activeFeedOptions.map((feed) => {
                  const count = activeFeedCounts.get(feed.feedId) ?? 0;
                  const active = selectedFeedId === feed.feedId;
                  return (
                    <MenuItem
                      key={feed.feedId}
                      onClick={() => setSelectedFeedId(feed.feedId)}
                    >
                      <span className="tabular flex-1 truncate">
                        {feed.title} ({count})
                      </span>
                      {active ? (
                        <Check
                          className="size-4 shrink-0 text-accent-text"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      ) : null}
                    </MenuItem>
                  );
                })}
              </MenuContent>
            </Menu>

            <FilterPill
              active={filterThisWeek}
              onClick={() => setFilterThisWeek((prev) => !prev)}
            >
              This week
            </FilterPill>
            <FilterPill
              active={filterFree}
              onClick={() => setFilterFree((prev) => !prev)}
            >
              Free
            </FilterPill>
            <FilterPill
              active={filterOnline}
              onClick={() => setFilterOnline((prev) => !prev)}
            >
              Online
            </FilterPill>
            {activeTag ? (
              <FilterPill
                active
                aria-label={`Remove #${activeTag} filter`}
                onClick={() => onClearTagParam?.()}
              >
                <span>#{activeTag}</span>
                <X className="size-4" strokeWidth={2} aria-hidden="true" />
              </FilterPill>
            ) : null}
          </div>
          </div>
        </div>
      ) : null}

      {activeView === 'discover' && !discoverData && discoverQuery.isError ? (
        <div className="mx-auto w-full px-4 pt-4 md:max-w-[760px] md:px-6">
          <StateCard
            surface="card"
            tone="warning"
            icon={
              isOnline ? (
                <AlertCircle className="size-5" />
              ) : (
                <WifiOff className="size-5" />
              )
            }
            title={
              isOnline
                ? 'Could not load Davao events'
                : 'You are offline with no cached events'
            }
            description={
              discoverQuery.error instanceof Error
                ? discoverQuery.error.message
                : 'Check your connection and try again.'
            }
            action={
              <Button
                variant="primary"
                size="sm"
                loading={discoverQuery.isFetching}
                onClick={() => void discoverQuery.refetch()}
                className="min-h-10"
              >
                Retry
              </Button>
            }
            secondaryAction={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setBrowseOpen(true)}
                className="min-h-10"
              >
                Browse communities
              </Button>
            }
          />
        </div>
      ) : activeView === 'discover' && !discoverData ? (
        <TimelineSkeleton label="Loading Davao events" />
      ) : activeView === 'following' && snapshot.feeds.length === 0 ? (
        <section
          id="browse-communities"
          aria-labelledby="follow-communities-heading"
          className="mx-auto w-full space-y-4 px-4 pt-2 md:max-w-[760px] md:px-6"
        >
          {directoryFeeds.length > 0 && unfollowedDirectoryFeeds.length > 0 ? (
            <div className="tapok-card space-y-3 p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Sparkles
                    className="size-4 shrink-0 text-accent-text"
                    aria-hidden="true"
                  />
                  <h2
                    id="follow-communities-heading"
                    className="text-base font-semibold text-ink"
                  >
                    Follow communities
                  </h2>
                </div>
                <p className="text-sm leading-5 text-ink-muted">
                  Subscribe to all {directoryFeeds.length}{' '}
                  {directoryFeeds.length === 1 ? 'community' : 'communities'} in
                  Davao to keep a custom feed synced on your phone.
                </p>
              </div>
              <Button
                variant="primary"
                loading={followStarterPackMutation.isPending}
                onClick={() => void handleFollowStarterPack(directoryFeeds)}
                className="min-h-11 w-full"
              >
                Follow all Davao communities
              </Button>
            </div>
          ) : (
            <h2
              id="follow-communities-heading"
              className="text-base font-semibold text-ink"
            >
              Follow communities
            </h2>
          )}

          <CommunityDirectoryList
            feeds={directoryFeeds}
            followedFeedUrls={followedFeedUrls}
            pendingFeedUrl={pendingFollowUrl}
            isFollowingAll={followStarterPackMutation.isPending}
            loading={directoryQuery.isPending}
            error={directoryErrorMessage}
            errorSurface="card"
            onRetry={() => void directoryQuery.refetch()}
            retrying={directoryQuery.isFetching}
            onFollow={(entry) => void handleFollowSuggested(entry)}
          />

          <div className="pt-1">
            <Button
              variant="secondary"
              onClick={() => setAddLinkSheet({ open: true, initialUrl: null })}
              className="min-h-11 w-full"
            >
              <Link2 className="size-4" strokeWidth={2} aria-hidden="true" />
              <span>Add any link</span>
            </Button>
          </div>
        </section>
      ) : (
        <div className="mx-auto w-full md:max-w-[760px]">
          {showFollowingDemoNotice ? (
            <div className="px-4 pt-4 md:px-6">
              <DemoDataNotice kind="events" />
            </div>
          ) : null}
          {(() => {
            switch (viewState.kind) {
              case 'timeline':
                return (
                  <div>
                    <section
                      id="following-upcoming"
                      aria-label="Upcoming events"
                      style={{ scrollMarginTop: sectionScrollMarginTop }}
                    >
                      {activeGroups.length > 0 ? (
                        activeGroups.map((group) => (
                          <section
                            key={group.id}
                            aria-labelledby={`group-${group.id}`}
                          >
                            <h2
                              id={`group-${group.id}`}
                              aria-label={[
                                group.primaryHeading,
                                group.secondaryHeading,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                              className="flex items-baseline gap-2 px-4 pb-2 pt-4 md:px-6"
                            >
                              <span
                                className={cn(
                                  'text-[15px] font-bold',
                                  group.isToday ? 'text-coral-text' : 'text-ink',
                                )}
                              >
                                {group.primaryHeading}
                              </span>
                              {group.secondaryHeading ? (
                                <span className="text-sm font-normal text-ink-muted">
                                  {group.secondaryHeading}
                                </span>
                              ) : null}
                            </h2>

                            <div className="space-y-3 px-4 md:px-6">
                              {group.items.map((entry) => {
                                const idx = activeCardIndex;
                                activeCardIndex += 1;
                                return renderAnnouncementRow(entry, {
                                  staggerIndex: idx,
                                });
                              })}
                            </div>
                          </section>
                        ))
                      ) : (
                        <StateCard
                          tone="mango"
                          icon={<CalendarDays className="size-5" />}
                          title={
                            viewState.upcomingFilteredEmpty
                              ? 'Nothing upcoming fits these filters'
                              : 'The calendar is quiet for now'
                          }
                          description={
                            viewState.upcomingFilteredEmpty
                              ? 'Clear a filter to see upcoming meetups, or look through past events below.'
                              : activeView === 'discover'
                                ? 'Follow local Davao communities to catch upcoming meetups when organizers post them, or look through past events below.'
                                : 'Follow more Davao communities to fill out your calendar, or look through past events below.'
                          }
                          action={
                            viewState.upcomingFilteredEmpty ? (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={handleClearFilters}
                                className="min-h-10"
                              >
                                Clear filters
                              </Button>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => setBrowseOpen(true)}
                                className="min-h-10"
                              >
                                Browse communities
                              </Button>
                            )
                          }
                          secondaryAction={
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => jumpToSection('past')}
                              className="min-h-10"
                            >
                              View past events
                            </Button>
                          }
                          className="mx-4 mt-5 md:mx-6"
                        />
                      )}
                    </section>

                    {viewState.pastCount > 0 ? (
                      <section
                        id="following-past"
                        aria-labelledby="following-past-heading"
                        style={{ scrollMarginTop: sectionScrollMarginTop }}
                      >
                        <h2
                          id="following-past-heading"
                          aria-label={`Past · ${viewState.pastCount} ${
                            viewState.pastCount === 1 ? 'event' : 'events'
                          }`}
                          className="flex items-baseline gap-2 px-4 pb-2 pt-6 md:px-6"
                        >
                          <span className="text-[15px] font-bold text-ink">
                            Past
                          </span>
                          <span className="text-sm font-normal text-ink-muted">
                            {viewState.pastCount}{' '}
                            {viewState.pastCount === 1 ? 'event' : 'events'}
                          </span>
                        </h2>
                        <div className="space-y-3 px-4 md:px-6">
                          {visiblePastItems.map((entry, idx) =>
                            renderAnnouncementRow(entry, {
                              staggerIndex: idx,
                              isPast: true,
                            }),
                          )}
                          {remainingPastCount > 0 ? (
                            <div ref={pastSentinelRef} aria-hidden="true">
                              <Skeleton className="h-24 rounded-2xl" />
                            </div>
                          ) : null}
                        </div>
                      </section>
                    ) : null}
                  </div>
                );
              case 'filtered_empty':
                return (
                  <StateCard
                    tone="accent"
                    icon={<SlidersHorizontal className="size-5" />}
                    title="No events match these filters."
                    description="Try removing a filter or checking another community."
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleClearFilters}
                        className="min-h-10"
                      >
                        Clear filters
                      </Button>
                    }
                    className="mx-4 mt-5 md:mx-6"
                  />
                );
              case 'feed_empty':
                return (
                  <StateCard
                    tone="mango"
                    icon={<CalendarDays className="size-5" />}
                    title="No published events yet."
                    description="When local organizers post upcoming meetups, they will appear here."
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setBrowseOpen(true)}
                        className="min-h-10"
                      >
                        Browse communities
                      </Button>
                    }
                    className="mx-4 mt-5 md:mx-6"
                  />
                );
              case 'warnings_only':
                if (activeView === 'discover' && discoverFailedFeeds.length > 0) {
                  return (
                    <StateCard
                      surface="card"
                      tone="warning"
                      role="alert"
                      icon={<AlertCircle className="size-5" />}
                      title="Could not load events from Davao feeds"
                      description={discoverFailedFeeds
                        .map((feed) => feed.title)
                        .join(', ')}
                      action={
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={discoverQuery.isFetching}
                          onClick={() => void discoverQuery.refetch()}
                          className="min-h-10"
                        >
                          Retry
                        </Button>
                      }
                      className="mx-4 mt-5 md:mx-6"
                    />
                  );
                }
                return null;
              case 'loading':
              case 'onboarding':
                return null;
            }
          })()}

          {activeView === 'discover' &&
          discoverData &&
          discoverData.events.length > 0 &&
          discoverFailedFeeds.length > 0 &&
          dismissedPartialNoticeKey !== partialNoticeKey ? (
            <div className="px-4 pt-4 md:px-6">
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink-muted"
              >
                <span className="min-w-0 flex-1 truncate">
                  Some feeds could not be reached:{' '}
                  {discoverFailedFeeds.map((feed) => feed.title).join(', ')}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void discoverQuery.refetch()}
                    className="cursor-pointer rounded px-2 py-1 font-semibold text-accent-text hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    aria-label="Dismiss feed notice"
                    onClick={() => setDismissedPartialNoticeKey(partialNoticeKey)}
                    className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-ink-subtle hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {activeView === 'following' &&
          (feedErrors.length > 0 || warnings.length > 0) ? (
            <div className="space-y-3 px-4 py-4 md:px-6">
              {feedErrors.map((err) => (
                <StateCard
                  key={err.feedId}
                  surface="card"
                  tone="danger"
                  role="alert"
                  icon={<AlertCircle className="size-5" />}
                  title={`${err.title}: could not refresh feed`}
                  description={err.error}
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={refreshingFeedIds.has(err.feedId)}
                      onClick={() =>
                        refreshFeedMutation.mutate({
                          feedId: err.feedId,
                          force: true,
                        })
                      }
                      className="min-h-10"
                    >
                      Retry
                    </Button>
                  }
                />
              ))}
              {warnings.map(({ key, item, state }) => {
                if (state.kind === 'id_mismatch') {
                  return (
                    <Notice
                      key={key}
                      tone="warning"
                      title={`${item.entry.title}: entry ID mismatch`}
                    >
                      {state.error} This entry cannot be attached to this feed
                      until the publisher fixes the ID.
                    </Notice>
                  );
                }
                if (state.kind === 'ambiguous_links') {
                  return (
                    <Notice
                      key={key}
                      tone="warning"
                      title={`${item.entry.title}: ambiguous event links`}
                    >
                      {state.error}
                    </Notice>
                  );
                }
                if (state.kind === 'resolve_error') {
                  return (
                    <Notice
                      key={key}
                      tone="warning"
                      title={`${item.entry.title}: could not load event document`}
                    >
                      {state.error}
                    </Notice>
                  );
                }
                return null;
              })}
            </div>
          ) : null}
        </div>
      )}

      <BrowseFeedsSheet
        open={browseOpen}
        onOpenChange={setBrowseOpen}
        feeds={directoryFeeds}
        followedFeedUrls={followedFeedUrls}
        pendingFeedUrl={pendingFollowUrl}
        loading={directoryQuery.isPending}
        error={directoryErrorMessage}
        onRetry={() => void directoryQuery.refetch()}
        retrying={directoryQuery.isFetching}
        onFollow={(entry) => void handleFollowSuggested(entry)}
        onFollowAll={(entries) => void handleFollowStarterPack(entries)}
        isFollowingAll={followStarterPackMutation.isPending}
      />

      <AddLinkSheet
        open={addLinkSheet.open}
        onOpenChange={(open) => {
          if (!open) {
            setAddLinkSheet({ open: false });
            return;
          }
          setAddLinkSheet((previous) =>
            previous.open ? previous : { open: true, initialUrl: null },
          );
        }}
        from="following"
        initialUrl={inspectSheetUrl}
        onBrowseCommunities={() => {
          setAddLinkSheet({ open: false });
          setBrowseOpen(true);
        }}
      />
    </div>
  );
}
