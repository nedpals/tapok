import type { ComponentProps, ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronRight } from 'lucide-react';
import { cn } from './cn';

export const DisclosureRoot = Collapsible.Root;

export interface DisclosureTriggerProps
  extends Omit<ComponentProps<typeof Collapsible.Trigger>, 'className'> {
  className?: string;
  children: ReactNode;
}

export function DisclosureTrigger({
  className,
  children,
  ...props
}: DisclosureTriggerProps) {
  return (
    <Collapsible.Trigger
      className={cn(
        'group flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] py-2 text-left text-sm font-medium text-ink',
        'transition-colors duration-150 hover:text-accent',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        '[@media(pointer:coarse)]:min-h-11',
        className,
      )}
      {...props}
    >
      <span className="flex min-w-0 items-center gap-2">
        <ChevronRight
          className="size-4 shrink-0 text-ink-muted transition-transform duration-[200ms] ease-[var(--ease-out-expo)] group-data-[panel-open]:rotate-90 motion-reduce:transition-none"
          aria-hidden="true"
        />
        <span className="truncate">{children}</span>
      </span>
    </Collapsible.Trigger>
  );
}

export interface DisclosurePanelProps
  extends Omit<ComponentProps<typeof Collapsible.Panel>, 'className'> {
  className?: string;
}

export function DisclosurePanel({
  className,
  ...props
}: DisclosurePanelProps) {
  return (
    <Collapsible.Panel
      className={cn(
        'h-[var(--collapsible-panel-height)] overflow-hidden text-sm text-ink-muted',
        'transition-[height,opacity] duration-[220ms] ease-[var(--ease-out-expo)]',
        'data-[ending-style]:duration-[160ms] data-[ending-style]:ease-[var(--ease-in-exit)]',
        'data-[starting-style]:h-0 data-[starting-style]:opacity-0',
        'data-[ending-style]:h-0 data-[ending-style]:opacity-0',
        'motion-reduce:transition-opacity motion-reduce:duration-[120ms]',
        className,
      )}
      {...props}
    />
  );
}

export interface DisclosureProps {
  title: ReactNode;
  meta?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  triggerClassName?: string;
  panelClassName?: string;
  children: ReactNode;
}

export function Disclosure({
  title,
  meta,
  defaultOpen = false,
  open,
  onOpenChange,
  className,
  triggerClassName,
  panelClassName,
  children,
}: DisclosureProps) {
  return (
    <Collapsible.Root
      defaultOpen={defaultOpen}
      open={open}
      onOpenChange={(next) => onOpenChange?.(next)}
      className={cn('rounded-[var(--radius-panel)]', className)}
    >
      <Collapsible.Trigger
        className={cn(
          'group flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] py-2 text-left text-sm font-medium text-ink',
          'transition-colors duration-150 hover:text-accent',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
          '[@media(pointer:coarse)]:min-h-11',
          triggerClassName,
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <ChevronRight
            className="size-4 shrink-0 text-ink-muted transition-transform duration-[200ms] ease-[var(--ease-out-expo)] group-data-[panel-open]:rotate-90 motion-reduce:transition-none"
            aria-hidden="true"
          />
          <span className="truncate">{title}</span>
        </span>
        {meta ? <span className="shrink-0 text-xs font-normal text-ink-muted tabular">{meta}</span> : null}
      </Collapsible.Trigger>
      <DisclosurePanel className={cn('pl-6 pb-2 pt-1', panelClassName)}>
        {children}
      </DisclosurePanel>
    </Collapsible.Root>
  );
}
