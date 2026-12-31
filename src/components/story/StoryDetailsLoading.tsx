import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function StoryDetailsLoading() {
  return (
    <div
      role="status"
      aria-label="Loading story details"
      className="animate-pk-fade space-y-8 sm:space-y-10"
    >
      {/* Full-bleed Story Hero matching StoryHubClient */}
      <section className="story-hero relative left-1/2 -mt-8 w-screen -translate-x-1/2 isolate overflow-hidden md:-mt-7">
        <div className="story-hero-inner mx-auto max-w-[var(--container-max)] px-[var(--page-gutter)]">
          <Skeleton className="mb-5 h-5 w-20 rounded-md md:mb-0" />

          <div className="story-hero-layout">
            <div className="story-hero-cover">
              <Skeleton className="aspect-[2/3] w-full rounded-[2px]" />
            </div>

            <div className="story-hero-copy min-w-0 space-y-5">
              <div className="min-w-0 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Skeleton className="h-5 w-16 rounded-md" />
                  <Skeleton className="h-4 w-12 rounded-md" />
                  <Skeleton className="h-4 w-14 rounded-md" />
                  <Skeleton className="h-4 w-24 rounded-md" />
                </div>

                <Skeleton className="h-10 w-4/5 max-w-xl rounded-lg sm:h-12" />
                <Skeleton className="h-4 w-44 rounded-md" />
              </div>

              <div className="max-w-2xl space-y-2.5">
                <Skeleton className="h-4 w-full rounded-md" />
                <Skeleton className="h-4 w-11/12 rounded-md" />
                <Skeleton className="h-4 w-4/5 rounded-md" />
              </div>

              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <Skeleton className="h-11 w-full rounded-[10px] sm:w-40" />
                <div className="flex items-center gap-2.5 sm:contents">
                  <Skeleton className="h-11 flex-1 rounded-[10px] sm:w-36 sm:flex-none" />
                  <Skeleton className="h-11 w-11 shrink-0 rounded-[10px]" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Details metadata strip skeleton */}
      <div className="space-y-4 border-y border-border-subtle py-6">
        <Skeleton className="h-6 w-28 rounded-md" />
        <div className="grid grid-cols-2 gap-4 pt-1 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20 rounded-md" />
              <Skeleton className="h-4 w-28 rounded-md" />
            </div>
          ))}
        </div>
      </div>

      {/* More Like This poster shelf skeleton */}
      <div className="space-y-4">
        <Skeleton className="h-6 w-44 rounded-md" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="aspect-[2/3] w-full rounded-lg" />
              <Skeleton className="h-3.5 w-3/4 rounded" />
              <Skeleton className="h-3 w-1/2 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
