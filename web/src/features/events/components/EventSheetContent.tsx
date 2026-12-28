import { useMemo, useState, type CSSProperties } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, Share2 } from 'lucide-react';
import {
  findDiscoverEventPreview,
  findFeedEntryPreview,
  findSavedEventRecord,
  readCachedDiscoverResponse,
  readerKeys,
  useEventPreviewQuery,
  useReader,
  useReaderSnapshot,
  type CachedEventPreview,
} from '@/features/reader';
import type { DiscoverResponse } from '@shared/contracts';
import { isDemoEventRecord } from '@shared/demo';
import type { DirectoryManifestV1 } from '@/lib/suggestedFeeds';
import { useAmbientColor } from '@/lib/ambientColor';
import { isSafeHttpUrl } from '@/lib/format';
import {
  BackPill,
  Badge,
  Button,
  Notice,
  SheetFooter,
  Skeleton,
  StateCard,
  cn,
} from '@/ui';
import {
  buildDirectionsUrl,
  buildEventDisplayModel,
  buildPreviewDisplayModel,
  formatCountdownLabel,
  formatViewerLocalTime,
  splitPlainTextParagraphs,
} from '../display';
import { deriveEventViewState } from '../eventViewState';
import { useRemoveSavedEvent } from '../useRemoveSavedEvent';
import { useSavePreviewEvent } from '../useSavePreviewEvent';
import { EventCoverHero } from './EventCoverHero';
import { EventScheduleCard } from './EventScheduleCard';
import {
  EventBookmarkToggle,
  EventSaveButton,
} from './EventSaveControls';
import { ShareEventSheet } from './ShareEventSheet';

function getPricingLabel(kind: string): string {
  switch (kind) {
    case 'free':
      return 'Free';
    case 'paid':
      return 'Paid';
    case 'mixed':
      return 'Free and paid options';
    default:
      return 'Price not published';
  }
}

export interface EventSheetContentProps {
  /** 'preview' for listed/saved cards (default); 'inspect' for newly pasted URL previews. */
  variant?: 'preview' | 'inspect';
  eventId?: string | null;
  eventUrl?: string | null;
  feedId?: string | null;
  isDemo?: boolean;
  /** Optional pre-resolved preview data (used by InspectorSheet without waiting on queries). */
  preloadedPreview?: CachedEventPreview | null;
  /** Optional left-side back control (e.g., "Back" or "Back to feed" inside InspectorSheet). */
  backLabel?: string;
  onBack?: () => void;
  /** Expand into the full unmasked /event page. */
  onExpandFullPage: (target: {
    id?: string;
    url?: string;
    feedId?: string;
  }) => void;
  /** Called if the user unsaves a saved event while viewing it in the sheet. */
  onUnsaved?: () => void;
}

