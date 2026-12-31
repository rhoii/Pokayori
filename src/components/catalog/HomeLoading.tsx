import { Skeleton } from '@/components/ui/Skeleton';
import { PosterGridLoading } from '@/components/ui/LayoutLoading';

export function HomeLoading() {
  return (
    <div role="status" aria-label="Loading home" className="home-page-layout space-y-10 sm:space-y-14">
      {/* Desktop full-bleed 100dvh hero skeleton with 5 standing book posters */}
      <div className="home-story-gallery hidden md:relative md:left-1/2 md:block md:w-screen md:-translate-x-1/2">
        <div className="relative h-[clamp(560px,100dvh,960px)] w-full overflow-hidden bg-surface/35">
          <div className="mx-auto flex h-full max-w-[var(--container-max)] items-center justify-between gap-10 px-[clamp(2.5rem,5vw,4.5rem)] pb-[clamp(3rem,6vh,5rem)] pt-[clamp(4rem,8vh,6.5rem)]">
            <div className="min-w-0 max-w-[36rem] flex-1 space-y-4">
              <Skeleton className="h-12 w-4/5 rounded-lg lg:h-14" />
              <div className="flex items-center gap-3">
                <Skeleton className="h-4 w-12 rounded-md" />
                <Skeleton className="h-4 w-14 rounded-md" />
                <Skeleton className="h-4 w-16 rounded-md" />
                <Skeleton className="h-4 w-28 rounded-md" />
              </div>
              <div className="space-y-2 pt-1">
                <Skeleton className="h-4 w-full rounded-md" />
                <Skeleton className="h-4 w-11/12 rounded-md" />
                <Skeleton className="h-4 w-3/4 rounded-md" />
              </div>
              <div className="flex items-center gap-3 pt-2">
                <Skeleton className="h-11 w-32 rounded-full" />
                <Skeleton className="h-11 w-28 rounded-full" />
                <Skeleton className="h-11 w-11 rounded-full" />
              </div>
            </div>

            <div className="flex h-full shrink-0 flex-col items-center justify-end">
              <div className="flex items-end gap-2.5 pb-1 lg:gap-3">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton
                    key={i}
                    className={`aspect-[2/3] w-[62px] shrink-0 rounded-[6px] lg:w-[76px] ${
                      i === 0 ? '-translate-y-2.5 scale-[1.06]' : 'opacity-70'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile full-width portrait hero skeleton */}
      <div className="relative left-1/2 w-screen -translate-x-1/2 md:hidden">
        <div className="relative flex h-[clamp(460px,72dvh,570px)] w-full flex-col justify-end overflow-hidden bg-surface/40 px-6 pb-5">
          <div className="flex flex-col items-center gap-2.5 text-center">
            <Skeleton className="h-8 w-3/4 max-w-[260px] rounded-lg" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-3.5 w-10 rounded" />
              <Skeleton className="h-3.5 w-12 rounded" />
              <Skeleton className="h-3.5 w-14 rounded" />
            </div>
            <div className="flex items-center gap-2.5 pt-2">
              <Skeleton className="h-10 w-32 rounded-full" />
              <Skeleton className="h-10 w-10 rounded-full" />
              <Skeleton className="h-10 w-10 rounded-full" />
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className={`h-1.5 rounded-full ${i === 0 ? 'w-5' : 'w-1.5 opacity-60'}`} />
          ))}
        </div>
      </div>

      {/* Continue section skeleton (4 across on desktop) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-7 w-28 rounded-md" />
          <Skeleton className="h-5 w-20 rounded-md" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2.5">
              <Skeleton className="aspect-video w-full rounded-xl" />
              <Skeleton className="h-4 w-3/4 rounded-md" />
              <Skeleton className="h-3 w-1/2 rounded-md" />
            </div>
          ))}
        </div>
      </section>

      {/* Trending Now horizontal shelf skeleton */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-7 w-36 rounded-md" />
          <div className="flex gap-1.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-7 w-14 rounded-full" />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="aspect-[2/3] w-full rounded-lg" />
              <Skeleton className="h-3.5 w-3/4 rounded" />
              <Skeleton className="h-3 w-1/2 rounded" />
            </div>
          ))}
        </div>
      </section>

      {/* Browse grid skeleton */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-7 w-28 rounded-md" />
          <div className="flex gap-1.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-7 w-16 rounded-full" />
            ))}
          </div>
        </div>
        <PosterGridLoading />
      </section>
    </div>
  );
}
