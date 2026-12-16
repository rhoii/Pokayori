import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export default function StoryLoading() {
  return (
    <div
      role="status"
      aria-label="Loading story"
      className="animate-pk-fade space-y-8"
    >
      <Skeleton className="h-4 w-28 rounded-md" />

      {/* Player + Episode Sidebar skeleton */}
      <div className="rounded-2xl border border-border bg-surface p-4">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-xl border border-border bg-bg">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-accent" />
            <span className="font-display text-xs tracking-wide text-muted">
              Opening story…
            </span>
          </div>
          <div className="hidden space-y-3 rounded-2xl bg-bg p-4 lg:block">
            <Skeleton className="h-4 w-28 rounded-md" />
            <Skeleton className="h-9 w-full rounded-xl" />
            <div className="grid grid-cols-6 gap-1.5">
              {Array.from({ length: 18 }).map((_, i) => (
                <Skeleton key={i} className="h-9 rounded-lg" />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Story details card skeleton */}
      <div className="rounded-3xl border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row">
          <Skeleton className="mx-auto aspect-[2/3] w-44 shrink-0 rounded-2xl sm:w-52 md:mx-0" />
          <div className="flex-1 space-y-4">
            <div className="flex gap-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-14 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <Skeleton className="h-9 w-2/3 rounded-lg" />
            <div className="space-y-2 pt-2">
              <Skeleton className="h-3.5 w-full rounded-md" />
              <Skeleton className="h-3.5 w-11/12 rounded-md" />
              <Skeleton className="h-3.5 w-3/4 rounded-md" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
