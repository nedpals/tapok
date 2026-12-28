import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Globe,
  Link2,
  MessageSquare,
  Share2,
} from 'lucide-react';
import type { EventDisplayModel } from '@/features/reader/types';
import { copyTextToClipboard, getSafeHost, isSafeHttpUrl } from '@/lib/format';
import {
  Button,
  ButtonLink,
  Disclosure,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  cn,
  useToastManager,
} from '@/ui';
import {
  formatCompactDateTimeLead,
  formatDisplayDomain,
} from '../display';
import {
  buildChatInviteText,
  buildExternalShareIntents,
  buildTapokShareUrl,
} from '../shareFormatting';

export interface ShareEventSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  model: EventDisplayModel;
}

type CopiedTarget = 'link' | 'invite' | 'original';

export function ShareEventSheet({
  open,
  onOpenChange,
  model,
}: ShareEventSheetProps) {
  const toast = useToastManager();
  const [copied, setCopied] = useState<CopiedTarget | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  const { record, dateDisplay, locationDisplay } = model;
  const { event, sourceBinding } = record;
  const safeImageUrl = isSafeHttpUrl(event.image?.url) ? event.image.url : null;

  useEffect(() => {
    setImageFailed(false);
  }, [safeImageUrl]);

  useEffect(() => {
    if (!open) {
      setCopied(null);
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
    }
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
    };
  }, [open]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const tapokShareUrl = useMemo(
    () => buildTapokShareUrl(origin, sourceBinding.documentUrl),
    [origin, sourceBinding.documentUrl],
  );
  const shareHost = useMemo(
    () => formatDisplayDomain(getSafeHost(tapokShareUrl)),
    [tapokShareUrl],
  );
  const compactMeta = useMemo(
    () => `${formatCompactDateTimeLead(event)} · ${locationDisplay.summary}`,
    [event, locationDisplay.summary],
  );
  const inviteText = useMemo(
    () => buildChatInviteText(model, tapokShareUrl),
    [model, tapokShareUrl],
  );
  const intents = useMemo(
    () =>
      buildExternalShareIntents({
        title: event.title,
        inviteText,
        shareUrl: tapokShareUrl,
      }),
    [event.title, inviteText, tapokShareUrl],
  );

  const originalPageUrl = isSafeHttpUrl(sourceBinding.declaredEventUrl)
    ? sourceBinding.declaredEventUrl
    : null;
  const originalHost = originalPageUrl
    ? formatDisplayDomain(getSafeHost(originalPageUrl))
    : '';
  const showCopyOriginal = Boolean(
    originalPageUrl && originalPageUrl !== tapokShareUrl,
  );
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const markCopied = (target: CopiedTarget) => {
    setCopied(target);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setCopied(null);
      resetTimerRef.current = null;
    }, 2000);
  };

  const handleCopy = async (
    value: string,
    target: CopiedTarget,
    successTitle: string,
    errorTitle: string,
  ) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      markCopied(target);
      toast.add({ title: successTitle, type: 'success' });
    } else {
      toast.add({ title: errorTitle, type: 'error' });
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: event.title,
        text: inviteText,
        url: tapokShareUrl,
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return;
      }
      toast.add({
        title: 'Could not open device share menu',
        type: 'error',
      });
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel="Close share sheet">
        <div className="space-y-3.5 pb-2">
          <SheetHeader className="space-y-1 pr-10">
            <SheetTitle className="leading-6">Share event</SheetTitle>
            <SheetDescription className="text-xs leading-5">
              Send a direct link or paste an invite in group chats.
            </SheetDescription>
          </SheetHeader>

          <div className="flex items-center gap-3 rounded-2xl border border-line bg-ground p-3">
            {safeImageUrl && !imageFailed ? (
              <img
                src={safeImageUrl}
                alt=""
                onError={() => setImageFailed(true)}
                className="size-12 shrink-0 rounded-xl border border-line object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className={cn(
                  'tabular flex size-12 shrink-0 flex-col overflow-hidden rounded-xl border text-center leading-none',
                  dateDisplay.dateStub.muted
                    ? 'border-line bg-subtle text-ink-muted'
                    : 'border-line bg-canvas',
                )}
              >
                <span
                  className={cn(
                    'flex h-[18px] shrink-0 items-center justify-center px-1 text-[10px] font-bold uppercase leading-none tracking-[0.04em]',
                    dateDisplay.dateStub.muted
                      ? 'border-b border-line bg-subtle text-ink-muted line-through'
                      : 'tapok-date-ribbon border-b border-coral-deep/30',
                  )}
                >
                  {dateDisplay.dateStub.month}
                </span>
                <span
                  className={cn(
                    'flex flex-1 items-center justify-center text-base font-extrabold leading-none tracking-tight',
                    dateDisplay.dateStub.muted
                      ? 'text-ink-muted line-through'
                      : 'text-ink',
                  )}
                >
                  {dateDisplay.dateStub.day}
                </span>
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="truncate text-[15px] font-bold leading-snug text-ink">
                {event.title}
              </p>
              <p className="truncate text-xs leading-4 text-ink-muted">
                {compactMeta}
              </p>
              <p className="truncate text-xs leading-4 text-ink-subtle">
                Direct link on {shareHost}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Button
              variant="primary"
              className="min-h-11 w-full"
              onClick={() =>
                void handleCopy(
                  tapokShareUrl,
                  'link',
                  'Direct link copied',
                  'Could not copy direct link',
                )
              }
            >
              {copied === 'link' ? (
                <Check className="size-4 shrink-0" aria-hidden="true" />
              ) : (
                <Link2 className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span>{copied === 'link' ? 'Copied' : 'Copy direct link'}</span>
            </Button>

            <Button
              variant="secondary"
              className="min-h-11 w-full"
              onClick={() =>
                void handleCopy(
                  inviteText,
                  'invite',
                  'Invite copied for chat',
                  'Could not copy invite text',
                )
              }
            >
              {copied === 'invite' ? (
                <Check
                  className="size-4 shrink-0 text-positive-text"
                  aria-hidden="true"
                />
              ) : (
                <MessageSquare
                  className="size-4 shrink-0 text-ink"
                  aria-hidden="true"
                />
              )}
              <span>
                {copied === 'invite'
                  ? 'Copied invite'
                  : 'Copy invite for Messenger'}
              </span>
            </Button>

            <Disclosure
              title="Preview chat invite"
              defaultOpen={false}
              className="rounded-xl border border-line bg-rail/50 px-3"
              triggerClassName="py-2 text-xs font-medium text-ink-muted hover:text-ink"
              panelClassName="pb-3 pl-0 pr-0 pt-1"
            >
              <div
                role="region"
                aria-label="Invite message preview"
                className="whitespace-pre-wrap [overflow-wrap:anywhere] border-t border-line pt-2.5 text-xs leading-5 text-ink-muted"
              >
                {inviteText}
              </div>
            </Disclosure>
          </div>

          <div className="space-y-2.5 border-t border-line pt-3.5">
            <p className="text-center text-xs font-medium text-ink-subtle">
              Send to
            </p>
            <div className="flex items-center justify-center gap-3">
              <ButtonLink
                href={intents.facebook}
                target="_blank"
                rel="noopener noreferrer"
                variant="secondary"
                size="icon"
                shape="pill"
                aria-label="Share on Facebook"
                title="Share on Facebook"
                className="size-11 text-ink hover:text-accent-text [@media(pointer:coarse)]:size-11"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="size-5"
                  aria-hidden="true"
                >
                  <path d="M13.5 21v-8.1h2.72l.41-3.16H13.5V7.72c0-.91.25-1.54 1.56-1.54h1.67V3.35c-.29-.04-1.28-.12-2.43-.12-2.4 0-4.05 1.47-4.05 4.16v2.35H7.5v3.16h2.75V21h3.25Z" />
                </svg>
              </ButtonLink>
              <ButtonLink
                href={intents.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                variant="secondary"
                size="icon"
                shape="pill"
                aria-label="Share on WhatsApp"
                title="Share on WhatsApp"
                className="size-11 text-ink hover:text-accent-text [@media(pointer:coarse)]:size-11"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="size-5"
                  aria-hidden="true"
                >
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.8 14.07c-.24.68-1.42 1.3-1.95 1.38-.5.07-1.12.11-1.81-.11-.42-.13-.96-.31-1.64-.61-2.89-1.25-4.78-4.17-4.92-4.36-.14-.19-1.17-1.56-1.17-2.98 0-1.42.74-2.12 1-2.41.26-.29.57-.36.76-.36.19 0 .38 0 .55.01.18.01.42-.07.65.49.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.13.59.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.28 2.3 1.42.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.65-.14.26.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.69-.17 1.37Z" />
                </svg>
              </ButtonLink>
              <ButtonLink
                href={intents.x}
                target="_blank"
                rel="noopener noreferrer"
                variant="secondary"
                size="icon"
                shape="pill"
                aria-label="Share on X"
                title="Share on X"
                className="size-11 text-ink hover:text-accent-text [@media(pointer:coarse)]:size-11"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="size-[18px]"
                  aria-hidden="true"
                >
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
                </svg>
              </ButtonLink>

              {canNativeShare ? (
                <Button
                  variant="secondary"
                  size="icon"
                  shape="pill"
                  aria-label="Share via device"
                  title="Share via device"
                  className="size-11 text-ink hover:text-accent-text [@media(pointer:coarse)]:size-11"
                  onClick={() => void handleNativeShare()}
                >
                  <Share2
                    className="size-[18px]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </Button>
              ) : null}

              {showCopyOriginal && originalPageUrl ? (
                <Button
                  variant="secondary"
                  size="icon"
                  shape="pill"
                  aria-label={`Copy original page link (${originalHost})`}
                  title={
                    copied === 'original'
                      ? 'Copied original link'
                      : `Copy link to ${originalHost}`
                  }
                  className="size-11 text-ink hover:text-accent-text [@media(pointer:coarse)]:size-11"
                  onClick={() =>
                    void handleCopy(
                      originalPageUrl,
                      'original',
                      'Original page link copied',
                      'Could not copy original page link',
                    )
                  }
                >
                  {copied === 'original' ? (
                    <Check
                      className="size-[18px] text-positive-text"
                      strokeWidth={2.25}
                      aria-hidden="true"
                    />
                  ) : (
                    <Globe
                      className="size-[18px]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  )}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
