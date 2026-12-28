import { cn } from '@/ui';

export interface DateTileProps {
  month: string;
  day: string;
  weekday?: string | null;
  muted?: boolean;
  active?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'card';
  strikethrough?: boolean;
  className?: string;
}

const FRAME_BY_SIZE: Record<NonNullable<DateTileProps['size']>, string> = {
  sm: 'w-12 rounded-[8px]',
  md: 'size-14 aspect-square rounded-[10px]',
  lg: 'w-16 rounded-[10px]',
  card: 'size-20 aspect-square rounded-xl',
};

const RIBBON_BY_SIZE: Record<NonNullable<DateTileProps['size']>, string> = {
  sm: 'py-1 text-xs leading-none tracking-wider',
  md: 'py-1 text-xs leading-none tracking-[0.04em]',
  lg: 'py-1 text-xs leading-none tracking-wider',
  card: 'py-1 text-xs leading-none tracking-[0.06em]',
};

const DAY_TEXT_BY_SIZE: Record<NonNullable<DateTileProps['size']>, string> = {
  sm: 'text-lg font-bold leading-none',
  md: 'text-xl font-extrabold leading-none',
  lg: 'text-2xl font-extrabold leading-none',
  card: 'text-2xl font-extrabold leading-none',
};

const FACE_PADDING_BY_SIZE: Record<NonNullable<DateTileProps['size']>, string> = {
  sm: 'py-1.5',
  md: 'py-1',
  lg: 'py-2',
  card: 'py-1',
};

export function DateTile({
  month,
  day,
  weekday,
  muted = false,
  active = true,
  size = 'md',
  strikethrough = false,
  className,
}: DateTileProps) {
  const showStrike = strikethrough || muted;
  const isNeutral = muted || strikethrough;
  const isCoralRibbon = active && !isNeutral;
  const showWeekday = Boolean(weekday) && (size === 'card' || size === 'lg');

  return (
    <div
      aria-hidden="true"
      className={cn(
        'tabular flex shrink-0 flex-col overflow-hidden border text-center leading-none',
        FRAME_BY_SIZE[size],
        isNeutral
          ? 'border-line bg-subtle text-ink-muted shadow-none'
          : 'border-line-strong bg-canvas shadow-[0_1px_2px_rgb(13_27_42/0.08)]',
        className,
      )}
    >
      <span
        className={cn(
          'flex shrink-0 items-center justify-center px-1 font-bold uppercase',
          RIBBON_BY_SIZE[size],
          isCoralRibbon
            ? 'tapok-date-ribbon border-b border-coral-deep/30'
            : 'border-b border-line bg-subtle text-ink-muted',
          showStrike && 'line-through',
        )}
      >
        {month}
      </span>
      <div
        className={cn(
          'flex flex-1 flex-col items-center justify-center px-1',
          FACE_PADDING_BY_SIZE[size],
          isNeutral ? 'bg-subtle text-ink-muted' : 'bg-canvas text-ink',
        )}
      >
        <span
          className={cn(
            'tracking-tight',
            DAY_TEXT_BY_SIZE[size],
            showStrike && 'line-through',
          )}
        >
          {day}
        </span>
        {showWeekday ? (
          <span
            className={cn(
              'mt-1 text-xs font-semibold leading-none uppercase tracking-wide',
              isNeutral ? 'text-ink-muted' : 'text-ink-subtle',
            )}
          >
            {weekday}
          </span>
        ) : null}
      </div>
    </div>
  );
}
