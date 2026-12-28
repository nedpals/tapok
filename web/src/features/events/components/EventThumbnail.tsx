import { useState } from 'react';
import type { DateStubDisplay } from '@/features/reader/types';
import { isSafeHttpUrl } from '@/lib/format';
import { cn } from '@/ui';
import { DateTile } from './DateTile';

export interface EventThumbnailProps {
  imageUrl?: string | null;
  imageAlt?: string;
  dateStub: DateStubDisplay;
  muted?: boolean;
  strikethrough?: boolean;
  grayscaleWhenMuted?: boolean;
  className?: string;
}

export function EventThumbnail({
  imageUrl,
  imageAlt = '',
  dateStub,
  muted = false,
  strikethrough = muted,
  grayscaleWhenMuted = false,
  className,
}: EventThumbnailProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const coverUrl =
    isSafeHttpUrl(imageUrl) && failedUrl !== imageUrl ? imageUrl : null;

  if (coverUrl) {
    return (
      <img
        src={coverUrl}
        alt={imageAlt}
        width={80}
        height={80}
        loading="lazy"
        onError={() => setFailedUrl(coverUrl)}
        className={cn(
          'size-20 aspect-square rounded-xl border border-line object-cover',
          grayscaleWhenMuted && muted && 'opacity-70 grayscale',
          className,
        )}
      />
    );
  }

  return (
    <DateTile
      size="card"
      month={dateStub.month}
      day={dateStub.day}
      weekday={dateStub.weekday}
      muted={muted}
      strikethrough={strikethrough}
      className={className}
    />
  );
}
