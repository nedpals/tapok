import { useState } from 'react';
import type { OpenAjangEvent } from '@openajang/core';
import { Globe, MapPin } from 'lucide-react';
import { isSafeHttpUrl } from '@/lib/format';
import { cn } from '@/ui';

export interface EventCoverHeroProps {
  event: OpenAjangEvent;
  size?: 'page' | 'sheet';
  className?: string;
}

function getAttendanceModeLabel(mode: string): string {
  switch (mode) {
    case 'virtual':
      return 'Online';
    case 'hybrid':
      return 'Hybrid';
    default:
      return 'In person';
  }
}

export function EventCoverHero({
  event,
  size = 'page',
  className,
}: EventCoverHeroProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const coverUrl =
    isSafeHttpUrl(event.image?.url) && failedUrl !== event.image.url
      ? event.image.url
      : null;

  const attendanceModeLabel = getAttendanceModeLabel(event.location.type);
  const frameSizeClass =
    size === 'sheet'
      ? 'mx-auto max-w-[180px]'
      : 'mx-auto max-w-[280px] md:mx-0 md:max-w-[260px]';

  if (coverUrl) {
    return (
      <figure
        data-cover-layout="square"
        className={cn(
          'aspect-square w-full overflow-hidden rounded-2xl border border-line bg-canvas shadow-[var(--shadow-card)]',
          frameSizeClass,
          className,
        )}
      >
        <img
          src={coverUrl}
          alt={event.image?.alt ?? ''}
          onError={() => setFailedUrl(coverUrl)}
          className="size-full object-cover"
        />
      </figure>
    );
  }

  return (
    <div
      data-cover-layout="placeholder"
      aria-label="Event cover placeholder"
      className={cn(
        'tapok-hero-band relative flex aspect-square w-full flex-col justify-between overflow-hidden rounded-2xl border shadow-[var(--shadow-card)]',
        size === 'sheet' ? 'p-3' : 'p-4',
        frameSizeClass,
        className,
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 280 280"
        fill="none"
        className="pointer-events-none absolute inset-0 size-full"
      >
        <line
          x1="0"
          y1="72"
          x2="280"
          y2="72"
          stroke="#bae6fd"
          strokeOpacity="0.16"
          strokeWidth="1.5"
        />
        <line
          x1="0"
          y1="208"
          x2="280"
          y2="208"
          stroke="#bae6fd"
          strokeOpacity="0.16"
          strokeWidth="1.5"
        />
        <line
          x1="76"
          y1="0"
          x2="76"
          y2="280"
          stroke="#bae6fd"
          strokeOpacity="0.14"
          strokeWidth="1.5"
        />
        <line
          x1="204"
          y1="0"
          x2="204"
          y2="280"
          stroke="#bae6fd"
          strokeOpacity="0.14"
          strokeWidth="1.5"
        />
        <circle
          cx="188"
          cy="148"
          r="116"
          stroke="#e0f2fe"
          strokeOpacity="0.18"
          strokeWidth="2"
        />
        <circle
          cx="188"
          cy="148"
          r="80"
          stroke="#7dd3fc"
          strokeOpacity="0.28"
          strokeWidth="2"
        />
        <circle
          cx="188"
          cy="148"
          r="46"
          fill="#f06548"
          fillOpacity="0.88"
        />
        <path
          d="M-12 232C56 178 134 176 206 218C236 236 262 246 292 244V292H-12V232Z"
          fill="#0c4a6e"
          fillOpacity="0.42"
        />
        <circle cx="52" cy="196" r="10" fill="#fbbf24" fillOpacity="0.9" />
        <circle cx="82" cy="196" r="5" fill="#e0f2fe" fillOpacity="0.7" />
        <circle cx="226" cy="54" r="6" fill="#fbbf24" fillOpacity="0.85" />
      </svg>

      <div className="relative z-10 flex items-start justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
          {event.location.type === 'virtual' ? (
            <Globe className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{attendanceModeLabel}</span>
        </span>
      </div>

      {event.series?.title ? (
        <div className="relative z-10 flex items-end">
          <span className="inline-flex max-w-full items-center rounded-full bg-black/20 px-2.5 py-1 text-xs font-semibold text-white/95 backdrop-blur-sm">
            <span className="truncate">{event.series.title}</span>
          </span>
        </div>
      ) : null}
    </div>
  );
}
