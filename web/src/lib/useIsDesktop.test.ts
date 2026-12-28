// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DESKTOP_MEDIA_QUERY, useIsDesktop } from './useIsDesktop';

describe('useIsDesktop', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  it('defaults to false when window.matchMedia is unavailable', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const { result } = renderHook(() => useIsDesktop());
    expect(result.current).toBe(false);
  });

  it('tracks initial matches, reacts to change events, and cleans up listeners', () => {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const mediaQuery = {
      matches: true,
      media: DESKTOP_MEDIA_QUERY,
      onchange: null,
      addEventListener: (
        _type: string,
        cb: (event: MediaQueryListEvent) => void,
      ) => {
        listeners.add(cb);
      },
      removeEventListener: (
        _type: string,
        cb: (event: MediaQueryListEvent) => void,
      ) => {
        listeners.delete(cb);
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    };

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) =>
        query === DESKTOP_MEDIA_QUERY
          ? mediaQuery
          : {
              ...mediaQuery,
              matches: false,
              media: query,
              addEventListener: () => {},
              removeEventListener: () => {},
            },
    });

    const { result, unmount } = renderHook(() => useIsDesktop());
    expect(result.current).toBe(true);
    expect(listeners.size).toBe(1);

    act(() => {
      mediaQuery.matches = false;
      for (const cb of listeners) {
        cb({
          matches: false,
          media: DESKTOP_MEDIA_QUERY,
        } as MediaQueryListEvent);
      }
    });
    expect(result.current).toBe(false);

    unmount();
    expect(listeners.size).toBe(0);
  });

  it('supports legacy addListener / removeListener APIs', () => {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const mediaQuery = {
      matches: false,
      media: DESKTOP_MEDIA_QUERY,
      onchange: null,
      addListener: (cb: (event: MediaQueryListEvent) => void) => {
        listeners.add(cb);
      },
      removeListener: (cb: (event: MediaQueryListEvent) => void) => {
        listeners.delete(cb);
      },
      dispatchEvent: () => true,
    };

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: () => mediaQuery,
    });

    const { result, unmount } = renderHook(() => useIsDesktop());
    expect(result.current).toBe(false);
    expect(listeners.size).toBe(1);

    act(() => {
      mediaQuery.matches = true;
      for (const cb of listeners) {
        cb({
          matches: true,
          media: DESKTOP_MEDIA_QUERY,
        } as MediaQueryListEvent);
      }
    });
    expect(result.current).toBe(true);

    unmount();
    expect(listeners.size).toBe(0);
  });
});
