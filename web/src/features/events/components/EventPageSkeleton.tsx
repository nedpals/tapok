import { Skeleton } from '@/ui';

export function EventPageSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading event</span>
      <div className="h-14 border-b border-line">
        <div className="mx-auto flex h-full w-full items-center justify-between gap-2 px-4 md:max-w-[760px] md:px-6">
          <Skeleton className="h-9 w-28 rounded-full" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="size-9 rounded-full" />
          </div>
        </div>
      </div>
      <div className="mx-auto w-full space-y-5 px-4 py-5 md:max-w-[760px] md:px-6 md:py-6">
        <div className="space-y-4 md:grid md:grid-cols-[260px_minmax(0,1fr)] md:items-start md:gap-6 md:space-y-0">
          <Skeleton className="mx-auto aspect-square w-full max-w-[280px] rounded-2xl md:mx-0 md:max-w-[260px]" />
          <div className="min-w-0 space-y-4">
            <div className="space-y-2">
              <Skeleton className="h-8 w-3/4 rounded" />
              <Skeleton className="h-4 w-1/2 rounded" />
            </div>
            <Skeleton className="h-36 rounded-2xl" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-11 flex-1 rounded-[10px]" />
              <Skeleton className="h-11 flex-1 rounded-[10px]" />
              <Skeleton className="h-11 flex-1 rounded-[10px]" />
            </div>
          </div>
        </div>
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
    </div>
  );
}
