import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { hasDemoDataInSnapshot, isDemoEventRecord } from '@shared/demo';
import { AddLinkSheet } from '@/features/import';
import {
  DemoDataNotice,
  useAcknowledgeChangesMutation,
  useReader,
  useReaderSnapshot,
} from '@/features/reader';
import { hasConfiguredDirectoryUrl } from '@/lib/suggestedFeeds';
import { Button, Skeleton, StateCard, cn } from '@/ui';
import { groupAndSortEvents } from '../display';
import { deriveEventsHomeViewState } from '../eventsHomeViewState';
import { useTimelineScrollState } from '../useTimelineScrollState';
import { ListingRow } from './ListingRow';
import { NextUpBlock } from './NextUpBlock';
import { SectionJumpNav } from './SectionJumpNav';
import { UpdatesStrip } from './UpdatesStrip';

const PAST_PAGE_SIZE = 20;

export interface EventsHomeProps {
  onOpenSavedEvent: (eventId: string) => void;
  onNavigateFollowing: () => void;
}

export function EventsHome({
  onOpenSavedEvent,
  onNavigateFollowing,
}: EventsHomeProps) {
  const { now } = useReader();
  const snapshot = useReaderSnapshot();
  const acknowledgeMutation = useAcknowledgeChangesMutation();
  const [addLinkOpen, setAddLinkOpen] = useState(false);
  const [visiblePastCount, setVisiblePastCount] = useState(PAST_PAGE_SIZE);
  const pastSentinelRef = useRef<HTMLDivElement | null>(null);

  const demoSummary = useMemo(
    () => hasDemoDataInSnapshot(snapshot),
    [snapshot],
  );
  const showDemoNotice =
    demoSummary.demoEventCount > 0 &&
    (hasConfiguredDirectoryUrl() ||
      snapshot.events.some((event) => !isDemoEventRecord(event)));

  const groups = useMemo(
    () => groupAndSortEvents(snapshot.events, now),
    [snapshot.events, now],
  );

  const nextUpModel = groups.ongoing[0] ?? groups.upcoming[0] ?? null;
  const remainingOngoing =
    nextUpModel && groups.ongoing[0]?.record.id === nextUpModel.record.id
      ? groups.ongoing.slice(1)
      : groups.ongoing;
  const remainingUpcoming =
    nextUpModel &&
    remainingOngoing.length === groups.ongoing.length &&
    groups.upcoming[0]?.record.id === nextUpModel.record.id
      ? groups.upcoming.slice(1)
      : groups.upcoming;
  const hasPastCancelled = groups.pastCancelled.length > 0;
  const hasUpcomingSaved =
    nextUpModel !== null ||
    remainingOngoing.length > 0 ||
    remainingUpcoming.length > 0 ||
    groups.postponed.length > 0;
  const viewState = deriveEventsHomeViewState({
    loaded: snapshot.loaded,
    savedEventCount: snapshot.events.length,
    hasUpcomingEvents: hasUpcomingSaved,
    pastCount: groups.pastCancelled.length,
  });
  const visiblePastSaved = groups.pastCancelled.slice(0, visiblePastCount);
  const remainingPastSaved = Math.max(
    0,
    groups.pastCancelled.length - visiblePastSaved.length,
  );
  const showSectionJump =
    snapshot.loaded && snapshot.events.length > 0 && hasPastCancelled;

  const {
    activeSection,
    controlsStuck,
    stickyControlsRef,
    sectionScrollMarginTop,
    jumpToSection,
  } = useTimelineScrollState({
    enabled: snapshot.loaded && snapshot.events.length > 0,
    upcomingSectionId: 'my-events-upcoming',
    pastSectionId: 'my-events-past',
    controlsVisible: showSectionJump,
    layoutVersion: `${hasUpcomingSaved}:${groups.pastCancelled.length}:${visiblePastSaved.length}:${showSectionJump}`,
  });

  useEffect(() => {
    setVisiblePastCount(PAST_PAGE_SIZE);
  }, [groups.pastCancelled.length]);

  useEffect(() => {
    if (remainingPastSaved <= 0) return;
    const sentinel = pastSentinelRef.current;
    if (!sentinel) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisiblePastCount(groups.pastCancelled.length);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setVisiblePastCount((prev) =>
          Math.min(prev + PAST_PAGE_SIZE, groups.pastCancelled.length),
        );
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [remainingPastSaved, groups.pastCancelled.length, visiblePastCount]);

  const handleDismissAllUpdates = () => {
    const dismissableIds = groups.updatedModels
      .filter((m) => m.unreadRevisions.length > 0)
      .map((m) => m.record.id);
    if (dismissableIds.length === 0) return;
    acknowledgeMutation.mutate(dismissableIds);
  };

  if (viewState.kind === 'loading') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="mx-auto w-full space-y-6 pb-8 md:max-w-[760px]"
      >
        <span className="sr-only">Loading saved events</span>
        <div className="flex items-center justify-between gap-3 px-4 pt-5 md:px-6">
          <Skeleton className="h-8 w-36 rounded-lg" />
        </div>
        <div className="space-y-3 px-4 md:px-6">
          <Skeleton className="h-4 w-20 rounded" />
          <div className="tapok-card space-y-3 p-4">
            <div className="flex items-start gap-3.5">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-6 w-3/4 rounded" />
                <Skeleton className="h-4 w-1/2 rounded" />
              </div>
              <Skeleton className="size-20 shrink-0 rounded-xl" />
            </div>
            <Skeleton className="h-4 w-44 rounded" />
            <div className="border-t border-line/70 pt-3">
              <Skeleton className="h-10 w-full rounded-[10px]" />
            </div>
          </div>
          <div className="tapok-card space-y-3 p-4">
            <div className="flex items-start gap-3.5">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-24 rounded" />
                <Skeleton className="h-5 w-3/4 rounded" />
                <Skeleton className="h-4 w-2/3 rounded" />
              </div>
              <Skeleton className="size-20 shrink-0 rounded-xl" />
            </div>
            <div className="flex items-center justify-between border-t border-line/70 pt-2.5">
              <Skeleton className="h-4 w-36 rounded" />
              <Skeleton className="h-8 w-16 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (viewState.kind === 'empty') {
    return (
      <>
        <div className="mx-auto w-full px-4 pt-6 md:max-w-[760px] md:px-6">
          <StateCard
            titleAs="h1"
            tone="mango"
            icon={<CalendarDays className="size-6" />}
            title="Your saved schedule starts here"
            description="Save meetups from Discover to keep times, directions, and venue updates offline on your phone."
            action={
              <Button
                variant="primary"
                onClick={onNavigateFollowing}
                className="min-h-11"
              >
                Discover events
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
          />
        </div>

        <AddLinkSheet
          open={addLinkOpen}
          onOpenChange={setAddLinkOpen}
          from="saved"
        />
      </>
    );
  }

  return (
    <div className="pb-8">
      <div className="mx-auto w-full space-y-4 px-4 pb-4 pt-5 md:max-w-[760px] md:px-6">
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink">
          My Events
        </h1>
        {groups.updatedModels.length > 0 ? (
          <UpdatesStrip
            models={groups.updatedModels}
            onSelectEvent={onOpenSavedEvent}
            onDismissAll={handleDismissAllUpdates}
          />
        ) : null}
        {showDemoNotice ? <DemoDataNotice kind="events" /> : null}
      </div>

      {showSectionJump ? (
        <div
          ref={stickyControlsRef}
          className={cn(
            'sticky top-14 z-20 border-b border-line bg-ground/95 backdrop-blur-md transition-shadow duration-150',
            controlsStuck && 'shadow-[var(--shadow-card)]',
          )}
        >
          <div className="mx-auto w-full px-4 py-2.5 md:max-w-[760px] md:px-6">
            <SectionJumpNav
              activeSection={activeSection}
              onJump={jumpToSection}
              upcomingId="my-events-upcoming"
              pastId="my-events-past"
              pastCount={groups.pastCancelled.length}
              ariaLabel="Jump to saved events sections"
            />
          </div>
        </div>
      ) : null}

      <div className="mx-auto w-full space-y-6 pt-4 md:max-w-[760px]">
        <section
          id="my-events-upcoming"
          aria-label="Upcoming saved events"
          style={{ scrollMarginTop: sectionScrollMarginTop }}
          className="space-y-6"
        >
          {hasUpcomingSaved ? (
            <>
              {nextUpModel ? (
                <section
                  aria-labelledby="next-up-heading"
                  className="space-y-3 px-4 md:px-6"
                >
                  <h2
                    id="next-up-heading"
                    className="text-base font-semibold text-ink"
                  >
                    Next up
                  </h2>
                  <NextUpBlock
                    model={nextUpModel}
                    now={now}
                    isDemo={isDemoEventRecord(nextUpModel.record)}
                    onOpen={() => onOpenSavedEvent(nextUpModel.record.id)}
                  />
                </section>
              ) : null}

              {remainingOngoing.length > 0 ? (
                <section
                  aria-labelledby="ongoing-heading"
                  className="space-y-2.5 px-4 md:px-6"
                >
                  <h2
                    id="ongoing-heading"
                    className="text-base font-semibold text-ink"
                  >
                    Happening now
                  </h2>
                  <div className="space-y-3">
                    {remainingOngoing.map((model, idx) => (
                      <ListingRow
                        key={model.record.id}
                        model={model}
                        now={now}
                        isDemo={isDemoEventRecord(model.record)}
                        index={idx}
                        onOpen={() => onOpenSavedEvent(model.record.id)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {remainingUpcoming.length > 0 ? (
                <section
                  aria-labelledby="upcoming-heading"
                  className="space-y-2.5 px-4 md:px-6"
                >
                  <h2
                    id="upcoming-heading"
                    className="text-base font-semibold text-ink"
                  >
                    Upcoming
                  </h2>
                  <div className="space-y-3">
                    {remainingUpcoming.map((model, idx) => (
                      <ListingRow
                        key={model.record.id}
                        model={model}
                        now={now}
                        isDemo={isDemoEventRecord(model.record)}
                        index={idx}
                        onOpen={() => onOpenSavedEvent(model.record.id)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {groups.postponed.length > 0 ? (
                <section
                  aria-labelledby="postponed-heading"
                  className="space-y-2.5 px-4 md:px-6"
                >
                  <h2
                    id="postponed-heading"
                    className="text-base font-semibold text-ink"
                  >
                    Postponed
                  </h2>
                  <div className="space-y-3">
                    {groups.postponed.map((model, idx) => (
                      <ListingRow
                        key={model.record.id}
                        model={model}
                        now={now}
                        isDemo={isDemoEventRecord(model.record)}
                        index={idx}
                        onOpen={() => onOpenSavedEvent(model.record.id)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          ) : (
            <StateCard
              tone="mango"
              icon={<CalendarDays className="size-5" />}
              title="Nothing upcoming on your schedule right now"
              description="Past and cancelled events are waiting below, and new saves will show up here."
              action={
                hasPastCancelled ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => jumpToSection('past')}
                    className="min-h-10"
                  >
                    View past events
                  </Button>
                ) : undefined
              }
              className="mx-4 md:mx-6"
            />
          )}
        </section>

        {groups.pastCancelled.length > 0 ? (
          <section
            id="my-events-past"
            aria-labelledby="my-events-past-heading"
            style={{ scrollMarginTop: sectionScrollMarginTop }}
          >
            <h2
              id="my-events-past-heading"
              aria-label={`Past · ${groups.pastCancelled.length} ${
                groups.pastCancelled.length === 1 ? 'event' : 'events'
              }`}
              className="flex items-baseline gap-2 px-4 pb-2 md:px-6"
            >
              <span className="text-[15px] font-bold text-ink">Past</span>
              <span className="text-sm font-normal text-ink-muted">
                {groups.pastCancelled.length}{' '}
                {groups.pastCancelled.length === 1 ? 'event' : 'events'}
              </span>
            </h2>
            <div className="space-y-3 px-4 md:px-6">
              {visiblePastSaved.map((model, idx) => (
                <ListingRow
                  key={model.record.id}
                  model={model}
                  now={now}
                  isDemo={isDemoEventRecord(model.record)}
                  index={idx}
                  onOpen={() => onOpenSavedEvent(model.record.id)}
                />
              ))}
              {remainingPastSaved > 0 ? (
                <div ref={pastSentinelRef} aria-hidden="true">
                  <Skeleton className="h-24 rounded-2xl" />
                </div>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
