import type { ReactNode } from 'react';
import { Toast as BaseToast } from '@base-ui/react/toast';
import { X } from 'lucide-react';
import { cn } from './cn';

export const useToastManager = BaseToast.useToastManager;
export const createToastManager = BaseToast.createToastManager;

function ToastList() {
  const { toasts } = BaseToast.useToastManager();

  return toasts.map((toast) => (
    <BaseToast.Root
      key={toast.id}
      toast={toast}
      className={cn(
        'pointer-events-auto relative flex w-full max-w-sm items-start gap-3 rounded-[var(--radius-panel)] border px-3.5 py-3 text-sm shadow-[var(--shadow-toast)]',
        'bg-overlay text-ink border-line',
        'data-[type=success]:border-positive-border data-[type=success]:bg-positive-soft data-[type=success]:text-positive',
        'data-[type=warning]:border-warning-border data-[type=warning]:bg-warning-soft data-[type=warning]:text-warning',
        'data-[type=error]:border-danger-border data-[type=error]:bg-danger-soft data-[type=danger]:text-danger',
        'transition-[opacity,transform] duration-[220ms] ease-[var(--ease-out-expo)]',
        'data-[ending-style]:duration-[140ms] data-[ending-style]:ease-[var(--ease-in-exit)]',
        'data-[starting-style]:-translate-y-2 data-[starting-style]:opacity-0 lg:data-[starting-style]:translate-y-3',
        'data-[ending-style]:-translate-y-1 data-[ending-style]:opacity-0 lg:data-[ending-style]:translate-y-1',
        'motion-reduce:data-[starting-style]:translate-y-0 motion-reduce:data-[ending-style]:translate-y-0 lg:motion-reduce:data-[starting-style]:translate-y-0 lg:motion-reduce:data-[ending-style]:translate-y-0',
      )}
    >
      <BaseToast.Content className="min-w-0 flex-1 space-y-0.5">
        {toast.title ? (
          <BaseToast.Title className="font-medium leading-5 text-current" />
        ) : null}
        {toast.description ? (
          <BaseToast.Description className="text-[13px] leading-5 opacity-90" />
        ) : null}
      </BaseToast.Content>
      {toast.actionProps ? (
        <BaseToast.Action
          className={cn(
            'ml-auto shrink-0 cursor-pointer rounded-[var(--radius-control)] border border-current/25 bg-canvas/80 px-2.5 py-1 text-xs font-semibold text-current transition-colors hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
            toast.actionProps.className,
          )}
        />
      ) : null}
      <BaseToast.Close
        aria-label="Dismiss notification"
        className={cn(
          '-mr-1 -mt-0.5 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] opacity-75',
          'transition-opacity duration-100 hover:opacity-100',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        )}
      >
        <X className="size-4" strokeWidth={2.25} aria-hidden="true" />
      </BaseToast.Close>
    </BaseToast.Root>
  ));
}

export interface ToastProviderProps {
  children: ReactNode;
  timeout?: number;
  limit?: number;
}

export function ToastProvider({
  children,
  timeout = 3200,
  limit = 4,
}: ToastProviderProps) {
  return (
    <BaseToast.Provider timeout={timeout} limit={limit}>
      {children}
      <BaseToast.Portal>
        <BaseToast.Viewport
          aria-label="Notifications"
          className="pointer-events-none fixed left-4 right-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 lg:bottom-4 lg:left-auto lg:right-4 lg:top-auto lg:items-end"
        >
          <ToastList />
        </BaseToast.Viewport>
      </BaseToast.Portal>
    </BaseToast.Provider>
  );
}
