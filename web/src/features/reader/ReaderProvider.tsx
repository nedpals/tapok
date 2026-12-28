import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onlineManager,
  useQueryClient,
} from '@tanstack/react-query';
import type { ReaderEngine } from './store';
import type { TapokBackupV1 } from './types';
import { readerKeys, useReaderSnapshot } from './queries';
import { useRefreshAllMutation } from './mutations';

export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_STORAGE_KEY = 'tapok:theme';
const AUTO_REFRESH_THROTTLE_MS = 60_000;

function readInitialTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored;
    }
  } catch {
    // Ignore storage errors (private mode, etc.).
  }
  return 'system';
}

function applyThemePreference(theme: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  if (theme === 'light') {
    root.classList.add('light');
  } else if (theme === 'dark') {
    root.classList.add('dark');
  }
}

export interface ReaderContextValue {
  engine: ReaderEngine;
  isOnline: boolean;
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  now: Date;
  bumpClock: () => void;
  exportBackup: () => TapokBackupV1;
  exportOpml: () => string;
}

const ReaderContext = createContext<ReaderContextValue | null>(null);

export interface ReaderProviderProps {
  engine: ReaderEngine;
  children: ReactNode;
  disableAutoRefresh?: boolean;
  nowOverride?: Date;
}

function AutoRefreshObserver({
  disableAutoRefresh,
}: {
  disableAutoRefresh: boolean;
}) {
  const { engine, isOnline } = useReader();
  const snapshot = useReaderSnapshot();
  const refreshAllMutation = useRefreshAllMutation();
  const lastAutoRefreshAtRef = useRef<number>(0);

  useEffect(() => {
    if (disableAutoRefresh || !snapshot.loaded || !isOnline) return;

    const triggerIfDue = () => {
      const current = engine.getSnapshot();
      const hasItems = current.events.length > 0 || current.feeds.length > 0;
      if (!hasItems) return;
      const nowMs = Date.now();
      if (nowMs - lastAutoRefreshAtRef.current < AUTO_REFRESH_THROTTLE_MS) {
        return;
      }
      lastAutoRefreshAtRef.current = nowMs;
      refreshAllMutation.mutate({ onlyStale: true });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerIfDue();
      }
    };

    triggerIfDue();
    window.addEventListener('focus', triggerIfDue);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', triggerIfDue);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    disableAutoRefresh,
    snapshot.loaded,
    isOnline,
    engine,
    refreshAllMutation.mutate,
  ]);

  return null;
}

export function ReaderProvider({
  engine,
  children,
  disableAutoRefresh = false,
  nowOverride,
}: ReaderProviderProps) {
  const queryClient = useQueryClient();

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [theme, setThemeState] = useState<ThemePreference>(readInitialTheme);
  const [clockTick, setClockTick] = useState<number>(() => Date.now());

  const bumpClock = useCallback(() => {
    setClockTick(Date.now());
  }, []);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next);
    applyThemePreference(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  useEffect(() => {
    applyThemePreference(theme);
  }, [theme]);

  // Keep React Query's snapshot cache synchronized with every ReaderEngine update.
  useEffect(() => {
    const initial = engine.getSnapshot();
    if (initial.loaded) {
      queryClient.setQueryData(readerKeys.snapshot(), initial);
    }
    const unsubscribe = engine.subscribe((next) => {
      queryClient.setQueryData(readerKeys.snapshot(), next);
    });
    return unsubscribe;
  }, [engine, queryClient]);

  // Sync browser connectivity with both local UI state and React Query's onlineManager.
  useEffect(() => {
    const syncOnline = (nextOnline: boolean) => {
      setIsOnline(nextOnline);
      onlineManager.setOnline(nextOnline);
    };

    syncOnline(typeof navigator === 'undefined' ? true : navigator.onLine);

    const handleOnline = () => syncOnline(true);
    const handleOffline = () => syncOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Refresh relative timestamps every minute.
  useEffect(() => {
    if (nowOverride) return;
    const timer = window.setInterval(() => setClockTick(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [nowOverride]);

  const now = useMemo(
    () => nowOverride ?? new Date(clockTick),
    [nowOverride, clockTick],
  );

  const exportBackup = useCallback(() => engine.exportBackup(), [engine]);
  const exportOpml = useCallback(() => engine.exportOpml(), [engine]);

  const value = useMemo<ReaderContextValue>(
    () => ({
      engine,
      isOnline,
      theme,
      setTheme,
      now,
      bumpClock,
      exportBackup,
      exportOpml,
    }),
    [engine, isOnline, theme, setTheme, now, bumpClock, exportBackup, exportOpml],
  );

  return (
    <ReaderContext.Provider value={value}>
      <AutoRefreshObserver disableAutoRefresh={disableAutoRefresh} />
      {children}
    </ReaderContext.Provider>
  );
}

export function useReader(): ReaderContextValue {
  const ctx = useContext(ReaderContext);
  if (!ctx) {
    throw new Error('useReader must be used inside ReaderProvider.');
  }
  return ctx;
}
