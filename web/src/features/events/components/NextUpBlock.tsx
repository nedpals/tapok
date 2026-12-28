import { ExternalLink, Globe, MapPin, Navigation } from 'lucide-react';
import type { EventDisplayModel } from '@/features/reader/types';
import { isSafeHttpUrl } from '@/lib/format';
import { Badge, ButtonLink, cn } from '@/ui';
import {
  buildDirectionsUrl,
  formatCompactDateTimeLead,
  formatCountdownLabel,
  formatDisplayDomain,
} from '../display';
import { getEventStatusBadge } from '../eventStatus';
import { EventThumbnail } from './EventThumbnail';

export interface NextUpBlockProps {
  model: EventDisplayModel;
  now: Date;
  isDemo?: boolean;
  onOpen: () => void;
}

export function NextUpBlock({
  model,
  now,
  isDemo = false,
  onOpen,
}: NextUpBlockProps) {
  const {
    record,
    actionPolicy,
    dateDisplay,
    locationDisplay,
    sourceHost,
    timing,
    isCancelled,
    isPostponed,
    isRemoved,
  } = model;
  const { event } = record;
  const displayDomain = formatDisplayDomain(sourceHost);
  const organizerMeta = [event.organizer.name, displayDomain]
    .filter((part) => Boolean(part && part.trim()))
    .join(' · ');
  const exceptionalBadge = getEventStatusBadge(model, {
    removedLabel: 'Listing removed',
    includeRescheduled: false,
    includeOngoing: false,
  });
  const countdown = formatCountdownLabel(event, timing, now);
  const registrationUrl = isSafeHttpUrl(event.registration?.url)
    ? event.registration.url
    : null;
  const showRegisterAction =
    actionPolicy.allowActivePrompts &&
    actionPolicy.action !== null &&
    registrationUrl !== null;
  const directionsUrl =
    !isCancelled && !isRemoved ? buildDirectionsUrl(event.location.physical) : null;
  const showFooter = showRegisterAction || directionsUrl !== null;
  const struck = isCancelled || isPostponed || isRemoved;
  const isVirtual = locationDisplay.mode === 'virtual';

  return (
    <article
      className={cn(
        'tapok-card tapok-card-interactive overflow-hidden',
        struck ? 'border-line' : 'border-line-strong',
      )}
    >
      <div className="p-4">
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
          {exceptionalBadge ? (
            <>
              <Badge tone={exceptionalBadge.tone}>{exceptionalBadge.label}</Badge>
              {countdown && countdown !== exceptionalBadge.label ? (
                <span className="tabular text-xs font-medium text-ink-muted">
                  {countdown}
                </span>
              ) : null}
            </>
          ) : model.bucket === 'ongoing' ? (
            <Badge tone="positive" dot>
              Happening now
            </Badge>
          ) : (
            <Badge tone="mango" className="tabular">
              {countdown ? `Next up · ${countdown}` : 'Next up'}
            </Badge>
          )}
          {isDemo ? <Badge tone="mango">Demo</Badge> : null}
        </div>

        <div className="flex items-start gap-3.5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <button
              type="button"
              onClick={onOpen}
              className={cn(
                'block min-h-7 w-full cursor-pointer py-0.5 text-left text-lg font-bold leading-[1.24] tracking-[-0.02em] text-ink',
                'hover:text-accent-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                struck && 'text-ink-muted line-through',
              )}
            >
              {event.title}
            </button>

            <p
              className={cn(
                'tabular text-[13px] font-semibold leading-4',
                struck
                  ? 'text-ink-muted'
                  : model.bucket === 'ongoing'
                    ? 'text-coral-text'
                    : 'text-accent-text',
              )}
            >
              {formatCompactDateTimeLead(event, now)}
            </p>

            <p className="flex items-center gap-1.5 text-sm leading-5 text-ink-muted">
              {isVirtual ? (
                <Globe className="size-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
              ) : (
                <MapPin className="size-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
              )}
              <span className="truncate">{locationDisplay.summary}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onOpen}
            aria-label={`Open ${event.title}`}
            className="shrink-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <EventThumbnail
              imageUrl={event.image?.url}
              imageAlt={event.image?.alt ?? ''}
              dateStub={dateDisplay.dateStub}
              muted={struck}
              strikethrough={struck}
              grayscaleWhenMuted
            />
          </button>
        </div>

        {organizerMeta ? (
          <p className="mt-3 truncate border-t border-line/70 pt-2.5 text-[13px] font-medium leading-5 text-ink-subtle">
            {organizerMeta}
          </p>
        ) : null}
      </div>

      {showFooter ? (
        <div className="flex items-center gap-2 border-t border-line bg-rail/60 px-4 py-3">
          {showRegisterAction && registrationUrl ? (
            <ButtonLink
              href={registrationUrl}
              target="_blank"
              rel="noopener noreferrer"
              variant="primary"
              size="sm"
              className="min-w-0 flex-1"
            >
              <span>{actionPolicy.action?.label ?? 'Register'}</span>
              <ExternalLink className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            </ButtonLink>
          ) : null}
          {directionsUrl ? (
            <ButtonLink
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              variant="secondary"
              size="sm"
              className="min-w-0 flex-1"
            >
              <Navigation className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>Directions</span>
            </ButtonLink>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
