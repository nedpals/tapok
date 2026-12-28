import { useCallback, useEffect, useRef, useState } from 'react';
import {
  useInspectUrlMutation,
  useSubscribeFeedMutation,
} from '@/features/reader';
import { Button, Notice, cn, useToastManager } from '@/ui';
import type { AddUrlDialogEventPreview } from '../addUrlState';
import { normalizeInspectUrl } from '../inspectorMachine';
import { copyOrganizerNote } from '../organizerNote';
import { deriveUrlBarViewState } from '../urlBarState';
import { FeedSummary } from './FeedSummary';
import { LinkInputForm } from './LinkInputForm';

export interface UrlBarProps {
  initialUrl?: string | null;
  onEventInspected?: (response: AddUrlDialogEventPreview) => void;
  onInspectRequested?: (normalizedUrl: string) => void;
  onSubscribedFeed?: (feedId: string) => void;
  onBrowseCommunities?: () => void;
  autoFocus?: boolean;
  placeholder?: string;
  inputId?: string;
  className?: string;
}

export function UrlBar({
  initialUrl,
  onEventInspected,
  onInspectRequested,
  onSubscribedFeed,
  onBrowseCommunities,
  autoFocus = false,
  placeholder = 'Paste an event page or community link...',
  inputId = 'tapok-url-bar-input',
  className,
}: UrlBarProps) {
  const inspectMutation = useInspectUrlMutation();
  const subscribeFeedMutation = useSubscribeFeedMutation();
  const toast = useToastManager();

  const [urlInput, setUrlInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const autoInspectedUrlRef = useRef<string | null>(null);
  const activeInspectSeqRef = useRef(0);
  const mountedRef = useRef(true);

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
      activeInspectSeqRef.current += 1;
    };
  }, []);

  const runInspect = useCallback(
    async (rawUrl: string) => {
      const normalized = normalizeInspectUrl(rawUrl);
      resetSubscribeMutation();

      if (!normalized) {
        activeInspectSeqRef.current += 1;
        resetInspectMutation();
        setValidationError(
          'Paste an event page, .openajang.json, or feed URL.',
        );
        return;
      }

      setValidationError(null);

      if (onInspectRequested) {
        setUrlInput('');
        resetInspectMutation();
        onInspectRequested(normalized);
        return;
      }

      const seq = ++activeInspectSeqRef.current;

      try {
        const response = await inspectUrlAsync(normalized);
        if (!mountedRef.current || activeInspectSeqRef.current !== seq) return;

        if (response.kind === 'event') {
          setUrlInput('');
          resetInspectMutation();
          onEventInspected?.(response);
        }
      } catch {
        // Error state is managed by inspectMutation.error.
      }
    },
    [
      inspectUrlAsync,
      resetInspectMutation,
      resetSubscribeMutation,
      onInspectRequested,
      onEventInspected,
    ],
  );

  useEffect(() => {
    if (!initialUrl || !initialUrl.trim()) return;
    const trimmed = initialUrl.trim();
    if (autoInspectedUrlRef.current === trimmed) return;
    autoInspectedUrlRef.current = trimmed;
    if (!onInspectRequested) {
      setUrlInput(trimmed);
    }
    void runInspect(trimmed);
  }, [initialUrl, onInspectRequested, runInspect]);

  const viewState = deriveUrlBarViewState({
    validationError,
    inspecting: inspectMutation.isPending,
    inspectError: inspectMutation.isError
      ? inspectMutation.error.message || 'Unable to look up that link.'
      : null,
    inspectData: inspectMutation.data,
    submitting: subscribeFeedMutation.isPending,
    subscribeError: subscribeFeedMutation.isError
      ? subscribeFeedMutation.error.message || 'Could not follow this site.'
      : null,
  });

  const handleDismiss = () => {
    activeInspectSeqRef.current += 1;
    setValidationError(null);
    resetInspectMutation();
    resetSubscribeMutation();
  };

  const handleCopyOrganizerNote = async () => {
    const copied = await copyOrganizerNote();
    if (!mountedRef.current) return;
    toast.add({
      title: copied ? 'Organizer note copied' : 'Could not copy note',
      type: copied ? 'success' : 'error',
    });
  };

  const handleFollowFeed = async () => {
    if (viewState.kind !== 'feed_preview') return;
    try {
      const subscribed = await subscribeFeedAsync(viewState.feed);
      if (!mountedRef.current) return;
      toast.add({
        title: `Following ${subscribed.title}`,
        type: 'success',
      });
      setUrlInput('');
      setValidationError(null);
      resetInspectMutation();
      resetSubscribeMutation();
      onSubscribedFeed?.(subscribed.feedId);
    } catch {
      // Error state is managed by subscribeFeedMutation.error.
    }
  };

  const error =
    viewState.kind === 'input' || viewState.kind === 'feed_preview'
      ? viewState.error
      : null;

  return (
    <div className={cn('space-y-3', className)}>
      <LinkInputForm
        id={inputId}
        value={urlInput}
        onChange={(next) => {
          setValidationError(null);
          setUrlInput(next);
        }}
        onSubmit={() => void runInspect(urlInput)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        loading={viewState.kind === 'inspecting'}
        errorMessage={error?.message ?? null}
        errorTitle={error?.title ?? null}
      />

      {viewState.kind === 'unsupported' ? (
        viewState.response.code === 'no_openajang_found' ? (
          <Notice
            tone="warning"
            title="This site isn't connected yet"
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {onBrowseCommunities ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={onBrowseCommunities}
                    className="min-h-10"
                  >
                    Browse communities
                  </Button>
                ) : null}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopyOrganizerNote()}
                  className="min-h-10"
                >
                  Ask organizer
                </Button>
              </div>
            }
          >
            Tapok works with organizer websites that share an open event feed.
          </Notice>
        ) : (
          <Notice tone="warning" title="Could not read this link">
            {viewState.response.message ||
              `No OpenAjang event or feed was found at ${viewState.response.sourceHost ?? 'that address'}. Edit the link and try again.`}
          </Notice>
        )
      ) : null}

      {viewState.kind === 'feed_preview' ? (
        <section
          aria-label="Feed preview"
          className="space-y-3 rounded-[var(--radius-panel)] border border-line bg-canvas p-3.5"
        >
          <FeedSummary feed={viewState.feed} />

          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={viewState.submitting}
              onClick={handleDismiss}
              className="min-h-10"
            >
              Dismiss
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={viewState.submitting}
              onClick={() => void handleFollowFeed()}
              className="min-h-10"
            >
              Follow
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
