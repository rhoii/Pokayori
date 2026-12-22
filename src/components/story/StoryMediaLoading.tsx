import React from 'react';

export function StoryMediaLoading({ mode, episodic = true }: { mode: 'watch' | 'read'; episodic?: boolean }) {
  if (mode === 'read') {
    return (
      <section role="status" aria-label="Loading chapter reader" className="-mx-5 min-w-0 space-y-5 sm:-mx-8 lg:-mx-10">
        <div aria-hidden="true" className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-8">
          <div className="space-y-2"><div className="pk-shimmer h-5 w-40 rounded bg-elevated" /><div className="pk-shimmer h-3 w-24 rounded bg-elevated" /></div>
          <div className="pk-shimmer h-9 w-44 rounded-lg bg-elevated" />
        </div>
        <div aria-hidden="true" className="mx-auto w-full max-w-3xl space-y-4 px-4">
          <div className="pk-shimmer aspect-[2/3] w-full rounded-sm bg-elevated" />
        </div>
        <span className="sr-only">Loading chapter…</span>
      </section>
    );
  }
  return (
    <div role="status" aria-label="Loading player" className="mx-auto w-full max-w-[min(76rem,max(38rem,calc((100svh-10rem)*16/9)))] space-y-4">
      <div aria-hidden="true" className="pk-shimmer h-4 w-24 rounded bg-elevated" />
      <div className={`watch-layout ${episodic ? 'watch-with-sidebar' : ''} space-y-3`}>
        <div className="watch-stage">
          <div className="watch-player-frame">
            <div className="grid aspect-video w-full place-items-center rounded-xl bg-bg">
              <span aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-accent motion-reduce:animate-none" />
            </div>
          </div>
        </div>
        <div aria-hidden="true" className="watch-title space-y-2 pt-3">
          <div className="pk-shimmer h-8 w-3/5 max-w-md rounded bg-elevated" />
          {episodic && <div className="pk-shimmer h-4 w-36 rounded bg-elevated" />}
        </div>
        <div aria-hidden="true" className="watch-toolbar flex gap-3 py-2">
          <div className="pk-shimmer h-8 w-24 rounded-lg bg-elevated" />
          <div className="pk-shimmer h-8 w-20 rounded-lg bg-elevated" />
        </div>
        {episodic && <div aria-hidden="true" className="watch-episodes hidden lg:block">
          <div className="watch-sidebar-content">
            <div className="watch-sidebar-heading space-y-2">
              <div className="pk-shimmer h-5 w-20 rounded bg-elevated" />
              <div className="pk-shimmer h-8 w-24 rounded-lg bg-elevated" />
            </div>
            <div className="watch-sidebar-list space-y-2 overflow-hidden">
              {Array.from({ length: 6 }, (_, i) => <div key={i} className="grid grid-cols-[42%_minmax(0,1fr)] items-center gap-2.5 rounded-lg border border-border p-1.5">
                <div className="pk-shimmer aspect-video rounded-md bg-elevated" />
                <div className="space-y-1.5">
                  <div className="pk-shimmer h-3 w-14 rounded bg-elevated" />
                  <div className="pk-shimmer h-3 w-full rounded bg-elevated" />
                  <div className="pk-shimmer h-3 w-8 rounded bg-elevated" />
                </div>
              </div>)}
            </div>
          </div>
        </div>}
        {episodic && <div aria-hidden="true" className="space-y-3 lg:hidden">
          <div className="pk-shimmer h-5 w-20 rounded bg-elevated" />
          <div className="flex gap-3 overflow-hidden">
            {Array.from({ length: 3 }, (_, i) => <div key={i} className="w-2/5 shrink-0 space-y-2">
              <div className="pk-shimmer aspect-video rounded-lg bg-elevated" />
              <div className="pk-shimmer h-3 w-3/4 rounded bg-elevated" />
            </div>)}
          </div>
        </div>}
      </div>
      <span className="sr-only">Loading player…</span>
    </div>
  );
}
