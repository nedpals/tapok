import { Bookmark, BookmarkCheck, Loader2 } from 'lucide-react';
import { Button, cn } from '@/ui';

export interface EventSaveButtonProps {
  loading?: boolean;
  onClick: () => void;
  className?: string;
}

export function EventSaveButton({
  loading = false,
  onClick,
  className,
}: EventSaveButtonProps) {
  return (
    <Button
      variant="primary"
      loading={loading}
      onClick={onClick}
      className={cn('min-h-11', className)}
    >
      {!loading ? <Bookmark className="size-4" aria-hidden="true" /> : null}
      <span>Save event</span>
    </Button>
  );
}

export interface EventBookmarkToggleProps {
  saved: boolean;
  pending?: boolean;
  onSave: () => void;
  onUnsave: () => void;
  className?: string;
}

export function EventBookmarkToggle({
  saved,
  pending = false,
  onSave,
  onUnsave,
  className,
}: EventBookmarkToggleProps) {
  if (saved) {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={onUnsave}
        aria-label="Unsave event"
        title="Unsave event"
        className={cn(
          'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-positive-border bg-positive-soft text-positive-text transition-colors duration-150 hover:border-danger-border hover:bg-danger-soft hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
      >
        <BookmarkCheck className="size-5" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={onSave}
      aria-label="Save event"
      title="Save event"
      className={cn(
        'tapok-clay-secondary inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-ink transition-colors duration-150 hover:text-accent-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    >
      {pending ? (
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      ) : (
        <Bookmark className="size-5" aria-hidden="true" />
      )}
    </button>
  );
}
