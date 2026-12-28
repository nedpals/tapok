import type { HTMLAttributes, ReactNode } from 'react';
import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { cn } from './cn';

export type NoticeTone = 'info' | 'warning' | 'danger' | 'neutral';

const toneStyles: Record<NoticeTone, string> = {
  neutral: 'border-line bg-rail text-ink',
  info: 'border-accent-border bg-accent-soft text-ink',
  warning: 'border-warning-border bg-warning-soft text-warning',
  danger: 'border-danger-border bg-danger-soft text-danger',
};

const iconStyles: Record<NoticeTone, string> = {
  neutral: 'text-ink-muted',
  info: 'text-accent',
  warning: 'text-warning-icon',
  danger: 'text-danger',
};

function DefaultIcon({ tone }: { tone: NoticeTone }) {
  const cls = cn('mt-0.5 size-4 shrink-0', iconStyles[tone]);
  switch (tone) {
    case 'danger':
      return <AlertCircle className={cls} aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className={cls} aria-hidden="true" />;
    case 'info':
    case 'neutral':
    default:
      return <Info className={cls} aria-hidden="true" />;
  }
}

export interface NoticeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: NoticeTone;
  title?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
}

export function Notice({
  tone = 'neutral',
  title,
  icon,
  actions,
  className,
  children,
  role,
  ...props
}: NoticeProps) {
  const resolvedRole = role ?? (tone === 'danger' ? 'alert' : 'status');

  return (
    <div
      role={resolvedRole}
      className={cn(
        'flex items-start gap-2.5 rounded-[var(--radius-panel)] border px-3.5 py-3 text-sm leading-5',
        toneStyles[tone],
        className,
      )}
      {...props}
    >
      {icon !== undefined ? icon : <DefaultIcon tone={tone} />}
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <div className="font-semibold leading-5">{title}</div> : null}
        {children ? (
          <div className={cn('text-sm leading-5', tone === 'neutral' || tone === 'info' ? 'text-ink-muted' : 'text-current')}>
            {children}
          </div>
        ) : null}
        {actions ? <div className="flex flex-wrap items-center gap-2 pt-1.5">{actions}</div> : null}
      </div>
    </div>
  );
}
