'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Image as ImageIcon, Play } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import { episodeKey, type EpisodeWatchMap } from '@/lib/media/watched';
import { formatPlaybackTime } from '@/lib/media/playerPrefs';

export interface EpisodeInfo {
  number: number;
  title: string | null;
  image: string | null;
  fallbackImage?: string | null;
  airDate: string | null;
  runtime?: number | null;
  overview?: string | null;
}

export function isUpcomingEpisode(airDate: string | null | undefined) {
  return Boolean(airDate && Date.parse(airDate) > Date.now());
}

export function episodeTitle(title: string | null | undefined, number: number) {
  const prefix = new RegExp(`^(?:(?:episode|ep\\.?)\\s*#?0*${number}(?!\\d)(?:[\\s:.–—-]+|$))+`, 'i');
  return title?.trim().replace(prefix, '').trim() || null;
}

export function EpisodeStill({ episode }: { episode: EpisodeInfo }) {
  const [failures, setFailures] = useState<string[]>([]);
  const image = [episode.image, episode.fallbackImage].find((src): src is string => Boolean(src && !failures.includes(src)));
  if (image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img key={image} src={image} alt="" draggable={false} loading="lazy" decoding="async"
        onError={() => setFailures((current) => current.includes(image) ? current : [...current, image])}
        className="h-full w-full object-cover" />
    );
  }
  return (
    <span role="img" aria-label={`No image for episode ${episode.number}`}
      className="grid h-full place-items-center bg-gradient-to-br from-surface to-elevated text-muted">
      <ImageIcon size={18} strokeWidth={1.5} aria-hidden="true" />
    </span>
  );
}

