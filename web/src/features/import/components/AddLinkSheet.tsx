import { useCallback, useEffect, useReducer, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ParsedAtomFeed } from '@shared/contracts';
import {
  AlertCircle,
  CalendarDays,
  Check,
  Link2Off,
  Loader2,
} from 'lucide-react';
import { EventSheetContent } from '@/features/events/components/EventSheetContent';
import { ListingRow } from '@/features/events/components/ListingRow';
import {
  seedEventPreviewCache,
  useInspectUrlMutation,
  useReaderSnapshot,
  useSubscribeFeedMutation,
} from '@/features/reader';
import { formatShortDate, isSafeHttpUrl } from '@/lib/format';
import {
  BackPill,
  Button,
  Notice,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StateCard,
  useToastManager,
} from '@/ui';
import type { AddUrlDialogFeedPreview } from '../addUrlState';
import { formatFeedEntrySummary } from '../formatFeedEntrySummary';
import {
  createInitialInspectorState,
  inspectorReducer,
  normalizeInspectUrl,
} from '../inspectorMachine';
import { copyOrganizerNote } from '../organizerNote';
import { FeedSummary } from './FeedSummary';
import { LinkInputForm } from './LinkInputForm';

const INPUT_ID = 'tapok-add-link-sheet-input';
const MAX_VISIBLE_FEED_ENTRIES = 25;

function formatCaptionUrl(url: string): string {
  return url.replace(/^https?:\/\/(?:www\.)?/i, '');
}

export interface AddLinkSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigated?: () => void;
  from: 'following' | 'saved';
  initialUrl?: string | null;
  onSubscribedFeed?: (feedId: string) => void;
  onBrowseCommunities?: () => void;
}

