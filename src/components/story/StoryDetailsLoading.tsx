import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function StoryDetailsLoading() {
  return (
    <div
      role="status"
      aria-label="Loading story details"
      className="animate-pk-fade space-y-10"
    >
      <Skeleton className="h-4 w-24 rounded-md" />

      {/* Hero Poster + Details Layout */}
      <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-[15rem_minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)]">
        <Skeleton className="mx-auto aspect-[2/3] w-48 rounded-2xl md:mx-0 md:w-full" />

        <div className="space-y-5 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Skeleton className="h-5 w-16 rounded-md" />
            <Skeleton className="h-4 w-12 rounded-md" />
            <Skeleton className="h-4 w-16 rounded-md" />
            <Skeleton className="h-4 w-10 rounded-md" />
          </div>

          <div className="space-y-2.5">
            <Skeleton className="h-10 w-3/4 rounded-lg sm:h-12" />
            <Skeleton className="h-4 w-44 rounded-md" />
          </div>

          <div className="space-y-2.5 pt-1">
            <Skeleton className="h-4 w-full rounded-md" />
            <Skeleton className="h-4 w-11/12 rounded-md" />
            <Skeleton className="h-4 w-4/5 rounded-md" />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Skeleton className="h-11 w-36 rounded-xl" />
            <Skeleton className="h-11 w-32 rounded-xl" />
            <Skeleton className="h-11 w-11 rounded-xl" />
          </div>
        </div>
      </div>

      {/* Story details section skeleton */}
      <div className="space-y-4 border-y border-border py-6">
        <Skeleton className="h-6 w-32 rounded-md" />
        <Skeleton className="h-4 w-64 rounded-md" />
        <div className="grid grid-cols-2 gap-4 pt-2 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20 rounded-md" />
              <Skeleton className="h-4 w-28 rounded-md" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <Skeleton className="h-6 w-32" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => <div key={i} className="flex items-center gap-3">
            <Skeleton className="aspect-video w-28 shrink-0" />
            <div className="flex-1 space-y-2"><Skeleton className="h-3 w-16" /><Skeleton className="h-4 w-3/4" /></div>
          </div>)}
        </div>
      </div>
    </div>
  );
}
