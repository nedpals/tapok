import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deriveTimelineScrollState,
  TIMELINE_TOP_BAR_HEIGHT,
  type TimelineSection,
} from './timelineScrollState';

export interface UseTimelineScrollStateOptions {
  enabled: boolean;
  upcomingSectionId: string;
  pastSectionId: string;
  controlsVisible: boolean;
  layoutVersion: string;
}

export function useTimelineScrollState({
  enabled,
  upcomingSectionId,
  pastSectionId,
  controlsVisible,
  layoutVersion,
}: UseTimelineScrollStateOptions) {
  const [activeSection, setActiveSection] =
    useState<TimelineSection>('upcoming');
  const [controlsStuck, setControlsStuck] = useState(false);
  const [controlsHeight, setControlsHeight] = useState(0);

  const stickyControlsRef = useRef<HTMLDivElement | null>(null);
  const jumpLockUntilRef = useRef(0);
  const jumpResetTimerRef = useRef<number | null>(null);

  const getScrollState = useCallback(() => {
    const controlsTop =
      stickyControlsRef.current?.getBoundingClientRect().top ??
      Number.POSITIVE_INFINITY;
    const pastTop =
      document.getElementById(pastSectionId)?.getBoundingClientRect().top ??
      null;
    return deriveTimelineScrollState({
      controlsTop,
      pastTop,
      viewportHeight: window.innerHeight,
      scrollY: window.scrollY,
      scrollHeight: document.documentElement.scrollHeight,
    });
  }, [pastSectionId]);

  useEffect(() => {
    if (!enabled) {
      setActiveSection('upcoming');
      setControlsStuck(false);
      return;
    }

    const handleScroll = () => {
      const next = getScrollState();
      setControlsStuck(next.controlsStuck);
      if (Date.now() < jumpLockUntilRef.current) return;
      setActiveSection(next.activeSection);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [enabled, layoutVersion, controlsHeight, getScrollState]);

  useEffect(() => {
    if (!enabled || !controlsVisible) {
      setControlsHeight(0);
      return;
    }
    const controls = stickyControlsRef.current;
    if (!controls) return;
    const updateHeight = () => {
      setControlsHeight(controls.getBoundingClientRect().height);
    };
    updateHeight();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateHeight);
      return () => window.removeEventListener('resize', updateHeight);
    }
    const observer = new ResizeObserver(updateHeight);
    observer.observe(controls);
    return () => observer.disconnect();
  }, [enabled, controlsVisible, layoutVersion]);

  useEffect(
    () => () => {
      if (jumpResetTimerRef.current !== null) {
        window.clearTimeout(jumpResetTimerRef.current);
      }
    },
    [],
  );

  const jumpToSection = useCallback(
    (section: TimelineSection) => {
      setActiveSection(section);
      jumpLockUntilRef.current = Date.now() + 700;
      const target = document.getElementById(
        section === 'past' ? pastSectionId : upcomingSectionId,
      );
      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target?.scrollIntoView?.({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
      if (jumpResetTimerRef.current !== null) {
        window.clearTimeout(jumpResetTimerRef.current);
      }
      jumpResetTimerRef.current = window.setTimeout(() => {
        jumpResetTimerRef.current = null;
        jumpLockUntilRef.current = 0;
      }, 720);
    },
    [pastSectionId, upcomingSectionId],
  );

  return {
    activeSection,
    controlsStuck,
    stickyControlsRef,
    sectionScrollMarginTop: TIMELINE_TOP_BAR_HEIGHT + controlsHeight + 12,
    jumpToSection,
  };
}
