import { useEffect, useState } from 'react';
import { FastAverageColor } from 'fast-average-color';

export type AmbientRgb = readonly [number, number, number];

const FALLBACK_PALETTE: readonly AmbientRgb[] = [
  [2, 132, 199], // Sky
  [217, 72, 46], // Coral
  [217, 119, 6], // Mango
  [5, 150, 105], // Emerald
];

const IGNORED_COLORS: Array<[number, number, number, number, number]> = [
  [255, 255, 255, 255, 38],
  [0, 0, 0, 255, 48],
];

const ambientCache = new Map<string, AmbientRgb>();

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getFallbackAmbientRgb(seed: string): AmbientRgb {
  const index = hashSeed(seed) % FALLBACK_PALETTE.length;
  return FALLBACK_PALETTE[index] ?? FALLBACK_PALETTE[0]!;
}

function isUsableAmbientColor(
  value: readonly [number, number, number, number],
): boolean {
  const [r, g, b, a] = value;
  if (
    !Number.isFinite(r) ||
    !Number.isFinite(g) ||
    !Number.isFinite(b) ||
    a < 128
  ) {
    return false;
  }
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min >= 18;
}

export interface AmbientColorResult {
  rgb: AmbientRgb;
  ready: boolean;
}

export function useAmbientColor(
  imageUrl: string | null | undefined,
  fallbackSeed: string,
): AmbientColorResult {
  const trimmedUrl = imageUrl?.trim() ?? '';
  const fallback = getFallbackAmbientRgb(fallbackSeed);
  const cached = trimmedUrl ? ambientCache.get(trimmedUrl) : undefined;

  const [sampled, setSampled] = useState<{ url: string; rgb: AmbientRgb } | null>(
    null,
  );

  useEffect(() => {
    if (!trimmedUrl || ambientCache.has(trimmedUrl)) {
      return;
    }
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      return;
    }

    let cancelled = false;
    let fac: FastAverageColor | null = null;

    try {
      fac = new FastAverageColor();
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = trimmedUrl;

      fac
        .getColorAsync(img, {
          algorithm: 'dominant',
          ignoredColor: IGNORED_COLORS,
        })
        .then((color) => {
          if (cancelled) {
            return;
          }
          const rgb: AmbientRgb = isUsableAmbientColor(color.value)
            ? [color.value[0], color.value[1], color.value[2]]
            : fallback;
          ambientCache.set(trimmedUrl, rgb);
          setSampled({ url: trimmedUrl, rgb });
        })
        .catch(() => {
          if (cancelled) {
            return;
          }
          ambientCache.set(trimmedUrl, fallback);
          setSampled({ url: trimmedUrl, rgb: fallback });
        });
    } catch {
      ambientCache.set(trimmedUrl, fallback);
      setSampled({ url: trimmedUrl, rgb: fallback });
    }

    return () => {
      cancelled = true;
      try {
        fac?.destroy();
      } catch {
        // Ignore teardown errors in non-browser environments.
      }
    };
  }, [trimmedUrl, fallbackSeed]);

  if (!trimmedUrl) {
    return { rgb: fallback, ready: true };
  }

  if (cached) {
    return { rgb: cached, ready: true };
  }

  if (sampled && sampled.url === trimmedUrl) {
    return { rgb: sampled.rgb, ready: true };
  }

  return { rgb: fallback, ready: false };
}
