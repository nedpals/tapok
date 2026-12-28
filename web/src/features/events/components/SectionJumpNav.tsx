import { cn } from '@/ui';
import type { TimelineSection } from '../timelineScrollState';

export interface SectionJumpNavProps {
  activeSection: TimelineSection;
  onJump: (section: TimelineSection) => void;
  upcomingId: string;
  pastId: string;
  pastCount: number;
  ariaLabel: string;
}

export function SectionJumpNav({
  activeSection,
  onJump,
  upcomingId,
  pastId,
  pastCount,
  ariaLabel,
}: SectionJumpNavProps) {
  const buttonClassName = (active: boolean) =>
    cn(
      'relative -mb-px inline-flex min-h-9 cursor-pointer select-none items-center justify-center gap-1 whitespace-nowrap border-b-2 px-1 text-sm transition-colors duration-150',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [@media(pointer:coarse)]:min-h-10',
      active
        ? 'border-accent font-semibold text-accent-text'
        : 'border-transparent font-medium text-ink-muted hover:text-ink',
    );

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex w-full items-center gap-5 border-b border-line"
    >
      <button
        type="button"
        aria-current={activeSection === 'upcoming' ? 'location' : undefined}
        aria-controls={upcomingId}
        onClick={() => onJump('upcoming')}
        className={buttonClassName(activeSection === 'upcoming')}
      >
        Upcoming
      </button>
      <button
        type="button"
        aria-current={activeSection === 'past' ? 'location' : undefined}
        aria-controls={pastId}
        onClick={() => onJump('past')}
        className={buttonClassName(activeSection === 'past')}
      >
        <span>Past</span>{' '}
        <span className="tabular">{`(${pastCount})`}</span>
      </button>
    </div>
  );
}
