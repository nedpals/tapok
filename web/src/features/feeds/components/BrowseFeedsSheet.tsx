import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Compass } from 'lucide-react';
import { formatDisplayDomain } from '@/features/events';
import type { DirectoryFeedEntry, DirectoryFeedRole } from '@/lib/suggestedFeeds';
import {
  Badge,
  Button,
  FilterPill,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  StateCard,
  cn,
} from '@/ui';

export function getDirectoryRoleLabel(
  role: DirectoryFeedRole,
  sourcePlatform?: string,
): string | null {
  if (role === 'publisher') return null;
  if (role === 'converter') {
    const platform = sourcePlatform?.trim();
    return platform ? `Bridged from ${platform}` : 'Bridged feed';
  }
  if (role === 'directory') return 'Directory feed';
  return 'Community feed';
}

export function getDirectoryCardDomain(
  entry: Pick<
    DirectoryFeedEntry,
    'host' | 'websiteUrl' | 'role' | 'sourcePlatform'
  >,
): string | null {
  if (entry.websiteUrl) {
    try {
      const host = new URL(entry.websiteUrl).host;
      if (host) return formatDisplayDomain(host);
    } catch {
      // Fall through to feed host handling if websiteUrl is invalid.
    }
  }
  if (entry.role === 'converter' && entry.sourcePlatform?.trim()) {
    return null;
  }
  const display = formatDisplayDomain(entry.host);
  return display || null;
}

export interface CommunityDirectoryListProps {
  feeds: readonly DirectoryFeedEntry[];
  followedFeedUrls: ReadonlySet<string>;
  pendingFeedUrl?: string | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  retrying?: boolean;
  errorSurface?: 'card' | 'subtle';
  onFollow: (entry: DirectoryFeedEntry) => void;
  onFollowAll?: (entries: readonly DirectoryFeedEntry[]) => void;
  isFollowingAll?: boolean;
  className?: string;
  tagFilterAriaLabel?: string;
}

