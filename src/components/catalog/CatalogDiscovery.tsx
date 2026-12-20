'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React,{useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {ChevronLeft,ChevronRight,Star} from 'lucide-react';
import { CatalogTabs } from './CatalogTabs';
import {StoryCard} from './StoryCard';
import {SafeCoverImage} from '../ui/SafeCoverImage';
import {formatUnitText} from '@/lib/utils/sanitize';
import {useScrollEdges} from '@/lib/hooks/useScrollEdges';
import {useDragScroll} from '@/lib/hooks/useDragScroll';
import type {StoryItem} from '@/types/story';

const FORMAT_DISPLAY: Record<StoryItem['mediaType'], string> = {
  movie: 'Film',
  tv: 'TV',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

const formats = [
  { label: 'Movies', id: 'movie', tab: 'watch' },
  { label: 'TV Series', id: 'tv', tab: 'watch' },
  { label: 'Anime', id: 'anime', tab: 'watch' },
  { label: 'Manga', id: 'manga', tab: 'read' },
  { label: 'Manhwa', id: 'manhwa', tab: 'read' },
] as const;

export function FormatShelf({ stories }: { stories: StoryItem[] }) {
  const [active, setActive] = useState(0);
  const { label, id: media, tab } = formats[active];
  const items = useMemo(() => {
    const seen = new Set<string>();
    return stories.filter(story => {
      if (story.mediaType !== media || story.status === 'upcoming') return false;
      const key = story.title.normalize('NFKC').trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 10);
  }, [stories, media]);

  const tabs = (
    <CatalogTabs label="Browse by format" panelId="home-format-panel"
      tabs={formats} active={active} onSelect={setActive} />
  );
  return <Rail title={label} items={items} href={'/explore?media=' + media + '&tab=' + tab}
    tabs={tabs} panelLabel={'home-format-panel-' + media} />;
}

export function Rail({title,items,href,tabs,panelLabel}:{
  title:string;items:StoryItem[];href?:string;tabs?:React.ReactNode;panelLabel?:string;
}){
  const { rail, dragging, scroll, dragProps } = useDragScroll();
  const uniqueItems = useMemo(() => {
    const seen = new Set<string>();
    return items.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [items]);
  const { canScrollLeft, canScrollRight } = useScrollEdges(rail, [uniqueItems.length, title]);
  if(!uniqueItems.length && !tabs)return null;
  return <section aria-label={title} className={tabs ? 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4' : 'space-y-5'}>
    <div className={tabs ? 'contents' : 'flex flex-wrap items-center justify-between gap-1 sm:gap-3'}>
      {tabs ?? <h2 className="font-display text-xl font-semibold text-ink sm:text-2xl">{title}</h2>}
      {(canScrollLeft || canScrollRight) && (
        <div className={tabs ? 'row-start-3 flex items-center justify-end gap-2 sm:col-start-2 sm:row-start-1' : 'flex items-center gap-2'}>
          <button type="button" aria-label={'Scroll '+title+' left'} disabled={!canScrollLeft} className="hidden sm:block rounded-full border border-border bg-surface p-2 text-muted transition-all duration-150 hover:border-accent hover:text-accent active:scale-90 disabled:opacity-35" onClick={()=>scroll(-1)}><ChevronLeft size={15}/></button>
          <button type="button" aria-label={'Scroll '+title+' right'} disabled={!canScrollRight} className="hidden sm:block rounded-full border border-border bg-surface p-2 text-muted transition-all duration-150 hover:border-accent hover:text-accent active:scale-90 disabled:opacity-35" onClick={()=>scroll(1)}><ChevronRight size={15}/></button>
        </div>
      )}
    </div>
    <div className="relative col-span-full min-w-0">
      <div
        key={title}
        id={tabs ? 'home-format-panel' : undefined}
        role={tabs ? 'tabpanel' : undefined}
        aria-labelledby={panelLabel}
        ref={rail}
        {...dragProps}
        className={`no-scrollbar flex gap-4 overflow-x-auto pt-1 select-none sm:gap-5 [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] [@media(pointer:coarse)]:snap-x [@media(pointer:coarse)]:snap-proximity ${tabs ? 'pb-1' : 'pb-4'} ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {!uniqueItems.length && <p className="text-sm text-muted">No titles available yet.</p>}
        {uniqueItems.map(story=><div className="w-[44%] max-w-[12.5rem] shrink-0 snap-start sm:w-[29%] md:w-[22%] lg:w-[16%]" key={story.id}><StoryCard story={story}/></div>)}
      </div>
      {canScrollLeft && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-bg to-transparent" />
      )}
      {canScrollRight && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-bg to-transparent" />
      )}
    </div>
  </section>;
}


export function RecentlyReleased({ stories }: { stories: StoryItem[] }) {
  const today = new Date().toISOString().slice(0, 10);
  const newest = useMemo(() => {
    const seen = new Set<string>();
    return stories
      .filter(s => s.year !== null && s.year <= Number(today.slice(0, 4)) &&
        s.status !== 'upcoming' && (!s.releaseDate || s.releaseDate.slice(0, 10) <= today))
      .sort((a,b) => (b.year ?? 0) - (a.year ?? 0) || (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''))
      .filter(s => {
        if (seen.has(s.id)) return false;
        seen.add(s.id);
        return true;
      })
      .slice(0,12);
  }, [stories, today]);
  return <Rail title="Recently Released" items={newest} href="/explore?sort=newest" />;
}

export function TopStories({ stories }: { stories: StoryItem[] }) {
  const { rail: topRail, dragging: topDragging, scroll: scrollTop, dragProps: topDragProps } = useDragScroll<HTMLOListElement>();
  const { canScrollLeft, canScrollRight } = useScrollEdges(topRail, [stories.length]);
  const ranked = useMemo(() => {
    const seen = new Set<string>();
    return stories.filter(s => s.rating !== null && s.status !== 'upcoming')
      .sort((a,b) => (b.rating ?? 0) - (a.rating ?? 0))
      .filter(story => {
        const key = story.title.normalize('NFKC').trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0,10);
  }, [stories]);
  if (!ranked.length) return null;
  return (
      <section aria-label="Highest rated" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-ink sm:text-2xl">Top 10 in Pokayori</h2>
          {(canScrollLeft || canScrollRight) && (
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Scroll Top 10 left" disabled={!canScrollLeft} className="hidden sm:block rounded-full border border-border bg-surface p-2 text-muted transition-all duration-150 hover:border-accent hover:text-accent active:scale-90 disabled:opacity-35" onClick={()=>scrollTop(-1)}><ChevronLeft size={15}/></button>
              <button type="button" aria-label="Scroll Top 10 right" disabled={!canScrollRight} className="hidden sm:block rounded-full border border-border bg-surface p-2 text-muted transition-all duration-150 hover:border-accent hover:text-accent active:scale-90 disabled:opacity-35" onClick={()=>scrollTop(1)}><ChevronRight size={15}/></button>
            </div>
          )}
        </div>
        <div className="relative min-w-0">
        <ol
          ref={topRail}
          {...topDragProps}
          className={`animate-pk-fade no-scrollbar flex gap-4 overflow-x-auto pb-4 pt-1 select-none sm:gap-5 [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] [@media(pointer:coarse)]:snap-x [@media(pointer:coarse)]:snap-proximity ${
            topDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {ranked.map((story,index)=><li key={story.id} className="w-[86%] max-w-[18.5rem] shrink-0 snap-start sm:w-[46%] md:w-[34%] lg:w-[calc(25%-15px)]">
            <Link href={storyPath(story)} className="group flex items-center gap-3.5 rounded-2xl border border-border bg-surface p-3 sm:p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent hover:bg-elevated">
              <span className="w-7 shrink-0 text-center font-display text-2xl font-bold tabular-nums text-accent transition-colors group-hover:text-accent">{String(index+1).padStart(2,'0')}</span>
              <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/5"><SafeCoverImage src={story.coverImage} alt={story.title} mediaType={story.mediaType} className="h-full w-full"/></div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink group-hover:text-accent">{story.title}</p>
                <p className="truncate text-[11px] text-muted">{FORMAT_DISPLAY[story.mediaType]} · {story.year ?? 'Classic'} · {formatUnitText(story.totalUnits,story.unitLabel,story.status)}</p>
                <p className="flex items-center gap-1 text-xs font-semibold text-accent"><Star size={11} fill="currentColor"/>{story.rating?.toFixed(1)}</p>
              </div>
            </Link>
          </li>)}
        </ol>
        {canScrollLeft && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-bg to-transparent" />
        )}
        {canScrollRight && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-bg to-transparent" />
        )}
        </div>
      </section>
  );
}
