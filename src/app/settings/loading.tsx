import { Skeleton } from '@/components/ui/Skeleton';

export default function SettingsLoading() {
  return (
    <div role="status" aria-label="Loading settings" className="mx-auto max-w-3xl space-y-8">
      <div className="space-y-2">
        <Skeleton className="h-9 w-36 rounded-lg" />
        <Skeleton className="h-4 w-72 max-w-full rounded-md" />
      </div>

      <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface/40 p-5 sm:p-6">
        <Skeleton className="h-5 w-28 rounded-md" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      </section>

      {[0, 1].map((i) => (
        <section key={i} className="space-y-4 rounded-2xl border border-border-subtle bg-surface/40 p-5 sm:p-6">
          <Skeleton className="h-5 w-36 rounded-md" />
          <div className="space-y-3">
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        </section>
      ))}
    </div>
  );
}
