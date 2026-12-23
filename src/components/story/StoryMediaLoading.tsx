'use client';

import { useEffect, useState } from 'react';
import { loadPlayerPrefs } from '@/lib/media/playerPrefs';
import { Skeleton } from '@/components/ui/Skeleton';

function EpisodeRowsLoading() {
  return <div aria-hidden="true" className="watch-sidebar-content">
    <div className="watch-sidebar-heading space-y-2"><Skeleton className="h-5 w-20" /><Skeleton className="h-8 w-24" /></div>
    <div className="watch-sidebar-list space-y-2 overflow-hidden">
      {Array.from({ length: 6 }, (_, i) => <div key={i} className="grid grid-cols-[42%_minmax(0,1fr)] items-center gap-2.5 rounded-lg border border-border p-1.5">
        <Skeleton className="aspect-video rounded-md" />
        <div className="space-y-1.5"><Skeleton className="h-3 w-14" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-8" /></div>
      </div>)}
    </div>
  </div>;
}

export function StoryMediaLoading({ mode, episodic = true }: { mode: 'watch' | 'read'; episodic?: boolean }) {
  const [beside, setBeside] = useState(true);
  useEffect(() => { setBeside(loadPlayerPrefs().episodeLayout === 'beside'); }, []);
  if (mode === 'read') {
    return <section role="status" aria-label="Loading chapter reader" className="-mx-5 min-w-0 space-y-5 sm:-mx-8 lg:-mx-10">
      <div aria-hidden="true" className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-8">
        <div className="space-y-2"><Skeleton className="h-5 w-40" /><Skeleton className="h-3 w-24" /></div>
        <Skeleton className="h-9 w-44" />
      </div>
      <div aria-hidden="true" className="mx-auto w-full max-w-[780px] space-y-4 px-4">
        <Skeleton className="aspect-[2/3] w-full rounded-sm" />
        <div className="flex justify-between"><Skeleton className="h-9 w-24" /><Skeleton className="h-9 w-24" /></div>
      </div>
    </section>;
  }
  const sidebar = episodic && beside;
  return <div role="status" aria-label="Loading player" className="mx-auto w-full max-w-[min(76rem,max(38rem,calc((100svh-10rem)*16/9)))] space-y-4">
    <Skeleton className="h-4 w-24" />
    <div className={`watch-layout ${sidebar ? 'watch-with-sidebar' : ''} space-y-3`}>
      <div className="watch-stage"><div className="watch-player-frame">
        <Skeleton className="aspect-video w-full rounded-xl" />
      </div></div>
      <div className="watch-title space-y-2 pt-3"><Skeleton className="h-8 w-3/5 max-w-md" />
        {episodic && <Skeleton className="h-4 w-36" />}</div>
      <div className="watch-toolbar flex gap-3 py-2"><Skeleton className="h-8 w-24" /><Skeleton className="h-8 w-20" /></div>
      {episodic && <div className="watch-episodes">
        <EpisodeRowsLoading />
      </div>}
    </div>
  </div>;
}
