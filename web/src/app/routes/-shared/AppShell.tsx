import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Plus, RefreshCw, Settings } from 'lucide-react';
import { AddLinkSheet } from '@/features/import';
import {
  readerKeys,
  useIsRefreshingAll,
  useReader,
  useReaderSnapshot,
  useRefreshAllMutation,
  writeCachedDiscoverResponse,
} from '@/features/reader';
import { useIsDesktop } from '@/lib/useIsDesktop';
import {
  Button,
  HeaderRibbon,
  OfflineBadge,
  buttonClassName,
  cn,
  useToastManager,
} from '@/ui';
import { TapokMark } from './TapokMark';

export type ActiveRoute =
  | 'following'
  | 'saved'
  | 'event'
  | 'settings'
  | 'subscriptions';

function PrimaryNav({
  activeRoute,
  unreadUpdatesCount,
  variant,
}: {
  activeRoute: ActiveRoute;
  unreadUpdatesCount: number;
  variant: 'header' | 'dock';
}) {
  const isHeader = variant === 'header';

  return (
    <nav
      aria-label="Primary navigation"
      className={cn(
        'relative flex items-center rounded-full p-1',
        isHeader
          ? 'tapok-clay-tray hidden w-[252px] min-w-0 shrink-0 md:flex'
          : 'tapok-clay-dock pointer-events-auto flex-1',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'tapok-clay-pill-active pointer-events-none absolute bottom-1 left-1 top-1 z-0 w-[calc(50%-0.25rem)] rounded-full transition-transform duration-[240ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none',
          activeRoute === 'saved' ? 'translate-x-full' : 'translate-x-0',
        )}
      />
      <Link
        to="/"
        aria-current={activeRoute === 'following' ? 'page' : undefined}
        className={cn(
          'relative z-10 inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-colors duration-[180ms] ease-[var(--ease-out-expo)]',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
          isHeader ? 'min-h-8 px-2.5' : 'min-h-10',
          activeRoute === 'following'
            ? 'text-[var(--clay-pill-active-ink)]'
            : 'text-ink-muted hover:text-ink',
        )}
      >
        <span>Discover</span>
      </Link>

      <Link
        to="/saved"
        aria-current={activeRoute === 'saved' ? 'page' : undefined}
        aria-label={
          unreadUpdatesCount > 0
            ? `My Events, ${unreadUpdatesCount} unread ${
                unreadUpdatesCount === 1 ? 'update' : 'updates'
              }`
            : undefined
        }
        className={cn(
          'relative z-10 inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-colors duration-[180ms] ease-[var(--ease-out-expo)]',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
          isHeader ? 'min-h-8 px-2.5' : 'min-h-10',
          activeRoute === 'saved'
            ? 'text-[var(--clay-pill-active-ink)]'
            : 'text-ink-muted hover:text-ink',
        )}
      >
        <span>My Events</span>
        {unreadUpdatesCount > 0 ? (
          <span
            aria-label={`${unreadUpdatesCount} unread updates`}
            className="tabular inline-flex min-w-5 items-center justify-center rounded-full bg-accent-soft px-1.5 py-0.5 text-xs font-semibold leading-none text-accent"
          >
            {unreadUpdatesCount}
          </span>
        ) : null}
      </Link>
    </nav>
  );
}

export interface AppShellProps {
  activeRoute: ActiveRoute;
  autoInspectUrl?: string | null;
  onClearAutoInspectUrl?: () => void;
  children: ReactNode;
}

