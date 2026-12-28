import type { CSSProperties, ReactNode } from 'react';
import { ChevronRight, Globe, MapPin } from 'lucide-react';
import type { EventDisplayModel } from '@/features/reader/types';
import { Badge, cn } from '@/ui';
import {
  formatCompactDateTimeLead,
  formatCompactTimeLead,
} from '../display';
import { getEventStatusBadge } from '../eventStatus';
import { deriveSourceAttribution } from '../sourceAttribution';
import { EventThumbnail } from './EventThumbnail';

interface ListingRowBaseProps {
  index?: number;
}

export interface EventListingRowProps extends ListingRowBaseProps {
  variant?: 'event';
  model: EventDisplayModel;
  onOpen: () => void;
  /** `timeline` matches Following's day-grouped cards; `agenda` matches My Events rows. */
  layout?: 'agenda' | 'timeline';
  /** Show compact date + time in timeline rows not grouped under a daily heading (e.g. flat Past lists). */
  showDate?: boolean;
  /** Reference clock used to decide whether cross-year dates include the year. */
  now?: Date | number;
  /** Shows a quiet mango Demo badge in the lead metadata row. */
  isDemo?: boolean;
  showSourceHost?: boolean;
  /** Rendered at the right edge of the footer (e.g. Save/Saved). Defaults to a chevron for agenda rows. */
  footerAction?: ReactNode;
  /** Optional secondary line under the location summary (e.g. "Also in ..."). */
  secondaryMeta?: ReactNode;
}

export interface FeedEntryListingRowProps extends ListingRowBaseProps {
  variant: 'entry';
  title: string;
  summary?: string | null;
  meta: string;
  onOpen?: () => void;
}

export type ListingRowProps = EventListingRowProps | FeedEntryListingRowProps;

function FreePill() {
  return <Badge tone="positive">Free</Badge>;
}

function getStaggerStyle(index?: number): CSSProperties | undefined {
  return index !== undefined
    ? ({ '--stagger-i': Math.min(index, 5) } as CSSProperties)
    : undefined;
}

function FeedEntryListingRow({
  title,
  summary,
  meta,
  onOpen,
  index,
}: FeedEntryListingRowProps) {
  const content = (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-semibold leading-5 text-ink">{title}</p>
        {summary ? (
          <p className="line-clamp-2 text-xs leading-4 text-ink-muted">
            {summary}
          </p>
        ) : null}
        <p className="tabular text-xs text-ink-subtle">{meta}</p>
      </div>
      {onOpen ? (
        <ChevronRight
          className="size-4 shrink-0 text-ink-subtle"
          aria-hidden="true"
        />
      ) : null}
    </div>
  );

  const className = cn(
    'rounded-xl border border-line bg-ground p-3.5',
    onOpen &&
      'w-full cursor-pointer text-left transition-colors hover:border-accent-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
  );
  const style = getStaggerStyle(index);

  if (onOpen) {
    return (
      <button
        type="button"
        onClick={onOpen}
        style={style}
        className={className}
      >
        {content}
      </button>
    );
  }

  return (
    <div style={style} className={className}>
      {content}
    </div>
  );
}

