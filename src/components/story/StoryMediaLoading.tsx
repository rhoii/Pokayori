import React from 'react';

export function StoryMediaLoading({ mode }: { mode: 'watch' | 'read' }) {
  if (mode === 'read') {
    return (
      <section aria-label="Loading chapter reader" role="status" className="-mx-5 min-w-0 sm:-mx-8 lg:-mx-10">
        <div className="flex min-h-[12rem] w-full flex-col items-center justify-center gap-2 bg-surface/40 px-4 py-8 text-[11px] text-muted">
          <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-accent" />
          Loading chapter…
        </div>
      </section>
    );
  }
  return (
    <div role="status" aria-label="Loading player" className="animate-pk-fade rounded-2xl border border-border bg-surface p-4">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-xl border border-border bg-bg p-6 text-center">
          <div aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-accent" />
          <span className="font-display text-xs tracking-wide text-muted">Loading player…</span>
        </div>
        <div aria-hidden="true" className="hidden space-y-3 rounded-2xl bg-bg p-4 lg:block">
          <div className="pk-shimmer h-4 w-28 rounded-md bg-elevated" />
          <div className="pk-shimmer h-9 w-full rounded-xl bg-elevated" />
          <div className="grid grid-cols-6 gap-1.5">
            {Array.from({ length: 18 }).map((_, i) => <div key={i} className="pk-shimmer h-9 rounded-lg bg-elevated" />)}
          </div>
        </div>
      </div>
    </div>
  );
}
