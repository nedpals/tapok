import { Sheet, SheetContent, SheetTitle } from '@/ui';
import { EventSheetContent } from './EventSheetContent';

export interface EventPreviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId?: string | null;
  eventUrl?: string | null;
  feedId?: string | null;
  onExpandFullPage: (target: {
    id?: string;
    url?: string;
    feedId?: string;
  }) => void;
  onUnsaved?: () => void;
}

export function EventPreviewSheet({
  open,
  onOpenChange,
  eventId,
  eventUrl,
  feedId,
  onExpandFullPage,
  onUnsaved,
}: EventPreviewSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel="Close event preview">
        <SheetTitle className="sr-only">Event preview</SheetTitle>
        {open ? (
          <EventSheetContent
            eventId={eventId}
            eventUrl={eventUrl}
            feedId={feedId}
            onExpandFullPage={onExpandFullPage}
            onUnsaved={onUnsaved}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
