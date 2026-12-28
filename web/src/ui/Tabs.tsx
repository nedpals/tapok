import type { ComponentProps, ReactNode } from 'react';
import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import { cn } from './cn';

export const Tabs = BaseTabs.Root;
export const TabsIndicator = BaseTabs.Indicator;

export interface TabsListProps
  extends Omit<ComponentProps<typeof BaseTabs.List>, 'className'> {
  className?: string;
}

export function TabsList({ className, children, ...props }: TabsListProps) {
  return (
    <BaseTabs.List
      className={cn(
        'tapok-clay-tray relative inline-flex items-center gap-1 rounded-[12px] p-1',
        className,
      )}
      {...props}
    >
      <BaseTabs.Indicator
        renderBeforeHydration
        className="tapok-clay-pill-active pointer-events-none absolute left-0 top-0 z-0 h-[var(--active-tab-height)] w-[var(--active-tab-width)] translate-x-[var(--active-tab-left)] translate-y-[var(--active-tab-top)] rounded-[8px] transition-[transform,width] duration-[240ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none"
      />
      {children}
    </BaseTabs.List>
  );
}

export interface TabsTabProps
  extends Omit<ComponentProps<typeof BaseTabs.Tab>, 'className'> {
  count?: number;
  className?: string;
  children: ReactNode;
}

export function TabsTab({ count, className, children, ...props }: TabsTabProps) {
  return (
    <BaseTabs.Tab
      className={cn(
        'tapok-clay-tab relative z-10 inline-flex min-h-9 cursor-pointer select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-transparent px-3.5 text-sm font-medium leading-none text-ink-muted',
        'transition-colors duration-150',
        'hover:text-ink',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        'data-[active]:font-semibold data-[active]:text-[var(--clay-pill-active-ink)]',
        'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
        '[@media(pointer:coarse)]:min-h-10',
        className,
      )}
      {...props}
    >
      <span>{children}</span>
      {typeof count === 'number' ? (
        <span
          className={cn(
            'tabular inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-medium leading-none',
            count > 0
              ? 'bg-accent-soft text-accent-text'
              : 'bg-subtle text-ink-muted',
          )}
        >
          {count}
        </span>
      ) : null}
    </BaseTabs.Tab>
  );
}

export interface TabsPanelProps
  extends Omit<ComponentProps<typeof BaseTabs.Panel>, 'className'> {
  className?: string;
}

export function TabsPanel({ className, ...props }: TabsPanelProps) {
  return (
    <BaseTabs.Panel
      className={cn(
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        className,
      )}
      {...props}
    />
  );
}

export interface SegmentedTabOption<T extends string = string> {
  value: T;
  label: ReactNode;
}

export interface SegmentedTabsProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly SegmentedTabOption<T>[];
  'aria-label': string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
}

export function SegmentedTabs<T extends string = string>({
  value,
  onValueChange,
  options,
  'aria-label': ariaLabel,
  size = 'md',
  fullWidth = false,
  className,
}: SegmentedTabsProps<T>) {
  return (
    <BaseTabs.Root
      value={value}
      onValueChange={(next) => {
        if (typeof next === 'string') {
          onValueChange(next as T);
        }
      }}
    >
      <BaseTabs.List
        aria-label={ariaLabel}
        className={cn(
          'tapok-clay-tray relative items-center rounded-full p-1',
          fullWidth ? 'flex w-full' : 'inline-flex shrink-0',
          className,
        )}
      >
        <BaseTabs.Indicator
          renderBeforeHydration
          className="tapok-clay-pill-active pointer-events-none absolute left-0 top-0 z-0 h-[var(--active-tab-height)] w-[var(--active-tab-width)] translate-x-[var(--active-tab-left)] translate-y-[var(--active-tab-top)] rounded-full transition-[transform,width] duration-[240ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none"
        />
        {options.map((option) => (
          <BaseTabs.Tab
            key={option.value}
            value={option.value}
            className={cn(
              'relative z-10 inline-flex cursor-pointer select-none items-center justify-center whitespace-nowrap rounded-full font-semibold transition-colors duration-150',
              'tabular text-ink-muted hover:text-ink data-[active]:text-[var(--clay-pill-active-ink)]',
              'active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              fullWidth && 'flex-1',
              size === 'sm'
                ? 'min-h-8 px-3 text-xs [@media(pointer:coarse)]:min-h-9'
                : 'min-h-9 px-3.5 text-sm [@media(pointer:coarse)]:min-h-10',
            )}
          >
            {option.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
    </BaseTabs.Root>
  );
}
