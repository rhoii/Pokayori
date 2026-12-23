import { Skeleton } from '@/components/ui/Skeleton';

export function PosterGridLoading() {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-x-5 lg:gap-y-7">
    {Array.from({ length: 12 }, (_, i) => <div key={i} className="space-y-2.5">
      <Skeleton className="aspect-[2/3] w-full rounded-lg" />
      <Skeleton className="h-3.5 w-3/4 rounded" />
      <Skeleton className="h-3 w-1/2 rounded" />
    </div>)}
  </div>;
}

export function FeaturedBooksLoading() {
  return <div aria-hidden="true" className="grid items-center gap-5 py-3 md:grid-cols-2">
    <div className="space-y-3"><Skeleton className="h-3 w-24" /><Skeleton className="h-8 w-3/4" />
      <Skeleton className="h-4 w-32" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-8 w-24" /></div>
    <div className="flex items-end justify-center -space-x-3">
      <Skeleton className="aspect-[2/3] w-[24%] max-w-[10rem]" />
      <Skeleton className="z-10 aspect-[2/3] w-[29%] max-w-[12rem]" />
      <Skeleton className="aspect-[2/3] w-[24%] max-w-[10rem]" />
    </div>
  </div>;
}

export function CatalogLoading({ dedicated = false }: { dedicated?: boolean }) {
  return <div role="status" aria-label="Loading catalog" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-2"><Skeleton className="h-9 w-36" />
        {dedicated && <Skeleton className="h-4 w-60 max-w-full" />}</div>
      {!dedicated && <Skeleton className="h-9 w-full sm:w-80" />}
    </div>
    {!dedicated && <FeaturedBooksLoading />}
    {dedicated && <Skeleton className="h-9 w-full max-w-md" />}
    <div className="flex flex-wrap gap-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-8 w-16" />)}</div>
    {!dedicated && <Skeleton className="h-7 w-44" />}
    <PosterGridLoading />
  </div>;
}

export function ShelfLayoutLoading() {
  return <div role="status" aria-label="Loading your shelf" className="my-shelf">
    <div className="shelf-header"><Skeleton className="h-10 w-36" /><Skeleton className="h-8 w-20" /></div>
    <div className="shelf-continue"><Skeleton className="h-6 w-24" />
      <div className="flex gap-3 overflow-hidden">{Array.from({ length: 3 }, (_, i) =>
        <div key={i} className="flex min-w-[min(19rem,85vw)] items-center gap-3 rounded-lg bg-surface p-3">
          <Skeleton className="h-20 w-14 shrink-0" /><div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-2 w-full" />
          </div>
        </div>)}</div>
    </div>
    <div className="shelf-browser">
      <div className="shelf-toolbar"><div className="flex flex-wrap gap-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-8 w-16" />)}</div>
        <Skeleton className="h-9 w-40" /></div>
      <div className="flex flex-wrap gap-2">{[0, 1, 2, 3, 4].map(i => <Skeleton key={i} className="h-8 w-20" />)}</div>
      <div className="shelf-wall"><div className="shelf-compartment">
        <div className="shelf-compartment-heading"><Skeleton className="h-6 w-28" /></div>
        <div className="shelf-case-interior grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="aspect-[2/3] w-full max-w-[9rem]" />)}
        </div><div className="shelf-case-plank" />
      </div></div>
    </div>
  </div>;
}
