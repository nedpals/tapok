// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { FastAverageColor } from 'fast-average-color';
import { getFallbackAmbientRgb, useAmbientColor } from './ambientColor';

const ALLOWED_PALETTE = new Set([
  '2,132,199', // Sky
  '217,72,46', // Coral
  '217,119,6', // Mango
  '5,150,105', // Emerald
]);

describe('getFallbackAmbientRgb', () => {
  it('returns deterministic Tapok palette RGB tuples for identical seeds', () => {
    const first = getFallbackAmbientRgb('pycon-davao-2026');
    const second = getFallbackAmbientRgb('pycon-davao-2026');

    expect(first).toEqual(second);
    expect(ALLOWED_PALETTE.has(first.join(','))).toBe(true);
  });

  it('maps empty and varied seeds cleanly onto the fallback palette', () => {
    const seeds = [
      '',
      'davao-js',
      'openajang-meetup',
      'cebu-design-week',
      'manila-rust',
      'iloilo-web',
      'zamboanga-dev',
      'baguio-tech',
    ];

    const seen = new Set<string>();
    for (const seed of seeds) {
      const rgb = getFallbackAmbientRgb(seed);
      expect(rgb).toHaveLength(3);
      const key = rgb.join(',');
      expect(ALLOWED_PALETTE.has(key)).toBe(true);
      seen.add(key);
    }

    expect(seen.size).toBeGreaterThanOrEqual(2);
  });
});

describe('useAmbientColor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns fallback immediately and ready=true when imageUrl is absent or blank', () => {
    const expected = getFallbackAmbientRgb('sample-event');

    const { result: emptyResult } = renderHook(() =>
      useAmbientColor(undefined, 'sample-event'),
    );
    expect(emptyResult.current).toEqual({ rgb: expected, ready: true });

    const { result: nullResult } = renderHook(() =>
      useAmbientColor(null, 'sample-event'),
    );
    expect(nullResult.current).toEqual({ rgb: expected, ready: true });

    const { result: blankResult } = renderHook(() =>
      useAmbientColor('   ', 'sample-event'),
    );
    expect(blankResult.current).toEqual({ rgb: expected, ready: true });
  });

  it('fails silently back to fallback RGB when sampling errors', async () => {
    vi.spyOn(FastAverageColor.prototype, 'getColorAsync').mockRejectedValue(
      new Error('CORS blocked'),
    );

    const expected = getFallbackAmbientRgb('non-cors-event');
    const { result } = renderHook(() =>
      useAmbientColor('https://example.invalid/cover.png', 'non-cors-event'),
    );

    expect(result.current.rgb).toEqual(expected);
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });
    expect(result.current.rgb).toEqual(expected);
  });

  it('caches sampled dominant RGB across mounts for the same image URL', async () => {
    vi.spyOn(FastAverageColor.prototype, 'getColorAsync').mockResolvedValue({
      value: [204, 68, 52, 255],
      rgb: 'rgb(204,68,52)',
      rgba: 'rgba(204,68,52,1)',
      hex: '#cc4434',
      hexa: '#cc4434ff',
      isDark: true,
      isLight: false,
    });

    const url = 'https://example.org/events/pycon-poster.jpg';
    const first = renderHook(() => useAmbientColor(url, 'pycon-davao'));
    await waitFor(() => {
      expect(first.result.current).toEqual({ rgb: [204, 68, 52], ready: true });
    });

    const second = renderHook(() => useAmbientColor(url, 'other-seed'));
    expect(second.result.current).toEqual({ rgb: [204, 68, 52], ready: true });
  });
});
