import type { ComponentProps, ReactNode } from 'react';
import { Drawer } from '@base-ui/react/drawer';
import { X } from 'lucide-react';
import { cn } from './cn';

export function Sheet({
  swipeDirection = 'down',
  ...props
}: ComponentProps<typeof Drawer.Root>) {
  return <Drawer.Root swipeDirection={swipeDirection} {...props} />;
}

export const SheetTrigger = Drawer.Trigger;
export const SheetClose = Drawer.Close;

export interface SheetContentProps {
  className?: string;
  children: ReactNode;
  showCloseButton?: boolean;
  closeLabel?: string;
}

export function SheetContent({
  className,
  children,
  showCloseButton = true,
  closeLabel = 'Close sheet',
}: SheetContentProps) {
  return (
    <Drawer.Portal>
      <Drawer.Backdrop
        className={cn(
          'fixed inset-0 z-50 bg-[var(--backdrop)] opacity-[calc(1-var(--drawer-swipe-progress,0))]',
          'transition-opacity duration-[260ms] ease-[var(--ease-drawer-in)]',
          'data-[ending-style]:duration-[180ms] data-[ending-style]:ease-[var(--ease-drawer-out)]',
          'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
          'data-[swiping]:transition-none',
        )}
      />
      <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
        <Drawer.Popup
          className={cn(
            'tapok-drawer-popup relative flex max-h-[85dvh] w-full max-w-[460px] flex-col rounded-t-[16px] border-x border-t border-line bg-overlay text-ink shadow-[var(--shadow-overlay)]',
            'md:max-h-[82dvh] md:max-w-[500px] md:overflow-hidden md:rounded-2xl md:border',
            'focus:outline-none',
          )}
        >
          <Drawer.Content
            className={cn(
              'relative min-h-0 flex-1 overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] focus:outline-none',
              className,
            )}
          >
            <div
              aria-hidden="true"
              className="relative z-10 mx-auto mb-3 h-1 w-9 shrink-0 rounded-full bg-line-strong md:hidden"
            />
            {showCloseButton ? (
              <Drawer.Close
                aria-label={closeLabel}
                className={cn(
                  'absolute right-3 top-3 z-20 inline-flex size-10 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-ink-muted',
                  'transition-colors duration-150 hover:bg-subtle hover:text-ink',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                )}
              >
                <X className="size-5" strokeWidth={2.25} aria-hidden="true" />
              </Drawer.Close>
            ) : null}
            {children}
          </Drawer.Content>
        </Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  );
}

export function SheetHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('space-y-1 pr-10', className)} {...props} />;
}

export function SheetTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof Drawer.Title>, 'className'> & {
  className?: string;
}) {
  return (
    <Drawer.Title
      className={cn(
        'text-base font-semibold leading-6 tracking-[-0.015em] text-ink',
        className,
      )}
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof Drawer.Description>, 'className'> & {
  className?: string;
}) {
  return (
    <Drawer.Description
      className={cn('text-[15px] leading-relaxed text-ink-muted', className)}
      {...props}
    />
  );
}

export function SheetFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'sticky -mx-5 border-t border-line bg-overlay/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-md [bottom:calc(-1.25rem-env(safe-area-inset-bottom))] [margin-bottom:calc(-1.25rem-env(safe-area-inset-bottom))] md:rounded-b-2xl',
        className,
      )}
      {...props}
    />
  );
}
