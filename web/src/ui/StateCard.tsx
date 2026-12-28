import type { ReactNode } from 'react';
import { cn } from './cn';

export type StateCardTone =
  | 'neutral'
  | 'accent'
  | 'mango'
  | 'warning'
  | 'danger';

export type StateCardSurface = 'card' | 'subtle' | 'plain';

export interface StateCardProps {
  icon: ReactNode;
  tone?: StateCardTone;
  surface?: StateCardSurface;
  title: string;
  titleAs?: 'h1' | 'h2' | 'h3' | 'p';
  description?: ReactNode;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  role?: 'status' | 'alert';
  className?: string;
}

const ICON_TONE_CLASSES: Record<StateCardTone, string> = {
  neutral: 'border-line bg-rail text-ink-muted',
  accent: 'border-accent-border bg-accent-soft text-accent-text',
  mango: 'border-mango-border bg-mango-soft text-mango-text',
  warning: 'border-warning-border bg-warning-soft text-warning',
  danger: 'border-danger-border bg-danger-soft text-danger',
};

const SURFACE_CLASSES: Record<StateCardSurface, string> = {
  card: 'tapok-card p-6',
  subtle: 'rounded-2xl border border-line bg-ground p-5',
  plain: 'px-4 py-8',
};

export function StateCard({
  icon,
  tone = 'neutral',
  surface = 'card',
  title,
  titleAs = 'p',
  description,
  action,
  secondaryAction,
  role,
  className,
}: StateCardProps) {
  const Heading = titleAs;

  return (
    <div
      role={role}
      className={cn(
        'flex flex-col items-center space-y-3.5 text-center',
        SURFACE_CLASSES[surface],
        className,
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          'flex size-12 items-center justify-center rounded-2xl border',
          ICON_TONE_CLASSES[tone],
        )}
      >
        {icon}
      </div>

      <div className="max-w-[34ch] space-y-1">
        <Heading
          className={cn(
            'font-bold tracking-[-0.02em] text-ink',
            titleAs === 'h1' ? 'text-xl leading-7' : 'text-base leading-6',
          )}
        >
          {title}
        </Heading>
        {description ? (
          <div className="text-sm leading-5 text-ink-muted">{description}</div>
        ) : null}
      </div>

      {action || secondaryAction ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
}
