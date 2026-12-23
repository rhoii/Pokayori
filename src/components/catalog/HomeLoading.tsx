import { Skeleton } from '@/components/ui/Skeleton';
import { PosterGridLoading } from '@/components/ui/LayoutLoading';

export function HomeLoading() {
  return <div role="status" aria-label="Loading home" className="space-y-10 sm:space-y-14">
    <div className="hidden h-[clamp(440px,54vh,520px)] gap-3 md:flex">
      <Skeleton className="min-w-0 flex-1 rounded-xl" />
      {[0, 1, 2, 3].map(i => <Skeleton key={i} className="w-[8%] rounded-xl" />)}
    </div>
    <Skeleton className="h-[430px] w-[89%] md:hidden" />
    <section className="space-y-4"><Skeleton className="h-6 w-24" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map(i => <div key={i} className="space-y-2">
          <Skeleton className="aspect-video w-full" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" />
        </div>)}
      </div>
    </section>
    <section className="space-y-4"><Skeleton className="h-6 w-28" />
      <div className="flex gap-4">{[0, 1, 2, 3, 4].map(i => <div key={i} className="min-w-0 flex-1 space-y-2">
        <Skeleton className="aspect-[2/3] w-full" /><Skeleton className="h-4 w-3/4" />
      </div>)}</div>
    </section>
    <section className="space-y-4"><Skeleton className="h-6 w-36" /><PosterGridLoading /></section>
  </div>;
}
