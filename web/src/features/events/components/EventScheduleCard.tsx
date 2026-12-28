import type { OpenAjangEvent } from '@openajang/core';
import { Copy, ExternalLink, Globe, MapPin, Navigation } from 'lucide-react';
import type { DateRangeDisplay, LocationDisplay } from '@/features/reader/types';
import { Badge, Button, cn } from '@/ui';
import { DateTile } from './DateTile';

export interface EventScheduleCardProps {
  event: OpenAjangEvent;
  dateDisplay: DateRangeDisplay;
  locationDisplay: LocationDisplay;
  countdown: string | null;
  viewerLocalTime: { formatted: string; timeZone: string } | null;
  directionsUrl: string | null;
  detail?: 'full' | 'compact';
  dateMuted?: boolean;
  dateStrikethrough?: boolean;
  physicalVenueUrl?: string | null;
  virtualUrl?: string | null;
  showOfflineCopy?: boolean;
  onCopyVirtualUrl?: (url: string) => void;
}

export function EventScheduleCard({
  event,
  dateDisplay,
  locationDisplay,
  countdown,
  viewerLocalTime,
  directionsUrl,
  detail = 'full',
  dateMuted = false,
  dateStrikethrough = false,
  physicalVenueUrl = null,
  virtualUrl = null,
  showOfflineCopy = false,
  onCopyVirtualUrl,
}: EventScheduleCardProps) {
  const isFull = detail === 'full';
  const iconBoxClassName = isFull
    ? 'flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-rail text-ink-muted'
    : 'flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink-muted';

  return (
    <section
      aria-label="When and where"
      className={cn(
        isFull
          ? 'tapok-card space-y-3.5 p-4'
          : 'space-y-3 rounded-2xl border border-line bg-ground p-3.5',
      )}
    >
      <div className="flex items-start gap-3">
        <DateTile
          month={dateDisplay.dateStub.month}
          day={dateDisplay.dateStub.day}
          weekday={dateDisplay.dateStub.weekday}
          muted={dateMuted}
          size="md"
          strikethrough={dateStrikethrough}
        />
        <div className="min-w-0 flex-1 space-y-1">
          {countdown ? (
            <Badge
              tone={
                countdown === 'Happening now'
                  ? 'positive'
                  : countdown === 'Today'
                    ? 'coral'
                    : 'mango'
              }
              dot={countdown === 'Happening now'}
            >
              {countdown}
            </Badge>
          ) : null}
          <time
            dateTime={event.starts_at}
            className={cn(
              'tabular block font-semibold text-ink',
              isFull ? 'text-[15px] leading-6' : 'text-sm leading-5',
            )}
          >
            {dateDisplay.primary}
          </time>
          {viewerLocalTime ? (
            <p
              className={cn(
                'tabular text-xs text-ink-muted',
                isFull ? 'leading-5' : 'leading-4',
              )}
            >
              Your time: {viewerLocalTime.formatted} ({viewerLocalTime.timeZone})
            </p>
          ) : null}
          {isFull && dateDisplay.secondary ? (
            <p className="text-xs leading-5 text-ink-muted">
              {dateDisplay.secondary}
            </p>
          ) : null}
          {isFull && dateDisplay.timezoneMismatchNote ? (
            <p className="text-xs leading-5 text-warning">
              {dateDisplay.timezoneMismatchNote}
            </p>
          ) : null}
        </div>
      </div>

      {isFull ? (
        <div className="space-y-3 border-t border-line pt-3.5">
          {locationDisplay.physical ? (
            <div className="flex items-start gap-3">
              <div className={iconBoxClassName}>
                <MapPin className="size-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[15px] font-medium leading-6 text-ink">
                  {physicalVenueUrl ? (
                    <a
                      href={physicalVenueUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent underline transition-colors duration-150 hover:text-accent-hover"
                    >
                      {locationDisplay.physical.headline}
                    </a>
                  ) : (
                    locationDisplay.physical.headline
                  )}
                </p>
                {locationDisplay.physical.addressLines.map((line, idx) => (
                  <p key={idx} className="text-xs leading-5 text-ink-muted">
                    {line}
                  </p>
                ))}
                {locationDisplay.physical.instructions.map((line, idx) => (
                  <p
                    key={idx}
                    className="pt-1 text-xs leading-5 text-ink-muted"
                  >
                    {line}
                  </p>
                ))}
                {directionsUrl ? (
                  <div className="pt-0.5">
                    <a
                      href={directionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-7 items-center gap-1.5 py-0.5 text-xs font-medium text-accent underline transition-colors duration-150 hover:text-accent-hover"
                    >
                      <Navigation
                        className="size-4"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>Directions</span>
                      <ExternalLink
                        className="size-4"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </a>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {locationDisplay.virtual ? (
            <div className="flex items-start gap-3">
              <div className={iconBoxClassName}>
                <Globe className="size-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-[15px] font-medium leading-6 text-ink">
                  {locationDisplay.virtual.headline}
                </p>
                {locationDisplay.virtual.instructions.map((line, idx) => (
                  <p key={idx} className="text-xs leading-5 text-ink-muted">
                    {line}
                  </p>
                ))}
                {virtualUrl ? (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <a
                      href={virtualUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent underline transition-colors duration-150 hover:text-accent-hover"
                    >
                      <span>{locationDisplay.virtual.linkLabel}</span>
                      <ExternalLink
                        className="size-4"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </a>
                    {showOfflineCopy ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onCopyVirtualUrl?.(virtualUrl)}
                      >
                        <Copy
                          className="size-4"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <span>Copy link</span>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {!locationDisplay.physical && !locationDisplay.virtual ? (
            <p className="text-sm text-ink-muted">{locationDisplay.summary}</p>
          ) : null}
        </div>
      ) : (
        <div className="flex items-start gap-3 border-t border-line pt-3">
          <div className={iconBoxClassName}>
            {locationDisplay.mode === 'virtual' ? (
              <Globe className="size-4" aria-hidden="true" />
            ) : (
              <MapPin className="size-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-sm font-medium leading-5 text-ink">
              {locationDisplay.summary}
            </p>
            {locationDisplay.physical?.addressLines.length ? (
              <p className="text-xs leading-4 text-ink-muted">
                {locationDisplay.physical.addressLines.join(', ')}
              </p>
            ) : null}
            {directionsUrl ? (
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-7 items-center gap-1.5 py-0.5 text-xs font-semibold text-accent-text hover:text-accent-hover"
              >
                <Navigation
                  className="size-4"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>Directions</span>
                <ExternalLink
                  className="size-4"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </a>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
