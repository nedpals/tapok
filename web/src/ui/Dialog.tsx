import type { ComponentProps, ReactNode } from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { cn } from './cn';

export const Dialog = BaseDialog.Root;
export const DialogTrigger = BaseDialog.Trigger;
export const DialogClose = BaseDialog.Close;

export interface DialogContentProps {
  className?: string;
  children: ReactNode;
  showCloseButton?: boolean;
  closeLabel?: string;
}

export function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeLabel = 'Close dialog',
}: DialogContentProps) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop
        className={cn(
          'fixed inset-0 z-50 bg-[var(--backdrop)] transition-opacity duration-[200ms] ease-[var(--ease-out-expo)]',
          'data-[ending-style]:duration-[140ms]',
          'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
        )}
      />
      <BaseDialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
        <BaseDialog.Popup
          className={cn(
            'relative w-full max-w-lg rounded-[var(--radius-dialog)] border border-line bg-overlay p-5 text-ink shadow-[var(--shadow-overlay)]',
            'transition-[opacity,transform] duration-[220ms] ease-[var(--ease-out-expo)]',
            'data-[ending-style]:duration-[150ms] data-[ending-style]:ease-[var(--ease-in-exit)]',
            'data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0',
            'data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0',
            'motion-reduce:data-[starting-style]:scale-100 motion-reduce:data-[ending-style]:scale-100',
            'focus:outline-none',
            className,
          )}
        >
          {showCloseButton ? (
            <BaseDialog.Close
              aria-label={closeLabel}
              className={cn(
                'absolute right-3 top-3 inline-flex size-8 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-ink-muted',
                'transition-colors duration-150 hover:bg-subtle hover:text-ink',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              )}
            >
              <X className="size-5" strokeWidth={2.25} aria-hidden="true" />
            </BaseDialog.Close>
          ) : null}
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Viewport>
    </BaseDialog.Portal>
  );
}

export function DialogHeader({
  className,
  ...props
}: ComponentProps<'div'>) {
  return <div className={cn('space-y-1.5 pr-8', className)} {...props} />;
}

export function DialogTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof BaseDialog.Title>, 'className'> & { className?: string }) {
  return (
    <BaseDialog.Title
      className={cn('text-base font-semibold leading-6 tracking-[-0.015em] text-ink', className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof BaseDialog.Description>, 'className'> & { className?: string }) {
  return (
    <BaseDialog.Description
      className={cn('text-[15px] leading-relaxed text-ink-muted', className)}
      {...props}
    />
  );
}

export function DialogFooter({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('mt-5 flex flex-wrap items-center justify-end gap-2', className)}
      {...props}
    />
  );
}
