import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import exploreStyles from '@/components/catalog/ExploreLibrary.module.css';

export function PosterGridLoading() {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-x-5 lg:gap-y-7">
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="space-y-2.5">
          <Skeleton className="aspect-[2/3] w-full rounded-lg" />
          <Skeleton className="h-3.5 w-3/4 rounded" />
          <Skeleton className="h-3 w-1/2 rounded" />
        </div>
      ))}
    </div>
  );
}

export function FeaturedBooksLoading() {
  return (
    <div aria-hidden="true" className="grid items-center gap-5 py-3 md:grid-cols-2">
      <div className="space-y-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="flex items-end justify-center -space-x-3">
        <Skeleton className="aspect-[2/3] w-[24%] max-w-[10rem]" />
        <Skeleton className="z-10 aspect-[2/3] w-[29%] max-w-[12rem]" />
        <Skeleton className="aspect-[2/3] w-[24%] max-w-[10rem]" />
      </div>
    </div>
  );
}

export function CategoryHeroLoading({
  heading,
  headerAction,
}: {
  heading?: string;
  headerAction?: React.ReactNode;
}) {
  return (
    <section
      aria-label={heading ? `Loading ${heading}` : 'Loading featured story'}
      className={`${exploreStyles.categoryFeature} bg-surface/35`}
    >
      <div className={exploreStyles.categoryFeatureInner}>
        <div className="flex items-center justify-between gap-3">
          {heading ? (
            <h1 className="shrink-0 font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              {heading}
            </h1>
          ) : (
            <Skeleton className="h-7 w-28 rounded-md" />
          )}
          <div className="min-w-0 flex-1 max-w-[175px] sm:max-w-none sm:flex-none sm:w-72 md:w-80">
            {headerAction ?? <Skeleton className="h-7 w-full rounded-full md:h-9" />}
          </div>
        </div>

        <div className={exploreStyles.categoryFeatureFooter}>
          <div className="min-w-0 max-w-[36rem] flex-1 space-y-4">
            <Skeleton className="h-10 w-4/5 rounded-lg md:h-14" />
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-4 w-12 rounded" />
              <Skeleton className="h-4 w-14 rounded" />
              <Skeleton className="h-4 w-16 rounded" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-full rounded" />
              <Skeleton className="h-4 w-11/12 rounded" />
              <Skeleton className="h-4 w-3/4 rounded" />
            </div>
            <div className="flex items-center gap-3 pt-1">
              <Skeleton className="h-11 w-28 rounded-full" />
              <Skeleton className="h-11 w-32 rounded-full" />
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center gap-7 md:h-full md:justify-end">
            <div className="hidden items-end gap-2.5 pb-2 md:flex">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton
                  key={i}
                  className={`aspect-[2/3] w-[58px] shrink-0 rounded-[6px] lg:w-[70px] ${
                    i === 0 ? '-translate-y-2.5 scale-[1.06]' : 'opacity-70'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center justify-center gap-1.5 md:hidden">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className={`h-1.5 rounded-full ${i === 0 ? 'w-5' : 'w-1.5 opacity-60'}`} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function CatalogLoading({ dedicated = false }: { dedicated?: boolean }) {
  return (
    <div role="status" aria-label="Loading catalog" className="space-y-6 md:space-y-7">
      <div>
        {/* Mobile format pill strip skeleton */}
        <div className="-mx-[var(--page-gutter)] -mt-1 flex items-center gap-1.5 overflow-hidden px-[var(--page-gutter)] pb-2.5 md:hidden">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-8 w-16 shrink-0 rounded-full" />
          ))}
        </div>

        {dedicated ? (
          <CategoryHeroLoading />
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-3">
            <Skeleton className="h-9 w-full rounded-full sm:w-80" />
          </div>
        )}
      </div>

      {!dedicated && <FeaturedBooksLoading />}

      {/* Clean single filter + sort bar skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <div className="flex w-full items-center gap-2 md:w-auto">
          {Array.from({ length: dedicated ? 3 : 4 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-20 rounded-full md:rounded-md" />
          ))}
        </div>
        <div className="flex w-full items-center justify-between gap-3 border-t border-border-subtle/40 pt-2.5 md:w-auto md:flex-1 md:border-t-0 md:pt-0">
          <Skeleton className="h-4 w-24 rounded md:mr-auto" />
          <div className="flex items-center gap-3">
            <Skeleton className="h-7 w-24 rounded-md" />
            <Skeleton className="h-7 w-20 rounded-md" />
          </div>
        </div>
      </div>

      <PosterGridLoading />
    </div>
  );
}

export function ShelfLayoutLoading() {
  return (
    <div role="status" aria-label="Loading your shelf" className="my-shelf">
      <div className="shelf-header">
        <Skeleton className="h-10 w-36" />
        <Skeleton className="h-8 w-20" />
      </div>
      <div className="shelf-continue">
        <Skeleton className="h-6 w-24" />
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex min-w-[min(19rem,85vw)] items-center gap-3 rounded-lg bg-surface/70 p-3">
              <Skeleton className="h-20 w-14 shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-2 w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="shelf-browser">
        <div className="shelf-toolbar">
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-8 w-16" />
            ))}
          </div>
          <Skeleton className="h-9 w-40" />
        </div>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-8 w-20" />
          ))}
        </div>
        <div className="shelf-wall">
          <div className="shelf-compartment">
            <div className="shelf-compartment-heading">
              <Skeleton className="h-6 w-28" />
            </div>
            <div className="shelf-case-interior grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
              {Array.from({ length: 7 }, (_, i) => (
                <Skeleton key={i} className="aspect-[2/3] w-full max-w-[9rem]" />
              ))}
            </div>
            <div className="shelf-case-plank" />
          </div>
        </div>
      </div>
    </div>
  );
}