export function AppShell({
  activeRoute,
  autoInspectUrl,
  onClearAutoInspectUrl,
  children,
}: AppShellProps) {
  const { engine, isOnline } = useReader();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const snapshot = useReaderSnapshot();
  const isRefreshingAll = useIsRefreshingAll();
  const refreshAllMutation = useRefreshAllMutation();
  const toast = useToastManager();
  const isDesktop = useIsDesktop();
  const [isRefreshingDiscover, setIsRefreshingDiscover] = useState(false);
  const [addSheet, setAddSheet] = useState<
    { open: false } | { open: true; initialUrl: string | null }
  >({ open: false });
  const lastHandledAutoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!autoInspectUrl || !autoInspectUrl.trim()) {
      lastHandledAutoUrlRef.current = null;
      return;
    }
    const trimmed = autoInspectUrl.trim();
    if (lastHandledAutoUrlRef.current === trimmed) return;
    lastHandledAutoUrlRef.current = trimmed;
    setAddSheet({ open: true, initialUrl: trimmed });
  }, [autoInspectUrl]);

  const unreadUpdatesCount = useMemo(
    () =>
      snapshot.events.filter(
        (record) =>
          record.conflict !== null ||
          record.revisions.some((rev) => !rev.acknowledged),
      ).length,
    [snapshot.events],
  );

  const hasSavedItems =
    snapshot.events.length > 0 || snapshot.feeds.length > 0;
  const showRefreshButton = hasSavedItems || activeRoute === 'following';
  const isRefreshing = isRefreshingAll || isRefreshingDiscover;

  const handleRefreshAll = async () => {
    if (!isOnline) {
      toast.add({ title: 'You are offline', type: 'warning' });
      return;
    }

    const shouldRefreshDiscover = activeRoute === 'following';
    try {
      if (shouldRefreshDiscover) {
        setIsRefreshingDiscover(true);
      }

      const [savedResult, discoverResult] = await Promise.all([
        hasSavedItems
          ? refreshAllMutation.mutateAsync({ onlyStale: false })
          : Promise.resolve(null),
        shouldRefreshDiscover
          ? engine
              .fetchDiscover({ force: true })
              .then((data) => {
                writeCachedDiscoverResponse(data);
                queryClient.setQueryData(readerKeys.discover(), data);
                return data;
              })
              .catch((err) => {
                if (!hasSavedItems) throw err;
                return null;
              })
          : Promise.resolve(null),
      ]);

      if (savedResult) {
        toast.add({
          title: `Checked ${savedResult.refreshedEvents} events and ${savedResult.refreshedFeeds} feeds`,
          type: 'success',
        });
      } else if (discoverResult) {
        toast.add({
          title: 'Refreshed Davao events',
          type: 'success',
        });
      }
    } catch (error) {
      toast.add({
        title:
          error instanceof Error
            ? error.message
            : shouldRefreshDiscover && !hasSavedItems
              ? 'Could not refresh Davao events'
              : 'Could not refresh saved items',
        type: 'error',
      });
    } finally {
      if (shouldRefreshDiscover) {
        setIsRefreshingDiscover(false);
      }
    }
  };

  const handleSheetNavigated = () => {
    setAddSheet({ open: false });
  };

  const handleOpenAddSheet = () => {
    setAddSheet({ open: true, initialUrl: null });
  };

  const handleAddSheetOpenChange = (open: boolean) => {
    if (!open) {
      setAddSheet({ open: false });
      if (autoInspectUrl) {
        onClearAutoInspectUrl?.();
      }
      return;
    }
    setAddSheet((previous) =>
      previous.open ? previous : { open: true, initialUrl: null },
    );
  };

  const isSubPage =
    activeRoute === 'event' ||
    activeRoute === 'settings' ||
    activeRoute === 'subscriptions';
  const showBottomDock = !isSubPage;

  return (
    <div className="min-h-dvh bg-rail text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
      >
        Skip to main content
      </a>
      <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col bg-ground sm:border-x sm:border-line md:max-w-[960px]">
        {!isSubPage ? (
          <header className="sticky top-0 z-30 h-14 shrink-0 border-b border-line bg-canvas/90 backdrop-blur-md">
            <HeaderRibbon />
            <div className="mx-auto flex h-full w-full items-center justify-between gap-2 px-4 md:max-w-[760px] md:gap-3 md:px-6">
              <Link
                to="/"
                className="flex shrink-0 items-center gap-2.5 rounded-[var(--radius-control)] py-1 pr-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <TapokMark className="size-7 shrink-0 rounded-[8px] shadow-[0_1px_2px_rgb(13_27_42/0.16)]" />
                <span className="text-[17px] font-extrabold tracking-[-0.025em] text-ink">
                  Tapok
                </span>
              </Link>

              {isDesktop ? (
                <PrimaryNav
                  activeRoute={activeRoute}
                  unreadUpdatesCount={unreadUpdatesCount}
                  variant="header"
                />
              ) : null}

              <div className="flex shrink-0 items-center gap-2">
                {!isOnline ? <OfflineBadge /> : null}

                {isDesktop ? (
                  <Button
                    variant="primary"
                    size="sm"
                    shape="pill"
                    onClick={handleOpenAddSheet}
                    className="hidden shrink-0 whitespace-nowrap md:inline-flex"
                  >
                    <Plus
                      className="size-4"
                      strokeWidth={2.25}
                      aria-hidden="true"
                    />
                    <span>Add link</span>
                  </Button>
                ) : null}

                {showRefreshButton ? (
                  <Button
                    variant="secondary"
                    size="icon"
                    shape="pill"
                    loading={isRefreshing}
                    onClick={() => void handleRefreshAll()}
                    aria-label="Refresh all"
                    className="text-ink-muted hover:text-ink"
                  >
                    {!isRefreshing ? (
                      <RefreshCw
                        className="size-5"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    ) : null}
                  </Button>
                ) : null}

                <Link
                  to="/settings"
                  search={{
                    from: activeRoute === 'saved' ? 'saved' : 'following',
                  }}
                  aria-label="Settings and backup"
                  className={buttonClassName({
                    variant: 'secondary',
                    size: 'icon',
                    shape: 'pill',
                    className: 'text-ink-muted hover:text-ink',
                  })}
                >
                  <Settings className="size-5" strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </header>
        ) : null}

        <main
          id="main-content"
          className={cn('flex-1', showBottomDock && 'pb-24 md:pb-10')}
        >
          {children}
        </main>
      </div>

      {showBottomDock && !isDesktop ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto h-24 w-full max-w-[460px] bg-gradient-to-t from-ground via-ground/85 to-transparent md:hidden"
          />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
            <div className="mx-auto flex w-full max-w-[428px] items-center justify-between gap-2.5">
              <PrimaryNav
                activeRoute={activeRoute}
                unreadUpdatesCount={unreadUpdatesCount}
                variant="dock"
              />

              <button
                type="button"
                onClick={handleOpenAddSheet}
                aria-label="Add link"
                className="tapok-clay-primary pointer-events-auto inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-accent-ink shadow-[var(--shadow-overlay)] transition-[background,box-shadow,color,border-color,transform] duration-[var(--dur-press)] ease-[var(--ease-out-expo)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <Plus className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      ) : null}

      <AddLinkSheet
        open={addSheet.open}
        onOpenChange={handleAddSheetOpenChange}
        onNavigated={handleSheetNavigated}
        from={activeRoute === 'saved' ? 'saved' : 'following'}
        initialUrl={addSheet.open ? addSheet.initialUrl : null}
        onSubscribedFeed={onClearAutoInspectUrl}
        onBrowseCommunities={() => {
          setAddSheet({ open: false });
          void navigate({ to: '/', search: { view: 'following' } });
        }}
      />
    </div>
  );
}