export function AddLinkSheet({
  open,
  onOpenChange,
  onNavigated,
  from,
  initialUrl,
  onSubscribedFeed,
  onBrowseCommunities,
}: AddLinkSheetProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const snapshot = useReaderSnapshot();
  const inspectMutation = useInspectUrlMutation();
  const subscribeFeedMutation = useSubscribeFeedMutation();
  const toast = useToastManager();

  const [state, dispatch] = useReducer(
    inspectorReducer,
    '',
    createInitialInspectorState,
  );

  const activeSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const wasOpenRef = useRef(false);
  const lastInitialUrlRef = useRef<string | null>(null);

  const {
    mutateAsync: inspectUrlAsync,
    reset: resetInspectMutation,
  } = inspectMutation;
  const {
    mutateAsync: subscribeFeedAsync,
    reset: resetSubscribeMutation,
  } = subscribeFeedMutation;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeSeqRef.current += 1;
    };
  }, []);

  const runInspect = useCallback(
    async (
      rawUrl: string,
      returnFeed: AddUrlDialogFeedPreview | null = null,
    ) => {
      const normalized = normalizeInspectUrl(rawUrl);
      resetSubscribeMutation();

      if (!normalized) {
        activeSeqRef.current += 1;
        resetInspectMutation();
        dispatch({
          type: 'validation_error',
          message: 'Paste an event page, .openajang.json, or feed URL.',
        });
        return;
      }

      dispatch({
        type: 'start_inspect',
        url: normalized,
        returnFeed,
      });
      const seq = ++activeSeqRef.current;

      try {
        const response = await inspectUrlAsync(normalized);
        if (!mountedRef.current || activeSeqRef.current !== seq) return;
        dispatch({ type: 'inspect_succeeded', response });
      } catch (error) {
        if (!mountedRef.current || activeSeqRef.current !== seq) return;
        dispatch({
          type: 'inspect_failed',
          message:
            error instanceof Error && error.message
              ? error.message
              : 'Unable to look up that link.',
        });
      }
    },
    [inspectUrlAsync, resetInspectMutation, resetSubscribeMutation],
  );

  useEffect(() => {
    if (open) {
      const trimmedInitial = initialUrl?.trim() ?? '';
      const justOpened = !wasOpenRef.current;
      wasOpenRef.current = true;

      if (justOpened) {
        resetSubscribeMutation();
        if (trimmedInitial) {
          lastInitialUrlRef.current = trimmedInitial;
          const normalized = normalizeInspectUrl(trimmedInitial);
          dispatch({ type: 'reset', urlInput: normalized });
          void runInspect(normalized, null);
        } else {
          lastInitialUrlRef.current = null;
          activeSeqRef.current += 1;
          resetInspectMutation();
          dispatch({ type: 'reset' });
        }
      } else if (
        trimmedInitial &&
        trimmedInitial !== lastInitialUrlRef.current
      ) {
        lastInitialUrlRef.current = trimmedInitial;
        const normalized = normalizeInspectUrl(trimmedInitial);
        dispatch({ type: 'reset', urlInput: normalized });
        void runInspect(normalized, null);
      }
      return;
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      lastInitialUrlRef.current = null;
      activeSeqRef.current += 1;
      resetInspectMutation();
      resetSubscribeMutation();
      dispatch({ type: 'reset' });
    }
  }, [
    open,
    initialUrl,
    resetInspectMutation,
    resetSubscribeMutation,
    runInspect,
  ]);

  const closeAfterNavigation = () => {
    if (onNavigated) {
      onNavigated();
    } else {
      onOpenChange(false);
    }
  };

  const handleBack = () => {
    activeSeqRef.current += 1;
    resetSubscribeMutation();
    dispatch({ type: 'back' });
  };

  const handleCopyOrganizerNote = async () => {
    const copied = await copyOrganizerNote();
    if (!mountedRef.current) return;
    toast.add({
      title: copied ? 'Organizer note copied' : 'Could not copy note',
      type: copied ? 'success' : 'error',
    });
  };

  const handleFollowFeed = async (feed: ParsedAtomFeed) => {
    const seq = activeSeqRef.current;
    try {
      const subscribed = await subscribeFeedAsync(feed);
      if (!mountedRef.current) return;
      toast.add({
        title: `Following ${subscribed.title}`,
        type: 'success',
      });
      onSubscribedFeed?.(subscribed.feedId);
      if (activeSeqRef.current !== seq) return;
      closeAfterNavigation();
      void navigate({
        to: '/',
        replace: from === 'following',
        search: {},
      });
    } catch {
      // Error state is rendered from subscribeFeedMutation.error.
    }
  };

  const renderBackPill = (label: string) => (
    <div className="flex items-center gap-2 pr-10">
      <BackPill compact onClick={handleBack}>
        {label}
      </BackPill>
    </div>
  );

  const renderBody = () => {
    switch (state.kind) {
      case 'input':
        return (
          <>
            <SheetHeader>
              <SheetTitle>Add link</SheetTitle>
              <SheetDescription>
                Paste an event page, .openajang.json link, or community feed.
              </SheetDescription>
            </SheetHeader>

            <LinkInputForm
              id={INPUT_ID}
              value={state.urlInput}
              onChange={(value) => dispatch({ type: 'set_input', value })}
              onSubmit={() => void runInspect(state.urlInput, null)}
              placeholder="Paste an event page or community link..."
              autoFocus
              errorMessage={state.validationError}
              className="mt-4"
            />
          </>
        );

      case 'inspecting':
        return (
          <div className="space-y-4">
            <SheetTitle className="sr-only">Link lookup</SheetTitle>
            {renderBackPill(state.returnFeed ? 'Back to feed' : 'Back')}

            <div
              aria-label="Inspecting link"
              role="status"
              className="flex flex-col items-center justify-center space-y-3 rounded-2xl border border-line bg-ground px-5 py-10 text-center"
            >
              <div className="flex size-12 items-center justify-center rounded-2xl border border-accent-border bg-accent-soft text-accent-text">
                <Loader2
                  className="size-5 animate-spin"
                  aria-hidden="true"
                />
              </div>
              <div className="w-full max-w-[34ch] space-y-1">
                <p className="text-sm font-semibold text-ink">
                  Checking link...
                </p>
                <p className="truncate text-xs text-ink-muted">
                  {formatCaptionUrl(state.url)}
                </p>
              </div>
            </div>
          </div>
        );

      case 'event_preview': {
        const previewUrl =
          state.preview.resolved.provenance.documentUrl ||
          state.preview.suppliedUrl;
        return (
          <>
            <SheetTitle className="sr-only">Event preview</SheetTitle>
            <EventSheetContent
              variant="inspect"
              preloadedPreview={{
                url: previewUrl,
                resolved: state.preview.resolved,
                discoveredFeeds: state.preview.discoveredFeeds,
              }}
              backLabel={state.returnFeed ? 'Back to feed' : 'Back'}
              onBack={handleBack}
              onExpandFullPage={(target) => {
                if (target.url) {
                  seedEventPreviewCache(queryClient, {
                    url: target.url,
                    resolved: state.preview.resolved,
                    discoveredFeeds: state.preview.discoveredFeeds,
                    feedProvenance: null,
                  });
                }
                closeAfterNavigation();
                void navigate({
                  to: '/event',
                  search: {
                    id: target.id,
                    url: target.url,
                    from,
                    feedId: target.feedId,
                  },
                });
              }}
            />
          </>
        );
      }

      case 'feed_preview': {
        const { feed } = state.preview;
        const isAlreadyFollowed = snapshot.feeds.some(
          (f) => f.feedId === (feed.id ?? feed.feedUrl) || f.feedUrl === feed.feedUrl,
        );
        const visibleEntries = feed.entries.slice(0, MAX_VISIBLE_FEED_ENTRIES);
        const remainingCount = feed.entries.length - visibleEntries.length;
        const websiteUrl = isSafeHttpUrl(feed.alternateUrl) ? feed.alternateUrl : null;

        return (
          <div className="space-y-4">
            <SheetTitle className="sr-only">Feed preview</SheetTitle>
            {renderBackPill('Back')}

            <FeedSummary
              feed={feed}
              variant="sheet"
              websiteUrl={websiteUrl}
            />

            {subscribeFeedMutation.isError ? (
              <Notice tone="danger">
                {subscribeFeedMutation.error.message ||
                  'Could not follow this site.'}
              </Notice>
            ) : null}

            {feed.entries.length === 0 ? (
              <StateCard
                surface="subtle"
                tone="mango"
                icon={<CalendarDays className="size-5" aria-hidden="true" />}
                title="No events listed yet"
                description="Follow this site to catch new announcements as soon as they are published."
              />
            ) : (
              <div className="space-y-2">
                <ul aria-label="Feed events" className="space-y-2">
                  {visibleEntries.map((entry) => {
                    const entryUrl = isSafeHttpUrl(entry.documentUrl)
                      ? entry.documentUrl
                      : null;
                    return (
                      <li key={entry.id ?? `${entry.index}`}>
                        <ListingRow
                          variant="entry"
                          title={entry.title ?? 'Untitled event'}
                          summary={formatFeedEntrySummary(entry.summary)}
                          meta={`Updated ${formatShortDate(entry.updated)}`}
                          onOpen={
                            entryUrl
                              ? () => void runInspect(entryUrl, state.preview)
                              : undefined
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
                {remainingCount > 0 ? (
                  <p className="tabular pt-1 text-center text-xs text-ink-subtle">
                    +{remainingCount} more
                  </p>
                ) : null}
              </div>
            )}

            <SheetFooter>
              {isAlreadyFollowed ? (
                <Button
                  variant="secondary"
                  disabled
                  className="min-h-11 w-full"
                >
                  <Check className="size-4 text-positive" aria-hidden="true" />
                  <span>Following</span>
                </Button>
              ) : (
                <Button
                  variant="primary"
                  loading={subscribeFeedMutation.isPending}
                  onClick={() => void handleFollowFeed(feed)}
                  className="min-h-11 w-full"
                >
                  Follow
                </Button>
              )}
            </SheetFooter>
          </div>
        );
      }

      case 'unsupported':
        return (
          <div className="space-y-4">
            <SheetTitle className="sr-only">Link not supported</SheetTitle>
            {renderBackPill(state.returnFeed ? 'Back to feed' : 'Back')}

            {state.response.code === 'no_openajang_found' ? (
              <StateCard
                surface="subtle"
                tone="warning"
                icon={<Link2Off className="size-5" aria-hidden="true" />}
                title="This site isn't connected yet"
                description="Tapok works with organizer websites that share an open event feed."
                action={
                  onBrowseCommunities ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        onOpenChange(false);
                        onBrowseCommunities();
                      }}
                      className="min-h-10"
                    >
                      Browse communities
                    </Button>
                  ) : undefined
                }
                secondaryAction={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCopyOrganizerNote()}
                    className="min-h-10"
                  >
                    Ask organizer
                  </Button>
                }
              />
            ) : (
              <StateCard
                surface="subtle"
                tone="warning"
                icon={<AlertCircle className="size-5" aria-hidden="true" />}
                title="Could not read this link"
                description={
                  state.response.message ||
                  `No OpenAjang event or feed was found at ${state.response.sourceHost ?? 'that address'}. Edit the link and try again.`
                }
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleBack}
                    className="min-h-10"
                  >
                    Try another link
                  </Button>
                }
              />
            )}
          </div>
        );

      case 'error':
        return (
          <div className="space-y-4">
            <SheetTitle className="sr-only">Link lookup failed</SheetTitle>
            {renderBackPill(state.returnFeed ? 'Back to feed' : 'Back')}

            <StateCard
              surface="subtle"
              tone="danger"
              role="alert"
              icon={<AlertCircle className="size-5" aria-hidden="true" />}
              title="Could not check this link"
              description={state.message}
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    void runInspect(state.url, state.returnFeed)
                  }
                  className="min-h-10"
                >
                  Try again
                </Button>
              }
              secondaryAction={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleBack}
                  className="min-h-10"
                >
                  Edit link
                </Button>
              }
            />
          </div>
        );
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel="Close add link">{renderBody()}</SheetContent>
    </Sheet>
  );
}
