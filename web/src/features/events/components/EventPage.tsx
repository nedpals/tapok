import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  AlertCircle,
  CalendarPlus,
  Copy,
  ExternalLink,
  Mail,
  MoreVertical,
  Phone,
  RefreshCw,
  Share2,
  Ticket,
  Trash2,
} from 'lucide-react';
import {
  findDiscoverEventPreview,
  findFeedEntryPreview,
  findSavedEventRecord,
  readCachedDiscoverResponse,
  readerKeys,
  useAcknowledgeChangesMutation,
  useEventPreviewQuery,
  useReader,
  useReaderSnapshot,
  useRefreshEventMutation,
  useRefreshingEventIds,
  useResolveConflictMutation,
} from '@/features/reader';
import type { DiscoverResponse } from '@shared/contracts';
import { isDemoEventRecord } from '@shared/demo';
import type { DirectoryManifestV1 } from '@/lib/suggestedFeeds';
import { useAmbientColor } from '@/lib/ambientColor';
import {
  copyTextToClipboard,
  downloadTextFile,
  formatAvailabilityLabel,
  formatRelativeTime,
  formatShortDate,
  formatTrustSummary,
  getSafeHost,
  isSafeHttpUrl,
} from '@/lib/format';
import { useIsDesktop } from '@/lib/useIsDesktop';
import {
  Badge,
  Button,
  ButtonLink,
  Disclosure,
  Menu,
  MenuContent,
  MenuItem,
  MenuLinkItem,
  MenuSeparator,
  MenuTrigger,
  Notice,
  OfflineBadge,
  StateCard,
  SubpageHeader,
  cn,
  useToastManager,
} from '@/ui';
import {
  buildDirectionsUrl,
  buildEventDisplayModel,
  buildPreviewDisplayModel,
  formatCountdownLabel,
  formatDateRange,
  formatInstantLabel,
  formatTicketPrice,
  formatViewerLocalTime,
} from '../display';
import {
  buildHostProfiles,
  deriveEventViewState,
  type HostMonogramTone,
} from '../eventViewState';
import { deriveSourceAttribution } from '../sourceAttribution';
import { useRemoveSavedEvent } from '../useRemoveSavedEvent';
import { useSavePreviewEvent } from '../useSavePreviewEvent';
import { ConflictPanel } from './ConflictPanel';
import { EventCoverHero } from './EventCoverHero';
import { EventPageSkeleton } from './EventPageSkeleton';
import { EventScheduleCard } from './EventScheduleCard';
import {
  EventBookmarkToggle,
  EventSaveButton,
} from './EventSaveControls';
import {
  DisclosedProvenanceSection,
  ProvenanceDisclosure,
  ProvenanceMetadataGrid,
} from './ProvenanceDisclosure';
import { ShareEventSheet } from './ShareEventSheet';

export interface EventPageProps {
  eventId: string | null;
  eventUrl: string | null;
  from: 'following' | 'saved';
  feedId: string | null;
  isDemo?: boolean;
  onNavigateBack: () => void;
  onSaved: (savedEventId: string) => void;
  onRemoved: () => void;
}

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

const HOST_MONOGRAM_TONE_CLASSES: Record<HostMonogramTone, string> = {
  accent: 'border-accent-border bg-accent-soft text-accent-text',
  coral: 'border-coral-border bg-coral-soft text-coral-text',
  mango: 'border-mango-border bg-mango-soft text-mango-text',
  positive: 'border-positive-border bg-positive-soft text-positive-text',
};

