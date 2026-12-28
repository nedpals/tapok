import type { ReactNode } from 'react';
import { ChevronLeft, WifiOff } from 'lucide-react';
import { Badge } from './Badge';
import { cn } from './cn';

export function HeaderRibbon() {
  return (
    <span
      aria-hidden="true"
      className="tapok-header-ribbon pointer-events-none absolute inset-x-0 top-0 h-[2px]"
    />
  );
}

export interface OfflineBadgeProps {
  className?: string;
}

export function OfflineBadge({ className }: OfflineBadgeProps) {
  return (
    <Badge tone="warning" className={cn('gap-1', className)}>
      <WifiOff className="size-3.5" aria-hidden="true" />
      <span>Offline</span>
    </Badge>
  );
}

export interface BackPillProps {
  onClick: () => void;
  children: ReactNode;
  compact?: boolean;
  className?: string;
}

export function BackPill({
  onClick,
  children,
  compact = false,
  className,
}: BackPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'tapok-clay-secondary inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 pl-2 font-semibold text-ink transition-[background,box-shadow,color,border-color,transform] duration-[var(--dur-press)] ease-[var(--ease-out-expo)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [@media(pointer:coarse)]:min-h-10',
        compact ? 'text-xs' : 'text-sm',
        className,
      )}
    >
      <ChevronLeft
        className={compact ? 'size-4' : 'size-[18px]'}
        strokeWidth={2}
        aria-hidden="true"
      />
      <span>{children}</span>
    </button>
  );
}

export interface SubpageHeaderProps {
  backLabel: ReactNode;
  onBack: () => void;
  children?: ReactNode;
}

export function SubpageHeader({
  backLabel,
  onBack,
  children,
}: SubpageHeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-14 shrink-0 border-b border-line bg-canvas/90 backdrop-blur-md">
      <HeaderRibbon />
      <div className="mx-auto flex h-full w-full items-center justify-between gap-2 px-4 md:max-w-[760px] md:px-6">
        <BackPill onClick={onBack}>{backLabel}</BackPill>
        {children ? (
          <div className="flex shrink-0 items-center gap-2">{children}</div>
        ) : null}
      </div>
    </header>
  );
}