export function EventSheetContent({
  variant = 'preview',
  eventId = null,
  eventUrl = null,
  feedId = null,
  isDemo = false,
  preloadedPreview = null,
  backLabel,
  onBack,
  onExpandFullPage,
  onUnsaved,
}: EventSheetContentProps) {
  const { now } = useReader();
  const snapshot = useReaderSnapshot();
  const { saveEventMutation, savePreviewEvent } = useSavePreviewEvent({
    conflictDescription: 'Open full details to review the competing source.',
  });
  const [alsoFollowFeed, setAlsoFollowFeed] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);

  const effectiveEventId =
    eventId ?? preloadedPreview?.resolved.event.id ?? null;
  const effectiveEventUrl =
    eventUrl ?? preloadedPreview?.resolved.provenance.documentUrl ?? null;

  const savedRecord = useMemo(
    () => findSavedEventRecord(snapshot, effectiveEventId, effectiveEventUrl),
    [snapshot, effectiveEventId, effectiveEventUrl],
  );

  const queryClient = useQueryClient();

  const feedPreview = useMemo(() => {
    if (savedRecord || preloadedPreview || !effectiveEventUrl) return null;
    const cachedDir = queryClient.getQueryData<DirectoryManifestV1>(
      readerKeys.directory(null),
    );
    const fromSubscribed = findFeedEntryPreview(
      snapshot,
      effectiveEventUrl,
      feedId,
      now.toISOString(),
      cachedDir?.feeds,
    );
    if (fromSubscribed) return fromSubscribed;
    const cachedDiscover =
      queryClient.getQueryData<DiscoverResponse>(readerKeys.discover()) ??
      readCachedDiscoverResponse();
    return findDiscoverEventPreview(cachedDiscover, effectiveEventUrl, feedId);
  }, [
    savedRecord,
    preloadedPreview,
    effectiveEventUrl,
    feedId,
    snapshot,
    now,
    queryClient,
  ]);

  const previewQuery = useEventPreviewQuery(effectiveEventUrl, {
    enabled:
      !savedRecord &&
      !preloadedPreview &&
      !feedPreview &&
      Boolean(effectiveEventUrl),
  });

  const activePreview = preloadedPreview ?? feedPreview ?? previewQuery.data ?? null;

  const displayModel = useMemo(() => {
    if (savedRecord) return buildEventDisplayModel(savedRecord, now);
    if (activePreview) {
      return buildPreviewDisplayModel(
        activePreview.resolved,
        now,
        activePreview.feedProvenance ?? null,
      );
    }
    return null;
  }, [savedRecord, activePreview, now]);

  const { removeEventMutation, handleRemove: handleUnsave } =
    useRemoveSavedEvent({
      record: savedRecord,
      sourceHost: displayModel?.sourceHost ?? '',
      removedTitle: 'Removed from My Events',
      onRemoved: onUnsaved,
    });

  const { rgb: ambientRgb } = useAmbientColor(
    displayModel && isSafeHttpUrl(displayModel.record.event.image?.url)
      ? displayModel.record.event.image.url
      : null,
    displayModel
      ? displayModel.record.event.organizer.name || displayModel.record.event.title
      : '',
  );

  const viewState = deriveEventViewState({
    snapshotLoaded: snapshot.loaded,
    savedRecord,
    displayModel,
    loadingPreview:
      !savedRecord &&
      !preloadedPreview &&
      !feedPreview &&
      Boolean(effectiveEventUrl) &&
      previewQuery.isPending,
    previewError: previewQuery.isError
      ? previewQuery.error.message || 'Unable to load this event right now.'
      : null,
    hasEventUrl: Boolean(effectiveEventUrl),
  });

  if (viewState.kind === 'loading') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="space-y-4 pt-2"
      >
        <span className="sr-only">Loading event preview</span>
        <Skeleton className="mx-auto size-[180px] rounded-2xl" />
        <Skeleton className="h-7 w-3/4 rounded" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
    );
  }

  if (viewState.kind === 'error') {
    return (
      <div className="pt-2">
        {onBack && backLabel ? (
          <div className="mb-3">
            <BackPill onClick={onBack}>{backLabel}</BackPill>
          </div>
        ) : null}
        <StateCard
          surface="subtle"
          tone="warning"
          role="alert"
          icon={<AlertCircle className="size-5" aria-hidden="true" />}
          title="Event unavailable"
          description={viewState.message}
          action={
            viewState.canRetry ? (
              <Button
                variant="secondary"
                size="sm"
                loading={previewQuery.isFetching}
                onClick={() => void previewQuery.refetch()}
                className="min-h-10"
              >
                Retry
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const isSaved = viewState.mode === 'saved';
  const activeSavedRecord = viewState.mode === 'saved' ? viewState.record : null;
  const {
    record,
    dateDisplay,
    locationDisplay,
    pricing,
    isCancelled,
    isPostponed,
    isRescheduled,
    unreadRevisions,
    sourceHost,
    timing,
  } = viewState.displayModel;
  const { event, sourceBinding } = record;
  const isEnded = viewState.displayModel.isEnded && !isCancelled && !isPostponed;
  const showDemoBadge = isDemo || isDemoEventRecord(record);
  const countdown = formatCountdownLabel(event, timing, now);
  const viewerLocalTime = formatViewerLocalTime(event);
  const directionsUrl = buildDirectionsUrl(event.location.physical);
  const discoveredFeed = activePreview?.discoveredFeeds[0] ?? null;
  const summaryText =
    event.summary?.trim() ||
    splitPlainTextParagraphs(event.description)[0] ||
    null;

  const handleExpand = () => {
    if (activeSavedRecord) {
      onExpandFullPage({ id: activeSavedRecord.id });
      return;
    }
    onExpandFullPage({
      url: sourceBinding.documentUrl || effectiveEventUrl || undefined,
      feedId: feedId ?? activePreview?.feedProvenance?.feedId ?? undefined,
    });
  };

  const handleSave = () => {
    void savePreviewEvent(activePreview, {
      alsoFollowFeedUrl:
        alsoFollowFeed && discoveredFeed ? discoveredFeed.url : null,
    });
  };

  return (
    <>
      <div
        aria-hidden="true"
        style={
          {
            '--ambient-rgb': `${ambientRgb[0]} ${ambientRgb[1]} ${ambientRgb[2]}`,
          } as CSSProperties
        }
        className="tapok-ambient-glow pointer-events-none absolute inset-x-0 top-0 h-60 rounded-t-[16px] transition-opacity duration-300"
      />
      <div className="relative z-10 space-y-4">
      {/* Top sheet bar: only shown when navigating back inside AddLinkSheet */}
      {onBack && backLabel ? (
        <div className="flex items-center gap-2 pr-10">
          <BackPill compact onClick={onBack}>
            {backLabel}
          </BackPill>
        </div>
      ) : null}

      {/* Urgent banners */}
      {isCancelled || isPostponed || isRescheduled ? (
        <Notice
          tone={isCancelled ? 'danger' : 'warning'}
          title={
            isCancelled
              ? 'Cancelled'
              : isPostponed
                ? 'Postponed'
                : 'Rescheduled'
          }
        >
          {event.status_note ||
            (isCancelled
              ? 'This listing marks the event as cancelled.'
              : isPostponed
                ? 'This listing marks the event as postponed.'
                : 'This listing marks the event as rescheduled.')}
        </Notice>
      ) : null}

      {activeSavedRecord?.conflict ? (
        <Notice tone="warning" title="Source conflict">
          Another source was found for this event. Open full details to compare
          before switching.
        </Notice>
      ) : null}

      {isSaved && viewState.freshness === 'removed_410' ? (
        <Notice tone="danger" title="Listing removed">
          Removed by {sourceHost}. Open full details.
        </Notice>
      ) : isSaved && unreadRevisions.length > 0 ? (
        <Notice tone="info" title="Listing updated">
          {unreadRevisions[0]?.changeHighlights[0] ||
            'Open full details to see what changed.'}
        </Notice>
      ) : null}

      {/* Centered 1:1 cover hero (180px) */}
      <EventCoverHero event={event} size="sheet" />

      {/* Title + host + pricing */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          {isEnded || showDemoBadge || pricing !== 'unpublished' || isSaved ? (
            <div className="flex flex-wrap items-center gap-2">
              {isEnded ? (
                <Badge tone="neutral">Ended</Badge>
              ) : pricing !== 'unpublished' ? (
                <Badge tone={pricing === 'free' ? 'positive' : 'neutral'}>
                  {getPricingLabel(pricing)}
                </Badge>
              ) : null}
              {isSaved ? <Badge tone="positive">Saved</Badge> : null}
              {showDemoBadge ? <Badge tone="mango">Demo</Badge> : null}
            </div>
          ) : null}
          <h2
            className={cn(
              'text-xl font-bold leading-snug tracking-[-0.02em] text-ink',
              isCancelled && 'line-through decoration-danger/70',
            )}
          >
            {event.title}
          </h2>
          <p className="text-sm text-ink-muted">
            Hosted by <span className="font-medium text-ink">{event.organizer.name}</span>
          </p>
        </div>
        <Button
          variant="secondary"
          size="icon"
          shape="pill"
          aria-label="Share event"
          title="Share event"
          onClick={() => setShareOpen(true)}
          className="mt-0.5 shrink-0 text-ink hover:text-ink"
        >
          <Share2 className="size-[18px]" strokeWidth={2} aria-hidden="true" />
        </Button>
      </div>

      {/* Compact When & Where panel */}
      <EventScheduleCard
        event={event}
        dateDisplay={dateDisplay}
        locationDisplay={locationDisplay}
        countdown={countdown}
        viewerLocalTime={viewerLocalTime}
        directionsUrl={directionsUrl}
        detail="compact"
        dateMuted={
          dateDisplay.dateStub.muted ||
          isEnded ||
          viewState.freshness === 'removed_410'
        }
        dateStrikethrough={
          isPostponed ||
          isCancelled ||
          viewState.freshness === 'removed_410'
        }
      />

      {/* Summary excerpt */}
      {summaryText ? (
        <p className="line-clamp-3 text-sm leading-6 text-ink-muted">
          {summaryText}
        </p>
      ) : null}

      {/* Optional follow discovered feed checkbox on unsaved URL previews */}
      {!isSaved && discoveredFeed ? (
        <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-line bg-ground px-3 py-2.5 text-xs leading-5 text-ink-muted">
          <input
            type="checkbox"
            checked={alsoFollowFeed}
            onChange={(e) => setAlsoFollowFeed(e.target.checked)}
            className="mt-0.5 size-4 rounded border-line accent-accent"
          />
          <span>
            Also follow {discoveredFeed.title || discoveredFeed.url}
          </span>
        </label>
      ) : null}

      {/* Sticky footer CTA row */}
      <SheetFooter>
        {variant === 'inspect' && !isSaved && !isEnded ? (
          <div className="flex items-center gap-2">
            <EventSaveButton
              loading={saveEventMutation.isPending}
              onClick={() => void handleSave()}
              className="min-w-0 flex-1"
            />
            <Button
              variant="secondary"
              onClick={handleExpand}
              className="min-h-11 shrink-0"
            >
              <span>Full details</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              onClick={handleExpand}
              className="min-h-11 min-w-0 flex-1"
            >
              <span>Full details</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Button>
            <EventBookmarkToggle
              saved={isSaved}
              pending={
                isSaved
                  ? removeEventMutation.isPending
                  : saveEventMutation.isPending
              }
              onSave={() => void handleSave()}
              onUnsave={() => void handleUnsave()}
            />
          </div>
        )}
      </SheetFooter>
      <ShareEventSheet
        open={shareOpen}
        onOpenChange={setShareOpen}
        model={viewState.displayModel}
      />
      </div>
    </>
  );
}
