export type TimelineSection = 'upcoming' | 'past';

export const TIMELINE_TOP_BAR_HEIGHT = 56;
export const TIMELINE_SCROLL_SPY_THRESHOLD = 120;

export interface TimelineScrollMetrics {
  controlsTop: number;
  pastTop: number | null;
  viewportHeight: number;
  scrollY: number;
  scrollHeight: number;
  topBarHeight?: number;
}

export interface TimelineScrollState {
  controlsStuck: boolean;
  activeSection: TimelineSection;
}

export function deriveTimelineScrollState({
  controlsTop,
  pastTop,
  viewportHeight,
  scrollY,
  scrollHeight,
  topBarHeight = TIMELINE_TOP_BAR_HEIGHT,
}: TimelineScrollMetrics): TimelineScrollState {
  const controlsStuck = controlsTop <= topBarHeight + 1;

  if (pastTop === null) {
    return { controlsStuck, activeSection: 'upcoming' };
  }

  const threshold = Math.max(
    TIMELINE_SCROLL_SPY_THRESHOLD,
    viewportHeight * 0.6,
  );
  const scrollable = scrollHeight > viewportHeight + 4;
  const atPageBottom =
    scrollable && viewportHeight + scrollY >= scrollHeight - 8;

  return {
    controlsStuck,
    activeSection:
      pastTop <= threshold || atPageBottom ? 'past' : 'upcoming',
  };
}
