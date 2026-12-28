import type { ParsedAtomFeed } from '@shared/contracts';
import { ExternalLink } from 'lucide-react';
import { formatDisplayDomain } from '@/features/events/display';
import { feedSourceHost } from '@/features/reader/normalizeEntry';
import { cn } from '@/ui';

export interface FeedSummaryProps {
  feed: ParsedAtomFeed;
  variant?: 'inline' | 'sheet';
  websiteUrl?: string | null;
  className?: string;
}

export function FeedSummary({
  feed,
  variant = 'inline',
  websiteUrl = null,
  className,
}: FeedSummaryProps) {
  const domain = formatDisplayDomain(feedSourceHost(feed));
  const title = feed.title ?? domain;
  const eventCount = `${feed.entries.length} ${
    feed.entries.length === 1 ? 'event' : 'events'
  }`;

  if (variant === 'inline') {
    return (
      <div className={cn('min-w-0 space-y-1', className)}>
        <h3 className="truncate text-sm font-semibold text-ink">
          {title}
        </h3>
        <p className="tabular truncate text-xs text-ink-muted">
          {domain} · {eventCount}
        </p>
      </div>
    );
  }

  return (
    <div className={cn('min-w-0 space-y-1.5', className)}>
      <h2 className="text-xl font-bold leading-snug tracking-[-0.02em] text-ink">
        {title}
      </h2>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
        <span>{domain}</span>
        <span aria-hidden="true" className="text-ink-subtle">
          ·
        </span>
        <span className="tabular">{eventCount}</span>
        {websiteUrl ? (
          <>
            <span aria-hidden="true" className="text-ink-subtle">
              ·
            </span>
            <a
              href={websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-accent-text hover:text-accent-hover"
            >
              <span>Website</span>
              <ExternalLink
                className="size-4"
                strokeWidth={2}
                aria-hidden="true"
              />
            </a>
          </>
        ) : null}
      </div>
    </div>
  );
}