export function CommunityDirectoryList({
  feeds,
  followedFeedUrls,
  pendingFeedUrl = null,
  loading = false,
  error = null,
  onRetry,
  retrying = false,
  errorSurface = 'subtle',
  onFollow,
  onFollowAll,
  isFollowingAll = false,
  className,
  tagFilterAriaLabel = 'Filter communities by tag',
}: CommunityDirectoryListProps) {
  const [selectedTag, setSelectedTag] = useState<string>('all');

  const tags = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const entry of feeds) {
      for (const rawTag of entry.tags) {
        const trimmed = rawTag.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        list.push(trimmed);
      }
    }
    return list;
  }, [feeds]);

  useEffect(() => {
    if (
      selectedTag !== 'all' &&
      !tags.some((tag) => tag.toLowerCase() === selectedTag.toLowerCase())
    ) {
      setSelectedTag('all');
    }
  }, [selectedTag, tags]);

  const visibleFeeds = useMemo(() => {
    if (selectedTag === 'all') return feeds;
    const target = selectedTag.toLowerCase();
    return feeds.filter((entry) =>
      entry.tags.some((tag) => tag.trim().toLowerCase() === target),
    );
  }, [feeds, selectedTag]);

  const unfollowedFeeds = useMemo(
    () => feeds.filter((entry) => !followedFeedUrls.has(entry.feedUrl)),
    [feeds, followedFeedUrls],
  );

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={cn('space-y-3', className)}
      >
        <span className="sr-only">Loading communities</span>
        {[0, 1].map((index) => (
          <div
            key={index}
            className="tapok-card flex items-start justify-between gap-3 p-4"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-1/2 rounded" />
              <Skeleton className="h-4 w-full rounded" />
              <Skeleton className="h-3.5 w-2/3 rounded" />
            </div>
            <Skeleton className="h-10 w-20 shrink-0 rounded-[10px]" />
          </div>
        ))}
      </div>
    );
  }

  if (error && feeds.length === 0) {
    return (
      <StateCard
        surface={errorSurface}
        tone="warning"
        role="alert"
        icon={<AlertCircle className="size-5" aria-hidden="true" />}
        title="Could not load communities"
        description={error}
        action={
          onRetry ? (
            <Button
              variant="secondary"
              size="sm"
              loading={retrying}
              onClick={onRetry}
              className="min-h-10"
            >
              Retry
            </Button>
          ) : undefined
        }
        className={className}
      />
    );
  }

  return (
    <div className={cn('space-y-3', className)}>
      {tags.length > 0 || (onFollowAll && unfollowedFeeds.length >= 2) ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {tags.length > 0 ? (
            <div
              role="group"
              aria-label={tagFilterAriaLabel}
              className="flex flex-wrap items-center gap-2"
            >
              <FilterPill
                active={selectedTag === 'all'}
                onClick={() => setSelectedTag('all')}
              >
                All
              </FilterPill>

              {tags.map((tag) => {
                const active = selectedTag.toLowerCase() === tag.toLowerCase();
                return (
                  <FilterPill
                    key={tag.toLowerCase()}
                    active={active}
                    onClick={() => setSelectedTag(tag)}
                  >
                    {tag}
                  </FilterPill>
                );
              })}
            </div>
          ) : (
            <span />
          )}

          {onFollowAll && unfollowedFeeds.length >= 2 ? (
            <Button
              variant="secondary"
              size="sm"
              loading={isFollowingAll}
              disabled={Boolean(pendingFeedUrl)}
              onClick={() => onFollowAll(unfollowedFeeds)}
              className="min-h-10 shrink-0"
            >
              <span>Follow all</span>
            </Button>
          ) : null}
        </div>
      ) : null}

      {visibleFeeds.length === 0 ? (
        <StateCard
          surface="subtle"
          tone="neutral"
          icon={<Compass className="size-5" />}
          title="No communities match this tag"
          description="Try another tag or view all communities."
          action={
            selectedTag !== 'all' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedTag('all')}
                className="min-h-10"
              >
                Show all
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="space-y-3">
          {visibleFeeds.map((entry) => {
            const isFollowed = followedFeedUrls.has(entry.feedUrl);
            const isFollowingThis = pendingFeedUrl === entry.feedUrl;
            const displayDomain = getDirectoryCardDomain(entry);
            const roleLabel = getDirectoryRoleLabel(
              entry.role,
              entry.sourcePlatform,
            );

            return (
              <li
                key={entry.id}
                className="tapok-card flex items-start justify-between gap-3 p-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold leading-snug text-ink">
                      {entry.title}
                    </span>
                    {entry.isSample ? (
                      <Badge tone="mango">Demo</Badge>
                    ) : null}
                  </div>
                  {entry.description ? (
                    <p className="text-sm leading-5 text-ink-muted">
                      {entry.description}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-4 text-ink-subtle">
                    {displayDomain ? (
                      <span className="truncate">{displayDomain}</span>
                    ) : null}
                    {displayDomain && roleLabel ? (
                      <span aria-hidden="true">·</span>
                    ) : null}
                    {roleLabel ? <span>{roleLabel}</span> : null}
                    {entry.tags.length > 0 ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        {entry.tags.map((tag) => (
                          <span key={tag} className="text-ink-subtle">
                            #{tag}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="shrink-0 pt-0.5">
                  {isFollowed ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled
                      aria-label={`Following ${entry.title}`}
                      className="min-h-10"
                    >
                      <Check
                        className="size-4 text-positive"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>Following</span>
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={isFollowingThis}
                      disabled={isFollowingAll}
                      aria-label={`Follow ${entry.title}`}
                      onClick={() => onFollow(entry)}
                      className="min-h-10"
                    >
                      <span>Follow</span>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export interface BrowseFeedsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  feeds: readonly DirectoryFeedEntry[];
  followedFeedUrls: ReadonlySet<string>;
  pendingFeedUrl?: string | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  retrying?: boolean;
  onFollow: (entry: DirectoryFeedEntry) => void;
  onFollowAll?: (entries: readonly DirectoryFeedEntry[]) => void;
  isFollowingAll?: boolean;
  title?: string;
  description?: string;
}

export function BrowseFeedsSheet({
  open,
  onOpenChange,
  feeds,
  followedFeedUrls,
  pendingFeedUrl = null,
  loading = false,
  error = null,
  onRetry,
  retrying = false,
  onFollow,
  onFollowAll,
  isFollowingAll = false,
  title = 'Browse communities',
  description = 'Follow local organizers and community event feeds, including bridged listings from other platforms.',
}: BrowseFeedsSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel="Close browse communities">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>

        <CommunityDirectoryList
          feeds={feeds}
          followedFeedUrls={followedFeedUrls}
          pendingFeedUrl={pendingFeedUrl}
          loading={loading}
          error={error}
          onRetry={onRetry}
          retrying={retrying}
          onFollow={onFollow}
          onFollowAll={onFollowAll}
          isFollowingAll={isFollowingAll}
          className="mt-4"
        />
      </SheetContent>
    </Sheet>
  );
}
