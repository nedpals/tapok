import { useState, type SyntheticEvent } from 'react';
import type { OpenAjangEvent } from '@openajang/core';
import { Globe, MapPin } from 'lucide-react';
import { isSafeHttpUrl } from '@/lib/format';
import { cn } from '@/ui';

export interface EventCoverHeroProps {
  event: OpenAjangEvent;
  size?: 'page' | 'sheet';
  className?: string;
}

type CoverOrientation = 'square' | 'landscape' | 'portrait';

function getMetadataAspectRatio(event: OpenAjangEvent): number | null {
  const width = event.image?.width;
  const height = event.image?.height;
  if (
    typeof width === 'number' &&
    typeof height === 'number' &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
  ) {
    return width / height;
  }
  return null;
}

function classifyOrientation(ratio: number | null): CoverOrientation {
  if (ratio === null) return 'square';
  if (ratio > 1.25) return 'landscape';
  if (ratio < 0.8) return 'portrait';
  return 'square';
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
  const [measuredRatio, setMeasuredRatio] = useState<{
    url: string;
    ratio: number;
  } | null>(null);

  const coverUrl =
    isSafeHttpUrl(event.image?.url) && failedUrl !== event.image.url
      ? event.image.url
      : null;

  const effectiveRatio =
    coverUrl && measuredRatio?.url === coverUrl
      ? measuredRatio.ratio
      : getMetadataAspectRatio(event);
  const orientation = classifyOrientation(effectiveRatio);

  const handleImageLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    if (!coverUrl) return;
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) {
      const ratio = naturalWidth / naturalHeight;
      setMeasuredRatio((prev) =>
        prev && prev.url === coverUrl && Math.abs(prev.ratio - ratio) < 0.01
          ? prev
          : { url: coverUrl, ratio },
      );
    }
  };

  const attendanceModeLabel = getAttendanceModeLabel(event.location.type);
  const frameSizeClass =
    size === 'sheet'
      ? 'mx-auto max-w-[180px]'
      : 'mx-auto max-w-[280px] md:mx-0 md:max-w-[260px]';
  const landscapeSizeClass =
    size === 'sheet'
      ? 'mx-auto max-w-[360px]'
      : 'mx-auto max-w-full md:mx-0 md:max-w-[260px]';

  if (coverUrl) {
    if (orientation === 'landscape' || orientation === 'portrait') {
      const isLandscape = orientation === 'landscape';
      const aspectStyle =
        isLandscape && effectiveRatio !== null
          ? {
              aspectRatio: String(
                Number(Math.min(effectiveRatio, 16 / 9).toFixed(4)),
              ),
            }
          : undefined;

      return (
        <figure
          data-cover-layout={orientation}
          style={aspectStyle}
          className={cn(
            'relative w-full overflow-hidden rounded-2xl border border-line bg-subtle shadow-[var(--shadow-card)]',
            isLandscape ? landscapeSizeClass : cn('aspect-[4/5]', frameSizeClass),
            className,
          )}
        >
          <img
            src={coverUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 size-full scale-110 object-cover opacity-35 blur-xl dark:opacity-25"
          />
          <img
            src={coverUrl}
            alt={event.image?.alt ?? ''}
            onLoad={handleImageLoad}
            onError={() => setFailedUrl(coverUrl)}
            className="relative z-10 size-full object-contain"
          />
        </figure>
      );
    }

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
          onLoad={handleImageLoad}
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
