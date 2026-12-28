export const DEFAULT_SAMPLE_EVENT_URL =
  import.meta.env.VITE_SAMPLE_EVENT_URL ||
  'https://openajang.nedpals.xyz/examples/pycon-davao-2026.openajang.json';

export function getDemoOrigin(): string {
  return typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'http://localhost:4321';
}

export function getDefaultSampleFeedUrl(): string {
  if (import.meta.env.VITE_SAMPLE_FEED_URL) {
    return import.meta.env.VITE_SAMPLE_FEED_URL;
  }
  return `${getDemoOrigin()}/demo/events.atom`;
}