function EventListingRow({
  model,
  onOpen,
  layout = 'agenda',
  showDate = false,
  now,
  isDemo = false,
  showSourceHost = true,
  footerAction,
  secondaryMeta,
  index,
}: EventListingRowProps) {
  const {
    record,
    dateDisplay,
    locationDisplay,
    isCancelled,
    isPostponed,
    isRemoved,
  } = model;
  const isTimeline = layout === 'timeline';
  const isEnded = model.isEnded && !isCancelled && !isPostponed;
  const strikethrough =
    dateDisplay.dateStub.muted ||
    isCancelled ||
    isPostponed ||
    (!isTimeline && isRemoved);
  const muted = strikethrough || isEnded;
  const agendaBadge = isTimeline ? null : getEventStatusBadge(model);
  const showFreePill =
    !muted &&
    !model.isEnded &&
    model.pricing === 'free' &&
    (isTimeline || agendaBadge === null);
  const isVirtual = locationDisplay.mode === 'virtual';
  const attribution = deriveSourceAttribution(record);
  const organizerMeta = [
    record.event.organizer.name,
    attribution.cardSourceLabel,
  ]
    .filter((part) => Boolean(part && part.trim()))
    .join(' · ');
  const timeLead =
    isTimeline && !showDate
      ? formatCompactTimeLead(record.event)
      : formatCompactDateTimeLead(record.event, now);
  const leadTone = isEnded
    ? 'text-ink-subtle'
    : strikethrough
      ? isTimeline
        ? 'text-ink-subtle'
        : 'text-ink-muted'
      : model.bucket === 'ongoing'
        ? 'text-coral-text'
        : 'text-accent-text';

  const body = (
    <div className="flex items-start gap-3.5">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              'tabular text-[13px] font-semibold leading-4',
              leadTone,
            )}
          >
            {timeLead}
          </span>
          {isTimeline ? (
            <>
              {showFreePill ? <FreePill /> : null}
              {model.bucket === 'ongoing' ? (
                <Badge tone="positive" dot>
                  Happening now
                </Badge>
              ) : null}
              {model.isCancelled ? (
                <Badge tone="danger">Cancelled</Badge>
              ) : null}
              {model.isPostponed ? (
                <Badge tone="warning">Postponed</Badge>
              ) : null}
              {model.isRescheduled ? (
                <Badge tone="warning">Rescheduled</Badge>
              ) : null}
              {isEnded ? <Badge tone="neutral">Ended</Badge> : null}
              {isDemo ? <Badge tone="mango">Demo</Badge> : null}
            </>
          ) : (
            <>
              {agendaBadge ? (
                <Badge tone={agendaBadge.tone}>{agendaBadge.label}</Badge>
              ) : null}
              {showFreePill ? <FreePill /> : null}
              {isDemo ? <Badge tone="mango">Demo</Badge> : null}
            </>
          )}
        </div>

        <div
          className={cn(
            'line-clamp-2 text-[17px] font-bold leading-[1.24] tracking-[-0.02em]',
            strikethrough
              ? 'text-ink-muted line-through'
              : isEnded
                ? 'text-ink-muted'
                : 'text-ink',
          )}
        >
          {record.event.title}
        </div>

        <div className="flex items-center gap-1.5 text-sm leading-5 text-ink-muted">
          {isVirtual ? (
            <Globe
              className="size-3.5 shrink-0 text-ink-subtle"
              aria-hidden="true"
            />
          ) : (
            <MapPin
              className="size-3.5 shrink-0 text-ink-subtle"
              aria-hidden="true"
            />
          )}
          <span className="truncate">{locationDisplay.summary}</span>
        </div>

        {secondaryMeta ? (
          <div className="truncate text-xs leading-4 text-ink-subtle">
            {secondaryMeta}
          </div>
        ) : null}
      </div>

      <div className="shrink-0">
        <EventThumbnail
          imageUrl={record.event.image?.url}
          dateStub={dateDisplay.dateStub}
          muted={muted}
          strikethrough={strikethrough}
          grayscaleWhenMuted={!isTimeline || isEnded}
        />
      </div>
    </div>
  );

  const meta = showSourceHost ? organizerMeta : '';
  const hasFooter = Boolean(meta) || footerAction !== undefined;
  const footer = hasFooter ? (
    <div className="mt-3 flex items-center justify-between gap-3 border-t border-line/70 pt-2.5">
      <span className="min-w-0 flex-1 truncate text-[13px] font-medium leading-5 text-ink-subtle">
        {meta}
      </span>
      {footerAction ??
        (isTimeline ? null : (
          <ChevronRight
            className="size-4 shrink-0 text-ink-subtle"
            strokeWidth={2}
            aria-hidden="true"
          />
        ))}
    </div>
  ) : null;

  const style = getStaggerStyle(index);
  const cardClass = cn(
    'tapok-card tapok-card-interactive p-4',
    index !== undefined && 'tapok-list-enter',
  );
  const openButtonClass =
    'block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

  if (footerAction !== undefined) {
    return (
      <div style={style} className={cardClass}>
        <button type="button" onClick={onOpen} className={openButtonClass}>
          {body}
        </button>
        {footer}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      style={style}
      className={cn(
        cardClass,
        openButtonClass,
        'transition-colors duration-150 hover:border-line-strong',
      )}
    >
      {body}
      {footer}
    </button>
  );
}

export function ListingRow(props: ListingRowProps) {
  if (props.variant === 'entry') {
    return <FeedEntryListingRow {...props} />;
  }
  return <EventListingRow {...props} />;
}
