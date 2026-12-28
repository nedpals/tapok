import { describe, expect, it } from 'vitest';
import { deriveTimelineScrollState } from './timelineScrollState';

describe('deriveTimelineScrollState', () => {
  it('tracks whether the sticky controls have reached the top bar', () => {
    const atTop = deriveTimelineScrollState({
      controlsTop: 240,
      pastTop: 700,
      viewportHeight: 844,
      scrollY: 0,
      scrollHeight: 2000,
    });
    expect(atTop).toEqual({ controlsStuck: false, activeSection: 'upcoming' });

    const stuck = deriveTimelineScrollState({
      controlsTop: 56,
      pastTop: 700,
      viewportHeight: 844,
      scrollY: 200,
      scrollHeight: 2000,
    });
    expect(stuck).toEqual({ controlsStuck: true, activeSection: 'upcoming' });
  });

  it('switches to past when the past section crosses the threshold or the page reaches bottom', () => {
    const thresholdCrossed = deriveTimelineScrollState({
      controlsTop: 56,
      pastTop: 480,
      viewportHeight: 844,
      scrollY: 300,
      scrollHeight: 2000,
    });
    expect(thresholdCrossed.activeSection).toBe('past');

    const bottomReached = deriveTimelineScrollState({
      controlsTop: 56,
      pastTop: 900,
      viewportHeight: 844,
      scrollY: 1156,
      scrollHeight: 2000,
    });
    expect(bottomReached.activeSection).toBe('past');
  });

  it('stays upcoming when there is no past section', () => {
    const state = deriveTimelineScrollState({
      controlsTop: 56,
      pastTop: null,
      viewportHeight: 844,
      scrollY: 1000,
      scrollHeight: 2000,
    });
    expect(state).toEqual({ controlsStuck: true, activeSection: 'upcoming' });
  });
});
