import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';

export interface FilterPillProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  active?: boolean;
  children: ReactNode;
}

export function FilterPill({
  active = false,
  className,
  children,
  type = 'button',
  ...props
}: FilterPillProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(
        'inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-full px-3.5 text-sm font-medium transition-all duration-150',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        active
          ? 'tapok-clay-pill-active'
          : 'tapok-clay-secondary text-ink-muted hover:text-ink',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