export function EpisodePicker({
  episodes, episode, season, seasonControl, layoutControl, watchStates, onSelect, onToggleWatched, children, sidebar = false, detailedProgress = false,
}: {
  sidebar?: boolean;
  detailedProgress?: boolean;
  episodes: EpisodeInfo[];
  episode: number;
  season: number;
  seasonControl?: React.ReactNode;
  layoutControl?: React.ReactNode;
  watchStates: EpisodeWatchMap;
  onSelect: (number: number) => void;
  onToggleWatched: (number: number) => void;
  children?: React.ReactNode;
}) {
  const { rail, dragging, scroll, dragProps } = useDragScroll<HTMLUListElement>({ dragOnButtons: true });
  const activeCard = useRef<HTMLLIElement>(null);
  const { canScrollLeft, canScrollRight } = useScrollEdges(rail, [episodes.length]);
  const statusId = useId();

  useEffect(() => {
    const list = rail.current;
    const card = activeCard.current;
    if (!list?.clientWidth) return;
    if (!card) {
      list.scrollLeft = 0;
      return;
    }
    if (sidebar) {
      const top = card.offsetTop;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (top + card.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + card.offsetHeight - list.clientHeight;
      return;
    }
    const left = Math.max(0, card.offsetLeft - 2);
    const right = left + card.offsetWidth + 4;
    if (left < list.scrollLeft) list.scrollLeft = left;
    else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth;
  }, [episode, episodes, rail, season, sidebar]);

  return (
    <section aria-label="Episodes" className={sidebar ? "watch-sidebar-content min-w-0" : "min-w-0 space-y-3"}>
      {sidebar && layoutControl ? <div className="watch-sidebar-heading">
        <div className="watch-sidebar-title-row">
          <h2 className="font-display text-xl font-semibold text-ink">Episodes</h2>{layoutControl}
        </div>
        {seasonControl}
      </div> : <div className={sidebar ? "watch-sidebar-heading" : "flex flex-wrap items-center justify-between gap-x-3 gap-y-1"}>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3">
          <h2 className={sidebar ? "font-display text-xl font-semibold text-ink" : "font-display text-2xl font-semibold tracking-tight text-ink"}>Episodes</h2>
          {seasonControl}
          {!sidebar && layoutControl}
        </div>
        {!sidebar && episodes.length > 1 && (
          <div className="ml-auto flex gap-1">
            <Button variant="ghost" size="sm" className="pk-touch-target" aria-label="Scroll to previous episodes"
              disabled={!canScrollLeft} onClick={() => scroll(-1)}>
              <ChevronLeft size={18} aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" className="pk-touch-target" aria-label="Scroll to more episodes"
              disabled={!canScrollRight} onClick={() => scroll(1)}>
              <ChevronRight size={18} aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>}
      {episodes.length > 0 && (
        <ul ref={rail} {...dragProps}
          className={`no-scrollbar relative grid min-w-0 list-none auto-cols-[62%] grid-flow-col gap-3 overflow-x-auto overscroll-x-contain px-0.5 pb-3 pt-0.5 min-[430px]:auto-cols-[43%] sm:auto-cols-[30%] md:auto-cols-[calc((100%-3rem)/4)] lg:auto-cols-[calc((100%-3rem)/5)] ${sidebar ? 'watch-sidebar-list !grid-flow-row !auto-cols-auto !grid-cols-1 overflow-y-auto overflow-x-hidden' : ''} ${dragging ? 'cursor-grabbing select-none' : 'cursor-grab'}`}
        >
          {episodes.map((entry) => {
            const active = entry.number === episode;
            const upcoming = isUpcomingEpisode(entry.airDate);
            const watch = watchStates[episodeKey(season, entry.number)];
            const progress = watch?.status === 'in_progress' && watch.progress !== undefined
              ? Math.round(watch.progress * 100) : null;
            const duration = watch?.duration ?? (entry.runtime && entry.runtime > 0 ? entry.runtime * 60 : undefined);
            const percent = progress === null ? null : Math.min(99, progress);
            const label = `Episode ${entry.number}`;
            const title = episodeTitle(entry.title, entry.number);
            return (
              <li key={entry.number} ref={active ? activeCard : undefined} className="min-w-0">
                <button type="button" aria-label={title ? `${label}, ${title}` : label}
                  aria-describedby={active || upcoming || watch ? `${statusId}-${entry.number}` : undefined}
                  aria-pressed={active} disabled={upcoming} onClick={() => onSelect(entry.number)}
                  onContextMenu={(event) => { event.preventDefault(); onToggleWatched(entry.number); }}
                  className={sidebar ? "watch-episode-button group grid w-full select-none grid-cols-[42%_minmax(0,1fr)] items-center gap-2.5 rounded-lg p-1.5 text-left disabled:cursor-not-allowed" : "watch-episode-button group flex w-full select-none flex-col gap-2 rounded-lg text-left disabled:cursor-not-allowed"}>
                  <span className={`relative block aspect-video w-full overflow-hidden rounded-lg bg-surface ring-1 ring-inset ${active ? 'ring-accent' : 'ring-border group-hover:ring-muted'}`}>
                    <EpisodeStill key={JSON.stringify([entry.image, entry.fallbackImage])} episode={entry} />
                    {active && <span className={sidebar ? "absolute bottom-1 left-1 grid h-5 w-5 place-items-center rounded-full bg-bg text-accent" : "absolute left-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-bg text-accent"} aria-hidden="true"><Play size={14} fill="currentColor" /></span>}
                    {!detailedProgress && progress !== null && (
                      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-bg">
                        <span className="block h-full bg-accent" style={{ width: `${progress}%` }} />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 space-y-0.5">
                    <span className={`block text-xs tabular-nums ${active ? 'font-semibold text-accent' : 'text-muted'}`}>{label}</span>
                    {title && <span className="line-clamp-2 text-sm font-medium leading-snug text-ink">{title}</span>}
                    <span id={`${statusId}-${entry.number}`} className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      {upcoming && <span>Upcoming</span>}
                      {!detailedProgress && sidebar && !upcoming && typeof entry.runtime === 'number' && entry.runtime > 0 && <span>{entry.runtime}m</span>}
                      {watch?.status === 'watched' && <span className="inline-flex items-center gap-1 text-sage"><Check size={13} aria-hidden="true" /> Watched</span>}
                      {detailedProgress && !upcoming && watch?.status !== 'watched' && (watch?.seconds || 0) > 0 ? (
                        <span>{formatPlaybackTime(watch!.seconds!)}{duration ? ` / ${formatPlaybackTime(duration)}` : ''}{percent !== null ? ` · ${percent}% watched` : ''}</span>
                      ) : detailedProgress ? (!upcoming && watch?.status === 'in_progress' && percent !== null ? <span>{percent}% watched</span>
                        : !upcoming && watch?.status !== 'watched' && duration ? <span>{formatPlaybackTime(duration)}</span> : null)
                        : watch?.status === 'in_progress' && <span>{progress === null ? 'In progress' : `${progress}% watched`}</span>}
                    </span>
                    {detailedProgress && watch?.status === 'in_progress' && percent !== null && (
                      <span aria-hidden="true" className="block h-1 overflow-hidden rounded-full bg-border">
                        <span className="block h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {children}
    </section>
  );
}
