import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type BadgeTone =
  | 'neutral'
  | 'accent'
  | 'positive'
  | 'warning'
  | 'danger'
  | 'coral'
  | 'mango';

const toneStyles: Record<BadgeTone, string> = {
  neutral: 'border-line bg-subtle text-ink-muted',
  accent: 'border-accent-border bg-accent-soft text-accent-text',
  positive: 'border-positive-border bg-positive-soft text-positive-text',
  warning: 'border-warning-border bg-warning-soft text-warning',
  danger: 'border-danger-border bg-danger-soft text-danger',
  coral: 'border-coral-border bg-coral-soft text-coral-text',
  mango: 'border-mango-border bg-mango-soft text-mango-text',
};

const dotStyles: Record<BadgeTone, string> = {
  neutral: 'bg-ink-subtle',
  accent: 'bg-accent',
  positive: 'bg-positive',
  warning: 'bg-warning-icon',
  danger: 'bg-danger',
  coral: 'bg-coral',
  mango: 'bg-mango',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
}

export function Badge({
  tone = 'neutral',
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-4',
        toneStyles[tone],
        className,
      )}
      {...props}
    >
      {dot ? (
        <span
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            dotStyles[tone],
            tone === 'positive' && 'tapok-live-dot',
          )}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}