export function EventPage({
  eventId,
  eventUrl,
  from,
  feedId,
  isDemo = false,
  onNavigateBack,
  onSaved,
  onRemoved,
}: EventPageProps) {
  const { isOnline, now } = useReader();
  const snapshot = useReaderSnapshot();
  const refreshingEventIds = useRefreshingEventIds();
  const { saveEventMutation, savePreviewEvent } = useSavePreviewEvent({
    onSaved,
  });
  const refreshEventMutation = useRefreshEventMutation();
  const acknowledgeMutation = useAcknowledgeChangesMutation();
  const resolveConflictMutation = useResolveConflictMutation();
  const toast = useToastManager();

  // Match saved record by ID first, or by documentUrl/suppliedUrl/id when arriving with ?url=.
  const savedRecord = useMemo(
    () => findSavedEventRecord(snapshot, eventId, eventUrl),
    [snapshot, eventId, eventUrl],
  );

  const queryClient = useQueryClient();

  // Synchronously resolve preview data from subscribed feeds or already-cached discover data
  // without triggering unrelated background fetches on shared /event?url=... visits.
  const feedPreview = useMemo(() => {
    if (savedRecord || !eventUrl) return null;
    const cachedDir = queryClient.getQueryData<DirectoryManifestV1>(
      readerKeys.directory(null),
    );
    const fromSubscribed = findFeedEntryPreview(
      snapshot,
      eventUrl,
      feedId,
      now.toISOString(),
      cachedDir?.feeds,
    );
    if (fromSubscribed) return fromSubscribed;
    const cachedDiscover =
      queryClient.getQueryData<DiscoverResponse>(readerKeys.discover()) ??
      readCachedDiscoverResponse();
    return findDiscoverEventPreview(cachedDiscover, eventUrl, feedId);
  }, [savedRecord, eventUrl, feedId, snapshot, now, queryClient]);

  // Read cached or loader-prefetched preview from React Query (or fetch on direct load).
  const previewQuery = useEventPreviewQuery(eventUrl, {
    enabled: !savedRecord && !feedPreview && Boolean(eventUrl),
  });

  const [alsoFollowFeed, setAlsoFollowFeed] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const isDesktop = useIsDesktop();

  const activePreview = feedPreview ?? previewQuery.data ?? null;
  const loadingPreview =
    !savedRecord && !feedPreview && Boolean(eventUrl) && previewQuery.isPending;
  const previewError = previewQuery.isError
    ? previewQuery.error.message || 'Unable to load this event right now.'
    : null;
  const saving = saveEventMutation.isPending;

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

  const { removeEventMutation, handleRemove } = useRemoveSavedEvent({
    record: savedRecord,
    sourceHost: displayModel?.sourceHost ?? '',
    removedTitle: 'Event removed',
    onRemoved,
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
    loadingPreview,
    previewError,
    hasEventUrl: Boolean(eventUrl),
  });

  const previousStartLabels = useMemo(() => {
    if (!displayModel) return [];
    const { event } = displayModel.record;
    if (!event.previous_starts_at || event.previous_starts_at.length === 0) return [];
    return event.previous_starts_at.map((stamp) =>
      formatDateRange({
        ...event,
        starts_at: stamp,
        ends_at: undefined,
        status: 'scheduled',
      }).primary,
    );
  }, [displayModel]);

  const backLabel = from === 'following' ? 'Discover' : 'My Events';

  // Loading state
  if (viewState.kind === 'loading') {
    return <EventPageSkeleton />;
  }

  // Error or missing state
  if (viewState.kind === 'error') {
    return (
      <div>
        <SubpageHeader backLabel={backLabel} onBack={onNavigateBack}>
          {!isOnline ? <OfflineBadge /> : null}
        </SubpageHeader>
        <div className="mx-auto w-full px-4 py-8 md:max-w-[760px] md:px-6">
          <StateCard
            surface="card"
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
                >
                  Retry
                </Button>
              ) : undefined
            }
          />
        </div>
      </div>
    );
  }

  const isSaved = viewState.mode === 'saved';
  const activeSavedRecord = viewState.mode === 'saved' ? viewState.record : null;
  const readyDisplayModel = viewState.displayModel;
  const {
    record,
    actionPolicy,
    pricing,
    dateDisplay,
    locationDisplay,
    descriptionParagraphs,
    statusNoteParagraphs,
    icsExport,
    unreadRevisions,
    isStale,
    isRemoved,
    isUnavailable,
    isPostponed,
    isCancelled,
    isRescheduled,
    sourceHost,
    timing,
    disclosedProvenance,
  } = readyDisplayModel;
  const { event, sourceBinding, feedProvenance, refreshState } = record;
  const sourceAttribution = deriveSourceAttribution(record);
  const countdown = formatCountdownLabel(event, timing, now);
  const isRefreshing = activeSavedRecord
    ? refreshingEventIds.has(activeSavedRecord.id)
    : false;

  const registrationUrl = isSafeHttpUrl(event.registration?.url)
    ? event.registration.url
    : null;
  const originalPageUrl = isSafeHttpUrl(sourceBinding.declaredEventUrl)
    ? sourceBinding.declaredEventUrl
    : null;
  const virtualUrl = isSafeHttpUrl(locationDisplay.virtual?.url)
    ? locationDisplay.virtual.url
    : null;
  const organizerUrl = isSafeHttpUrl(event.organizer.url)
    ? event.organizer.url
    : null;
  const hostProfiles = buildHostProfiles(event);
  const primaryHost = hostProfiles[0] ?? null;
  const organizerEmail = primaryHost?.email ?? null;
  const organizerPhone = primaryHost?.phone ?? null;
  const seriesUrl = isSafeHttpUrl(event.series?.url) ? event.series.url : null;
  const publisherUrl = isSafeHttpUrl(event.publisher?.url)
    ? event.publisher.url
    : null;
  const physicalVenueUrl =
    !locationDisplay.physical?.toBeAnnounced &&
    isSafeHttpUrl(event.location.physical?.url)
      ? event.location.physical.url
      : null;
  const safeSameAs = (event.same_as ?? []).filter((u) => isSafeHttpUrl(u));
  const viewerLocalTime = formatViewerLocalTime(event);
  const regOpensLabel = formatInstantLabel(
    event.registration?.opens_at,
    event.time_zone,
  );
  const regClosesLabel = formatInstantLabel(
    event.registration?.closes_at,
    event.time_zone,
  );
  const directionsUrl = buildDirectionsUrl(event.location.physical);

  const discoveredFeed = activePreview?.discoveredFeeds[0] ?? null;

  const handleCopyLink = async (url: string, label: string) => {
    const ok = await copyTextToClipboard(url);
    toast.add({
      title: ok ? `${label} copied` : `Could not copy ${label.toLowerCase()}`,
      type: ok ? 'success' : 'error',
    });
  };

  const handleShare = () => {
    setShareOpen(true);
  };

  const handleDownloadIcs = () => {
    if (!icsExport) return;
    downloadTextFile(
      icsExport.ics,
      icsExport.filename,
      'text/calendar;charset=utf-8',
    );
  };

  const handleSave = () => {
    void savePreviewEvent(activePreview, {
      alsoFollowFeedUrl:
        alsoFollowFeed && discoveredFeed ? discoveredFeed.url : null,
    });
  };

  const handleRefresh = () => {
    if (!savedRecord) return;
    const previousId = savedRecord.id;
    const previousTrustLabel = savedRecord.sourceBinding.trustLabel;
    refreshEventMutation.mutate(
      { eventId: previousId, force: true },
      {
        onSuccess: (refreshed) => {
          if (!refreshed) return;
          if (refreshed.id !== previousId) {
            onSaved(refreshed.id);
            toast.add({
              title: 'Switched to source-linked publisher',
              type: 'success',
            });
          } else if (
            previousTrustLabel !== 'source_linked' &&
            refreshed.sourceBinding.trustLabel === 'source_linked'
          ) {
            toast.add({
              title: 'Updated to source-linked publisher',
              type: 'success',
            });
          }
        },
      },
    );
  };

  const showActiveAction =
    actionPolicy.allowActivePrompts &&
    actionPolicy.action !== null &&
    registrationUrl !== null;

  const showCautiousAction =
    !showActiveAction &&
    actionPolicy.cautious &&
    actionPolicy.action !== null &&
    registrationUrl !== null;

  const showPrimaryActionLink = showActiveAction || showCautiousAction;

  const isEnded = readyDisplayModel.isEnded && !isCancelled && !isPostponed;
  const showDemoBadge = isDemo || isDemoEventRecord(record);
  const concludedPrimaryUrl = organizerUrl ?? originalPageUrl;
  const concludedPrimaryLabel = organizerUrl
    ? 'Visit organizer'
    : 'View original page';

  const showStickyCtaBar =
    !isEnded && (!isSaved || (showActiveAction && registrationUrl !== null));

  const previewTrust = !isSaved
    ? formatTrustSummary(
        sourceBinding.trustLabel,
        sourceBinding.declaredEventUrl,
        sourceBinding.documentUrl,
      )
    : null;

  return (
    <div className={cn(showStickyCtaBar && !isDesktop ? 'pb-24' : 'pb-6 md:pb-8')}>
      {/* Sticky top back bar (56px) */}
      <SubpageHeader backLabel={backLabel} onBack={onNavigateBack}>
        {!isOnline ? <OfflineBadge /> : null}

        <Button
          variant="secondary"
          size="icon"
          shape="pill"
          aria-label="Share event"
          onClick={handleShare}
        >
          <Share2
            className="size-[18px] text-ink"
            strokeWidth={2}
            aria-hidden="true"
          />
        </Button>

        {isSaved ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              shape="pill"
              loading={isRefreshing}
              onClick={handleRefresh}
            >
              {!isRefreshing ? (
                <RefreshCw
                  className="size-4 shrink-0 text-ink-muted"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              ) : null}
              <span>Refresh</span>
            </Button>
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    variant="secondary"
                    size="icon"
                    shape="pill"
                    aria-label="More actions"
                  />
                }
              >
                <MoreVertical
                  className="size-5 text-ink-muted"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
              </MenuTrigger>
              <MenuContent>
                {originalPageUrl ? (
                  <>
                    <MenuLinkItem
                      href={originalPageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink
                        className="size-4 text-ink-muted"
                        aria-hidden="true"
                      />
                      <span>Open original page</span>
                    </MenuLinkItem>
                    <MenuSeparator />
                  </>
                ) : null}
                <MenuItem variant="danger" onClick={() => void handleRemove()}>
                  <Trash2 className="size-4" aria-hidden="true" />
                  <span>Unsave event</span>
                </MenuItem>
              </MenuContent>
            </Menu>
          </>
        ) : null}
      </SubpageHeader>

      <article
        lang={event.language || undefined}
        className="relative overflow-x-clip py-5 md:py-6"
      >
        <div
          aria-hidden="true"
          style={
            {
              '--ambient-rgb': `${ambientRgb[0]} ${ambientRgb[1]} ${ambientRgb[2]}`,
            } as CSSProperties
          }
          className="tapok-ambient-glow pointer-events-none absolute inset-x-0 top-0 h-80 transition-opacity duration-300"
        />
        <div className="relative z-10 mx-auto w-full space-y-4 px-4 md:max-w-[760px] md:space-y-5 md:px-6">
        {/* 1. Urgent notices */}
        {activeSavedRecord && activeSavedRecord.conflict ? (
          <ConflictPanel
            record={activeSavedRecord}
            conflict={activeSavedRecord.conflict}
            pendingDecision={
              resolveConflictMutation.isPending
                ? (resolveConflictMutation.variables?.decision ?? null)
                : null
            }
            onResolve={async (decision) => {
              try {
                const candidateDocumentUrl =
                  activeSavedRecord.conflict?.candidateProvenance.documentUrl;
                const resolved = await resolveConflictMutation.mutateAsync({
                  eventId: activeSavedRecord.id,
                  decision,
                });
                const keptExistingSourceLinked =
                  decision === 'switch_source' &&
                  resolved !== null &&
                  candidateDocumentUrl !== undefined &&
                  resolved.sourceBinding.trustLabel === 'source_linked' &&
                  resolved.sourceBinding.documentUrl !== candidateDocumentUrl;
                if (
                  decision === 'switch_source' &&
                  resolved &&
                  resolved.id !== activeSavedRecord.id
                ) {
                  onSaved(resolved.id);
                }
                toast.add({
                  title:
                    decision === 'switch_source'
                      ? keptExistingSourceLinked
                        ? 'Kept existing source-linked listing'
                        : 'Switched to new source'
                      : 'Kept current source',
                  type: 'success',
                });
              } catch (error) {
                toast.add({
                  title:
                    error instanceof Error
                      ? error.message
                      : 'Could not resolve source conflict',
                  type: 'error',
                });
              }
            }}
          />
        ) : null}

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
            {statusNoteParagraphs.map((paragraph, idx) => (
              <p key={idx} className={idx > 0 ? 'mt-1.5' : undefined}>
                {paragraph}
              </p>
            ))}
            {previousStartLabels.length > 0 ? (
              <p className="mt-1.5">
                Previously scheduled for {previousStartLabels.join(', ')}.
              </p>
            ) : null}
            {!statusNoteParagraphs.length && previousStartLabels.length === 0 ? (
              <p>
                {isCancelled
                  ? 'This listing marks the event as cancelled.'
                  : isPostponed
                    ? 'This listing marks the event as postponed without a new date.'
                    : 'This listing marks the event as rescheduled.'}
              </p>
            ) : null}
          </Notice>
        ) : null}

        {isSaved && isRemoved ? (
          <Notice tone="danger" title="Listing removed">
            {activeSavedRecord?.conflict
              ? `Listing removed by ${sourceHost}. Removal does not mean the event was cancelled; review the candidate above or check the organizer's site to confirm.`
              : `Listing removed by ${sourceHost}. Removal does not mean the event was cancelled; check the organizer's site to confirm.`}
          </Notice>
        ) : isSaved && isUnavailable ? (
          <Notice
            tone="warning"
            title="Couldn't reach the source page"
            actions={
              <Button
                variant="secondary"
                size="sm"
                loading={isRefreshing}
                onClick={handleRefresh}
              >
                Retry
              </Button>
            }
          >
            {activeSavedRecord?.conflict
              ? `${sourceHost} returned 404, and discovery found a different source listed above. Showing your last saved copy.`
              : `${sourceHost} returned 404 and no updated event page could be found. Showing your last saved copy.`}
          </Notice>
        ) : null}

        {activeSavedRecord && unreadRevisions.length > 0 ? (
          <Notice
            tone="info"
            title="What changed"
            actions={
              <Button
                variant="secondary"
                size="sm"
                loading={acknowledgeMutation.isPending}
                onClick={() => acknowledgeMutation.mutate(activeSavedRecord.id)}
              >
                Dismiss
              </Button>
            }
          >
            <ul className="space-y-1">
              {unreadRevisions.flatMap((rev) =>
                rev.changeHighlights.length > 0
                  ? rev.changeHighlights.map((line, i) => (
                      <li key={`${rev.id}-${i}`} className="text-ink">
                        {line}
                      </li>
                    ))
                  : rev.changedFields.length > 0
                    ? [
                        <li key={rev.id} className="text-ink">
                          Updated fields: {rev.changedFields.join(', ')}.
                        </li>,
                      ]
                    : [],
              )}
            </ul>
          </Notice>
        ) : null}

        {isSaved && isStale && !isRemoved && !isUnavailable ? (
          <Notice
            tone="warning"
            title="Showing last saved copy"
            actions={
              <Button
                variant="secondary"
                size="sm"
                loading={isRefreshing}
                onClick={handleRefresh}
              >
                Retry
              </Button>
            }
          >
            Last checked {formatRelativeTime(refreshState.lastCheckedAt, now)}.
            Refresh failed
            {refreshState.lastError ? ` (${refreshState.lastError})` : ''}.
          </Notice>
        ) : null}

        {/* 2. Luma-style 2-column hero on desktop (260px poster + right details) */}
        <div className="space-y-4 md:grid md:grid-cols-[260px_minmax(0,1fr)] md:items-start md:gap-6 md:space-y-0">
          <EventCoverHero event={event} size="page" />

          <div className="min-w-0 space-y-4">
            {/* Title Block */}
            <div className="space-y-2">
              {isCancelled ||
              isPostponed ||
              isRescheduled ||
              readyDisplayModel.bucket === 'ongoing' ||
              isEnded ||
              showDemoBadge ? (
                <div className="flex flex-wrap items-center gap-2">
                  {isCancelled ? (
                    <Badge tone="danger">Cancelled</Badge>
                  ) : isPostponed ? (
                    <Badge tone="warning">Postponed</Badge>
                  ) : isRescheduled ? (
                    <>
                      <Badge tone="warning">Rescheduled</Badge>
                      {isEnded ? <Badge tone="neutral">Ended</Badge> : null}
                    </>
                  ) : readyDisplayModel.bucket === 'ongoing' ? (
                    <Badge tone="positive" dot>
                      Happening now
                    </Badge>
                  ) : isEnded ? (
                    <Badge tone="neutral">Ended</Badge>
                  ) : null}
                  {showDemoBadge ? <Badge tone="mango">Demo</Badge> : null}
                </div>
              ) : null}

              <h1 className="text-balance text-[1.625rem] font-extrabold leading-[1.18] tracking-[-0.025em] text-ink">
                {event.title}
              </h1>

              <p className="text-sm leading-5 text-ink-muted">
                Hosted by{' '}
                {organizerUrl ? (
                  <a
                    href={organizerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-accent underline transition-colors duration-150 hover:text-accent-hover"
                  >
                    {event.organizer.name}
                  </a>
                ) : (
                  <span className="font-medium text-ink">
                    {event.organizer.name}
                  </span>
                )}
              </p>

              {event.summary ? (
                <p className="text-[15px] leading-6 text-ink-muted">
                  {event.summary}
                </p>
              ) : null}
            </div>

            {/* When & Where floating white card */}
            <EventScheduleCard
              event={event}
              dateDisplay={dateDisplay}
              locationDisplay={locationDisplay}
              countdown={countdown}
              viewerLocalTime={viewerLocalTime}
              directionsUrl={directionsUrl}
              dateMuted={dateDisplay.dateStub.muted || isRemoved || isEnded}
              dateStrikethrough={isPostponed || isCancelled || isRemoved}
              physicalVenueUrl={physicalVenueUrl}
              virtualUrl={virtualUrl}
              showOfflineCopy={!isOnline}
              onCopyVirtualUrl={(url) => void handleCopyLink(url, 'Access link')}
            />

            {/* Inline desktop primary CTA + Compact Tactile Utility Row */}
            <section aria-label="Actions" className="space-y-2.5">
              {isEnded ? (
                <>
                  {concludedPrimaryUrl ? (
                    <>
                      <div className="flex items-center gap-2 pt-1">
                        <ButtonLink
                          href={concludedPrimaryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          variant="primary"
                          className="min-h-11 min-w-0 flex-1"
                        >
                          <span>{concludedPrimaryLabel}</span>
                          <ExternalLink
                            className="size-4 shrink-0"
                            aria-hidden="true"
                          />
                        </ButtonLink>
                        <EventBookmarkToggle
                          saved={isSaved}
                          pending={
                            isSaved ? removeEventMutation.isPending : saving
                          }
                          onSave={() => void handleSave()}
                          onUnsave={() => void handleRemove()}
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleShare}
                          className="min-h-11 min-w-0 flex-1"
                        >
                          <Share2
                            className="size-4 shrink-0 text-ink-muted"
                            aria-hidden="true"
                          />
                          <span>Share</span>
                        </Button>
                        {originalPageUrl &&
                        originalPageUrl !== concludedPrimaryUrl ? (
                          <ButtonLink
                            href={originalPageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            variant="secondary"
                            size="sm"
                            className="min-h-11 min-w-0 flex-1"
                          >
                            <span>Website</span>
                            <ExternalLink
                              className="size-4 shrink-0 text-ink-muted"
                              aria-hidden="true"
                            />
                          </ButtonLink>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleShare}
                        className="min-h-11 min-w-0 flex-1"
                      >
                        <Share2
                          className="size-4 shrink-0 text-ink-muted"
                          aria-hidden="true"
                        />
                        <span>Share</span>
                      </Button>
                      <EventBookmarkToggle
                        saved={isSaved}
                        pending={
                          isSaved ? removeEventMutation.isPending : saving
                        }
                        onSave={() => void handleSave()}
                        onUnsave={() => void handleRemove()}
                      />
                    </div>
                  )}

                  {!isSaved && discoveredFeed ? (
                    <label className="flex cursor-pointer items-start gap-2 pt-0.5 text-xs leading-5 text-ink-muted">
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
                </>
              ) : (
                <>
                  {isDesktop && showStickyCtaBar ? (
                    <div className="space-y-2 pt-1">
                      {!isSaved ? (
                        <EventSaveButton
                          loading={saving}
                          onClick={() => void handleSave()}
                          className="w-full"
                        />
                      ) : registrationUrl ? (
                        <div className="flex items-center gap-2">
                          <ButtonLink
                            href={registrationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            variant="primary"
                            className="min-h-11 min-w-0 flex-1"
                          >
                            <span>{actionPolicy.action?.label ?? 'Register'}</span>
                            <ExternalLink
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                          </ButtonLink>
                          <EventBookmarkToggle
                            saved
                            pending={removeEventMutation.isPending}
                            onSave={() => void handleSave()}
                            onUnsave={() => void handleRemove()}
                          />
                        </div>
                      ) : null}
                      {!isSaved && discoveredFeed ? (
                        <label className="flex cursor-pointer items-start gap-2 pt-0.5 text-xs leading-5 text-ink-muted">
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
                    </div>
                  ) : null}

                  <div className="flex items-center gap-2">
                    {icsExport ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label="Add to calendar (.ics)"
                        onClick={handleDownloadIcs}
                        className="min-h-11 min-w-0 flex-1"
                      >
                        <CalendarPlus
                          className="size-4 shrink-0 text-ink-muted"
                          aria-hidden="true"
                        />
                        <span>Calendar</span>
                      </Button>
                    ) : null}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleShare}
                      className="min-h-11 min-w-0 flex-1"
                    >
                      <Share2
                        className="size-4 shrink-0 text-ink-muted"
                        aria-hidden="true"
                      />
                      <span>Share</span>
                    </Button>
                    {originalPageUrl ? (
                      <ButtonLink
                        href={originalPageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        variant="secondary"
                        size="sm"
                        className="min-h-11 min-w-0 flex-1"
                      >
                        <span>Website</span>
                        <ExternalLink
                          className="size-4 shrink-0 text-ink-muted"
                          aria-hidden="true"
                        />
                      </ButtonLink>
                    ) : null}
                  </div>

                  {!isSaved ? (
                    <>
                      {!showStickyCtaBar ? (
                        <EventSaveButton
                          loading={saving}
                          onClick={() => void handleSave()}
                          className="w-full"
                        />
                      ) : null}

                      {discoveredFeed && !(isDesktop && showStickyCtaBar) ? (
                        <label className="flex cursor-pointer items-start gap-2 pt-0.5 text-xs leading-5 text-ink-muted">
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

                      {showPrimaryActionLink && registrationUrl ? (
                        <ButtonLink
                          href={registrationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          variant="secondary"
                          className="min-h-11 w-full"
                        >
                          <span>
                            {actionPolicy.action?.label ?? 'View registration'}
                          </span>
                          <ExternalLink
                            className="size-4"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        </ButtonLink>
                      ) : null}
                    </>
                  ) : (
                    <>
                      {event.registration?.required === false ? (
                        <p className="text-sm font-medium text-ink">
                          No registration required.
                        </p>
                      ) : null}

                      {event.registration?.status === 'closed' ? (
                        <p className="text-sm font-medium text-ink-muted">
                          Registration closed.
                        </p>
                      ) : event.registration?.status === 'not_yet_open' ? (
                        <p className="text-sm font-medium text-ink-muted">
                          Registration not yet open.
                        </p>
                      ) : null}

                      {event.registration?.instructions ? (
                        <p className="text-xs leading-5 text-ink-muted">
                          {event.registration.instructions}
                        </p>
                      ) : null}

                      {showCautiousAction ? (
                        <Notice tone="warning">
                          {isStale
                            ? 'This copy may be outdated. Check the organizer page to confirm registration is still open.'
                            : 'Check the organizer page to confirm current registration availability.'}
                        </Notice>
                      ) : null}

                      {!isOnline &&
                      registrationUrl &&
                      actionPolicy.displayState !== 'suppressed' ? (
                        <Notice
                          tone="warning"
                          actions={
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                void handleCopyLink(
                                  registrationUrl,
                                  'Registration link',
                                )
                              }
                            >
                              <Copy
                                className="size-4"
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                              <span>Copy link</span>
                            </Button>
                          }
                        >
                          You are offline. Copy the registration link to open once you
                          reconnect.
                        </Notice>
                      ) : null}

                      {showCautiousAction && registrationUrl ? (
                        <ButtonLink
                          href={registrationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          variant="secondary"
                          className="min-h-11 w-full"
                        >
                          <span>
                            {actionPolicy.action?.label ?? 'View registration'}
                          </span>
                          <ExternalLink
                            className="size-4"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        </ButtonLink>
                      ) : null}
                    </>
                  )}
                </>
              )}

              {!(
                (event.tickets && event.tickets.length > 0) ||
                pricing === 'free' ||
                pricing === 'paid' ||
                pricing === 'mixed'
              ) &&
              (regOpensLabel || regClosesLabel) ? (
                <div className="space-y-0.5 text-xs leading-5 text-ink-muted">
                  {regOpensLabel ? (
                    <p className="tabular">
                      Registration opens {regOpensLabel}
                    </p>
                  ) : null}
                  {regClosesLabel ? (
                    <p className="tabular">
                      Registration closes {regClosesLabel}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>
          </div>
        </div>

        {/* 6. About this event */}
        {descriptionParagraphs.length > 0 ? (
          <section
            aria-label="About this event"
            className="tapok-card space-y-3 p-4"
          >
            <h2 className="text-base font-semibold text-ink">
              About this event
            </h2>
            <div className="tapok-prose space-y-3.5 text-[15px] leading-7 text-ink">
              {descriptionParagraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          </section>
        ) : null}

        {/* 7. Tickets and admission */}
        {(event.tickets && event.tickets.length > 0) ||
        pricing === 'free' ||
        pricing === 'paid' ||
        pricing === 'mixed' ? (
          <section
            aria-label="Tickets and admission"
            className="tapok-card space-y-3 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Ticket
                  className="size-4 text-ink-subtle"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-ink">
                  Tickets and admission
                </h2>
              </div>
              <Badge tone={pricing === 'free' ? 'positive' : 'neutral'}>
                {getPricingLabel(pricing)}
              </Badge>
            </div>

            {regOpensLabel || regClosesLabel ? (
              <div className="space-y-0.5 text-xs leading-5 text-ink-muted">
                {regOpensLabel ? (
                  <p className="tabular">Registration opens {regOpensLabel}</p>
                ) : null}
                {regClosesLabel ? (
                  <p className="tabular">Registration closes {regClosesLabel}</p>
                ) : null}
              </div>
            ) : null}

            {event.tickets && event.tickets.length > 0 ? (
              <ul className="divide-y divide-line border-t border-line">
                {event.tickets.map((ticket, idx) => {
                  const availabilityLabel = formatAvailabilityLabel(
                    ticket.availability,
                  );
                  const ticketUrl = isSafeHttpUrl(ticket.url)
                    ? ticket.url
                    : null;
                  const isTierDimmed =
                    ticket.availability === 'sold_out' ||
                    ticket.availability === 'unavailable';
                  const suppressTicketLink =
                    actionPolicy.displayState === 'suppressed' || isTierDimmed;
                  const priceText = formatTicketPrice(ticket.price);
                  const salesStartLabel = formatInstantLabel(
                    ticket.sales_start,
                    event.time_zone,
                  );
                  const salesEndLabel = formatInstantLabel(
                    ticket.sales_end,
                    event.time_zone,
                  );

                  return (
                    <li
                      key={`${ticket.name}-${idx}`}
                      className={cn(
                        'space-y-1.5 py-3 text-sm last:pb-0',
                        isTierDimmed && 'opacity-75',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <p
                            className={cn(
                              'font-semibold leading-5 text-ink',
                              isTierDimmed && 'line-through',
                            )}
                          >
                            {ticket.name}
                          </p>
                          {availabilityLabel ? (
                            <div>
                              <Badge
                                tone={
                                  isTierDimmed
                                    ? 'danger'
                                    : ticket.availability === 'limited'
                                      ? 'warning'
                                      : 'neutral'
                                }
                              >
                                {availabilityLabel}
                              </Badge>
                            </div>
                          ) : null}
                        </div>
                        <span
                          className={cn(
                            'tabular shrink-0 text-[15px] font-bold leading-5',
                            priceText === 'Free'
                              ? 'text-positive-text'
                              : 'text-ink',
                          )}
                        >
                          {priceText}
                        </span>
                      </div>
                      {ticket.description ? (
                        <p className="text-xs leading-5 text-ink-muted">
                          {ticket.description}
                        </p>
                      ) : null}
                      {salesStartLabel || salesEndLabel ? (
                        <p className="tabular text-xs leading-5 text-ink-subtle">
                          {[
                            salesStartLabel
                              ? `Sales open ${salesStartLabel}`
                              : null,
                            salesEndLabel
                              ? `Sales end ${salesEndLabel}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      ) : null}
                      {ticket.seller || (ticketUrl && !suppressTicketLink) ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          {ticket.seller ? (
                            <p className="text-xs text-ink-subtle">
                              Seller: {ticket.seller.name}
                            </p>
                          ) : (
                            <span />
                          )}
                          {ticketUrl && !suppressTicketLink ? (
                            <ButtonLink
                              href={ticketUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              variant="secondary"
                              size="xs"
                              shape="pill"
                              className="hover:text-accent-text"
                            >
                              <span>Get ticket</span>
                              <ExternalLink
                                className="size-4"
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                            </ButtonLink>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>
        ) : null}

        {/* 8. Hosted by */}
        <section aria-label="Hosted by" className="tapok-card space-y-3.5 p-4">
          <h2 className="text-sm font-semibold text-ink">Hosted by</h2>

          <ul className="space-y-3">
            {hostProfiles.map((host, idx) => (
              <li
                key={`${host.role}-${host.name}-${idx}`}
                className="flex items-center gap-3"
              >
                <div
                  aria-hidden="true"
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-full border text-sm font-bold',
                    HOST_MONOGRAM_TONE_CLASSES[host.tone],
                  )}
                >
                  {host.initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold leading-5 text-ink">
                    {host.url ? (
                      <a
                        href={host.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-accent-text hover:underline"
                      >
                        {host.name}
                      </a>
                    ) : (
                      host.name
                    )}
                  </p>
                  <p className="truncate text-xs leading-4 text-ink-muted">
                    {host.role === 'organizer' ? 'Organizer' : 'Co-organizer'}
                    {host.domain ? ` · ${host.domain}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          {organizerEmail || organizerPhone ? (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {organizerEmail ? (
                <ButtonLink
                  href={`mailto:${organizerEmail}`}
                  variant="secondary"
                  size="xs"
                  shape="pill"
                  className="hover:text-accent-text"
                >
                  <Mail
                    className="size-4 text-ink-muted"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>{organizerEmail}</span>
                </ButtonLink>
              ) : null}
              {organizerPhone ? (
                <ButtonLink
                  href={`tel:${organizerPhone}`}
                  variant="secondary"
                  size="xs"
                  shape="pill"
                  className="hover:text-accent-text"
                >
                  <Phone
                    className="size-4 text-ink-muted"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>{organizerPhone}</span>
                </ButtonLink>
              ) : null}
            </div>
          ) : null}

          {sourceAttribution.kind !== 'direct_organizer' ? (
            <p className="border-t border-line pt-3 text-xs leading-5 text-ink-muted">
              {sourceAttribution.detailLine}
            </p>
          ) : sourceAttribution.publisherName ? (
            <p className="border-t border-line pt-3 text-xs leading-5 text-ink-muted">
              Published by{' '}
              {publisherUrl ? (
                <a
                  href={publisherUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent underline transition-colors duration-150 hover:text-accent-hover"
                >
                  {sourceAttribution.publisherName}
                </a>
              ) : (
                <span className="font-medium text-ink">
                  {sourceAttribution.publisherName}
                </span>
              )}
            </p>
          ) : null}
        </section>

        {/* 9. Details and tags */}
        {event.series?.title ||
        safeSameAs.length > 0 ||
        (event.tags && event.tags.length > 0) ? (
          <section
            aria-label="Details and tags"
            className="tapok-card space-y-3.5 p-4"
          >
            {event.series?.title ? (
              <p className="text-xs leading-5 text-ink-muted">
                Part of{' '}
                {seriesUrl ? (
                  <a
                    href={seriesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-accent underline transition-colors duration-150 hover:text-accent-hover"
                  >
                    {event.series.title}
                  </a>
                ) : (
                  <span className="font-medium text-ink">
                    {event.series.title}
                  </span>
                )}
              </p>
            ) : null}

            {safeSameAs.length > 0 ? (
              <div
                className={cn(
                  'space-y-2',
                  event.series?.title && 'border-t border-line pt-3',
                )}
              >
                <p className="text-xs font-medium text-ink-subtle">
                  Also listed on
                </p>
                <div className="flex flex-wrap gap-2">
                  {safeSameAs.map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-rail px-3 text-xs font-medium text-ink-muted transition-colors duration-150 hover:border-accent-border hover:bg-accent-soft hover:text-accent-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [@media(pointer:coarse)]:min-h-11"
                    >
                      <span>{getSafeHost(url)}</span>
                      <ExternalLink className="size-4" strokeWidth={2} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            ) : null}

            {event.tags && event.tags.length > 0 ? (
              <div
                className={cn(
                  'flex flex-wrap gap-2',
                  (event.series?.title || safeSameAs.length > 0) &&
                    'border-t border-line pt-3',
                )}
              >
                {event.tags.map((tag) => (
                  <Link
                    key={tag}
                    to="/"
                    search={{ tag }}
                    className="inline-flex min-h-10 items-center rounded-full border border-line bg-rail px-3 text-xs font-medium text-ink-muted transition-colors duration-150 hover:border-accent-border hover:bg-accent-soft hover:text-accent-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [@media(pointer:coarse)]:min-h-11"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* 9. Quiet two-clock freshness footer */}
        <p className="pt-1 text-xs leading-5 text-ink-subtle">
          Listing updated {formatShortDate(event.updated_at)} · Checked{' '}
          {formatRelativeTime(refreshState.lastCheckedAt, now)}
          {feedProvenance ? ` · Found via ${feedProvenance.feedTitle}` : ''}
        </p>

        {/* 10. Collapsed Source & provenance disclosure */}
        {activeSavedRecord ? (
          <ProvenanceDisclosure
            record={activeSavedRecord}
            disclosedProvenance={disclosedProvenance}
          />
        ) : previewTrust ? (
          <Disclosure
            title="Source & provenance"
            defaultOpen={false}
            className="border border-line bg-rail/60 px-3.5 py-1"
            triggerClassName="py-2.5 text-[13px] font-medium text-ink"
            panelClassName="pl-0 pr-0 pb-3.5 pt-2"
          >
            <div className="space-y-3 border-t border-line pt-3 text-[13px]">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      sourceBinding.trustLabel === 'source_linked'
                        ? 'positive'
                        : 'warning'
                    }
                  >
                    {previewTrust.heading}
                  </Badge>
                  <span className="text-xs text-ink-muted">
                    {previewTrust.detail}
                  </span>
                </div>
                {sourceBinding.relationshipWarnings.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5 text-xs text-warning">
                    {sourceBinding.relationshipWarnings.map((warning, idx) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <ProvenanceMetadataGrid record={record} />
              {disclosedProvenance ? (
                <DisclosedProvenanceSection
                  disclosed={disclosedProvenance}
                  publisherName={event.publisher?.name}
                />
              ) : null}
            </div>
          </Disclosure>
        ) : null}
        </div>
      </article>

      {/* Sticky bottom CTA bar on mobile only (inline in right column on desktop) */}
      {showStickyCtaBar && !isDesktop ? (
        <div className="fixed inset-x-0 bottom-0 z-30 pointer-events-none md:hidden">
          <div className="pointer-events-auto mx-auto w-full max-w-[460px] border-t border-line bg-canvas/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-sm sm:border-x">
            {!isSaved ? (
              <EventSaveButton
                loading={saving}
                onClick={() => void handleSave()}
                className="w-full"
              />
            ) : registrationUrl ? (
              <div className="flex items-center gap-2">
                <ButtonLink
                  href={registrationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="primary"
                  className="min-h-11 min-w-0 flex-1"
                >
                  <span>{actionPolicy.action?.label ?? 'Register'}</span>
                  <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                </ButtonLink>
                <EventBookmarkToggle
                  saved
                  pending={removeEventMutation.isPending}
                  onSave={() => void handleSave()}
                  onUnsave={() => void handleRemove()}
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <ShareEventSheet
        open={shareOpen}
        onOpenChange={setShareOpen}
        model={readyDisplayModel}
      />
    </div>
  );
}
