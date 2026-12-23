'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Play, X } from 'lucide-react';
import { episodeKey, type EpisodeWatchMap } from '@/lib/media/watched';
import { formatPlaybackTime } from '@/lib/media/playerPrefs';
import { EpisodeStill, episodeTitle, isUpcomingEpisode, type EpisodeInfo } from './EpisodePicker';
import { useWatchEpisodes } from './useWatchEpisodes';

export function MovieTvEpisodeModal({ season, seasons, tvId, episode, episodes, watchStates, onClose, onSelect }: {
  season: number; seasons: { number: number; name: string }[]; tvId: number | null;
  episode: number; episodes: EpisodeInfo[]; watchStates: EpisodeWatchMap;
  onClose: () => void; onSelect: (season: number, episode: number) => void;
}) {
  const [browsed, setBrowsed] = useState(season);
  const { episodeMetadata, metadataLoading } = useWatchEpisodes({
    anime: false, tvId, aniId: null, malId: null, season: browsed, enabled: browsed !== season,
  });
  const dialog = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const list = browsed === season ? episodes : episodeMetadata?.episodes ?? [];
  useEffect(() => {
    const button = current.current;
    if (button && dialog.current) {
      const scroll = button.parentElement;
      if (scroll) scroll.scrollTop = Math.max(0, button.offsetTop - 8);
    }
  }, [browsed]);
  return <div className="movie-tv-modal-backdrop" onClick={onClose}>
    <div ref={dialog} role="dialog" aria-modal="true" aria-label="Episodes" className="movie-tv-episode-modal"
      onClick={event => event.stopPropagation()} onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape') { event.preventDefault(); onClose(); }
        if (event.key !== 'Tab' || !dialog.current) return;
        const items = Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled)'));
        if (!items.length) return;
        if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0].focus(); }
      }}>
      <header className="movie-tv-modal-header">
        <h2>Episodes</h2>
        {seasons.length > 1 && <select aria-label="Season" value={browsed} onChange={event => setBrowsed(Number(event.target.value))}>
          {seasons.map(item => <option key={item.number} value={item.number}>{item.number === 0 ? 'Specials' : `Season ${item.number}`}</option>)}
        </select>}
        <button type="button" autoFocus aria-label="Close episodes" onClick={onClose}><X size={20} /></button>
      </header>
      <div className="movie-tv-modal-list">
        {metadataLoading && browsed !== season ? <div role="status" aria-label="Loading episodes" className="space-y-2">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="flex items-center gap-3 p-2">
            <div className="pk-shimmer aspect-video w-24 shrink-0 rounded-md bg-elevated" />
            <div className="flex-1 space-y-2"><div className="pk-shimmer h-4 w-3/4 rounded bg-elevated" /><div className="pk-shimmer h-3 w-1/3 rounded bg-elevated" /></div>
          </div>)}
        </div> : !list.length ? <p>No episodes available.</p> : list.map(item => {
          const active = browsed === season && item.number === episode;
          const watch = watchStates[episodeKey(browsed, item.number)];
          const percent = watch?.status === 'in_progress' && watch.progress != null ? Math.min(99, Math.round(watch.progress * 100)) : null;
          const duration = watch?.duration ?? (item.runtime ? item.runtime * 60 : undefined);
          return <button key={item.number} ref={active ? current : undefined} type="button" aria-pressed={active}
            disabled={isUpcomingEpisode(item.airDate)} className="movie-tv-modal-episode" onClick={() => onSelect(browsed, item.number)}>
            <span className="movie-tv-modal-still"><EpisodeStill episode={item} />{active && <Play size={18} fill="currentColor" />}</span>
            <span className="movie-tv-modal-info">
              <span className="movie-tv-modal-title">{item.number}　{episodeTitle(item.title, item.number) || `Episode ${item.number}`}</span>
              {item.overview && <span className="movie-tv-modal-description">{item.overview}</span>}
              {watch?.status === 'watched' ? <span className="movie-tv-modal-progress"><Check size={13} /> Watched</span> :
                watch?.status === 'in_progress' && <span className="movie-tv-modal-progress">
                  {watch.seconds != null && formatPlaybackTime(watch.seconds)}
                  {watch.seconds != null && duration ? ` / ${formatPlaybackTime(duration)}` : ''}
                  {percent !== null && ` · ${percent}% watched`}
                  {percent !== null && <span className="movie-tv-modal-progress-track"><span style={{ width: `${percent}%` }} /></span>}
                </span>}
            </span>
            {duration && (!watch || watch.seconds == null) && <span className="movie-tv-modal-duration">{formatPlaybackTime(duration)}</span>}
          </button>;
        })}
      </div>
    </div>
  </div>;
}
