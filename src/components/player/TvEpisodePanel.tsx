'use client';

import React, { useEffect, useState } from 'react';
import { episodeKey, type EpisodeWatchMap } from '@/lib/media/watched';

interface SeasonInfo {
  number: number;
  name: string;
  episodeCount: number;
}

interface EpisodeInfo {
  number: number;
  name: string;
  runtime: number | null;
  still: string | null;
  airDate: string | null;
}

interface TvEpisodePanelProps {
  tmdbId: number;
  season: number;
  episode: number;
  onSelect: (season: number, episode: number) => void;
  onSeasonEpisodeCount?: (count: number) => void;
  watchStates?: EpisodeWatchMap;
  onToggleWatched?: (season: number, episode: number) => void;
}

export function TvEpisodePanel({
  tmdbId,
  season,
  episode,
  onSelect,
  onSeasonEpisodeCount,
  watchStates,
  onToggleWatched,
}: TvEpisodePanelProps) {
  const [seasons, setSeasons] = useState<SeasonInfo[]>([]);
  const [episodes, setEpisodes] = useState<EpisodeInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [gridView, setGridView] = useState(() => {
    try {
      return localStorage.getItem('pokayori:tv-episodes:view') === 'grid';
    } catch {
      return false;
    }
  });
  const toggleGridView = () => {
    setGridView((v) => {
      const next = !v;
      try {
        localStorage.setItem('pokayori:tv-episodes:view', next ? 'grid' : 'list');
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/tmdb/tv?id=${tmdbId}&season=${season}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { seasons: [], episodes: [] }))
      .then((data: { seasons?: SeasonInfo[]; episodes?: EpisodeInfo[] }) => {
        const nextSeasons = Array.isArray(data.seasons) ? data.seasons : [];
        const nextEpisodes = Array.isArray(data.episodes) ? data.episodes : [];
        setSeasons(nextSeasons);
        setEpisodes(nextEpisodes);
        if (nextEpisodes.length > 0) {
          onSeasonEpisodeCount?.(nextEpisodes.length);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setLoading(false);
      });
    return () => controller.abort();
  }, [tmdbId, season, onSeasonEpisodeCount]);

  const trimmed = query.trim().toLowerCase();
  const filtered = episodes.filter((ep) => {
    if (!trimmed) return true;
    return String(ep.number) === trimmed || ep.name.toLowerCase().includes(trimmed);
  });

  const fallbackNumbers = Array.from({ length: 12 }, (_, i) => i + 1);

  return (
    <aside
      aria-label="Seasons and episodes"
      className="flex min-w-0 flex-col space-y-3 lg:border-l lg:border-border lg:pl-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h3 className="font-display text-base font-semibold tracking-tight text-ink">
            Episodes
          </h3>
          {episodes.length > 0 && (
            <span className="text-xs tabular-nums text-muted">{episodes.length}</span>
          )}
        </div>
        {seasons.length > 1 ? (
          <select
            aria-label="Season"
            value={season}
            onChange={(e) => {
              setQuery('');
              onSelect(+e.target.value, 1);
            }}
            className="max-w-[10.5rem] rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-ink focus:border-accent focus:outline-none"
          >
            {seasons.map((s) => (
              <option key={s.number} value={s.number}>
                {s.name} ({s.episodeCount})
              </option>
            ))}
          </select>
        ) : (
          <label className="inline-flex items-center gap-1.5 text-xs text-muted">
            <span>Season</span>
            <input
              aria-label="Season"
              type="number"
              min={1}
              max={999}
              value={season}
              onChange={(e) => e.target.validity.valid && onSelect(+e.target.value || 1, 1)}
              className="w-14 rounded-md border border-border bg-surface px-2 py-1 text-xs text-ink"
            />
          </label>
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          type="search"
          placeholder="Find episode…"
          aria-label="Episode"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 flex-1 border-b border-border bg-transparent px-1 py-1.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
        />
        <button
          type="button"
          onClick={toggleGridView}
          className="rounded-md px-2 py-1 text-[11px] font-medium text-muted transition-colors duration-150 hover:bg-surface hover:text-ink"
        >
          {gridView ? 'List' : 'Grid'}
        </button>
      </div>

      {loading && episodes.length === 0 ? (
        <div className="space-y-1.5 py-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-surface" />
          ))}
        </div>
      ) : episodes.length > 0 ? (
        gridView ? (
          <div className="grid max-h-[24rem] grid-cols-5 gap-1.5 overflow-y-auto pr-0.5">
            {filtered.map((ep) => {
              const active = episode === ep.number;
              const state = watchStates?.[episodeKey(season, ep.number)];
              const isWatched = !active && state?.status === 'watched';
              const isInProgress = !active && state?.status === 'in_progress';
              const pct = state?.progress !== undefined ? Math.round(state.progress * 100) : null;
              const barWidth = Math.max(22, pct ?? 35);
              const tip = isWatched
                ? `${ep.name} · Watched (right-click to unmark)`
                : isInProgress
                  ? `${ep.name} · In progress${pct !== null ? ` (${pct}%)` : ''} · Right-click to mark watched`
                  : `${ep.name} · Right-click to mark watched`;
              return (
                <button
                  key={ep.number}
                  type="button"
                  aria-label={`Episode ${ep.number}: ${ep.name}${isWatched ? ' (watched)' : isInProgress ? ' (in progress)' : ''}`}
                  aria-pressed={active}
                  title={tip}
                  onClick={() => onSelect(season, ep.number)}
                  onContextMenu={
                    onToggleWatched
                      ? (e) => {
                          e.preventDefault();
                          onToggleWatched(season, ep.number);
                        }
                      : undefined
                  }
                  className={`relative flex h-11 items-center justify-center overflow-hidden rounded-lg text-xs font-semibold transition-all duration-150 active:scale-95 ${
                    active
                      ? 'bg-accent text-[#110f0d]'
                      : isWatched
                        ? 'border border-border bg-bg text-muted hover:text-accent'
                        : isInProgress
                          ? 'border border-border bg-surface text-ink hover:text-accent'
                          : 'bg-surface text-ink hover:text-accent'
                  }`}
                >
                  {ep.number}
                  {isWatched && (
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="absolute right-1 top-1 h-2.5 w-2.5 text-accent"
                      aria-hidden="true"
                    >
                      <path d="M3.5 8.5 6.5 11.5 12.5 5" />
                    </svg>
                  )}
                  {isInProgress && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-bg">
                      <span className="block h-full bg-accent" style={{ width: `${barWidth}%` }} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="max-h-[26rem] divide-y divide-border overflow-y-auto pr-0.5">
            {filtered.map((ep) => {
              const active = episode === ep.number;
              const state = watchStates?.[episodeKey(season, ep.number)];
              const isWatched = !active && state?.status === 'watched';
              const isInProgress = !active && state?.status === 'in_progress';
              const pct = state?.progress !== undefined ? Math.round(state.progress * 100) : null;
              const barWidth = Math.max(22, pct ?? 35);
              const tip = isWatched
                ? `${ep.name} · Watched (right-click to unmark)`
                : isInProgress
                  ? `${ep.name} · In progress${pct !== null ? ` (${pct}%)` : ''} · Right-click to mark watched`
                  : `${ep.name} · Right-click to mark watched`;
              return (
                <button
                  key={ep.number}
                  type="button"
                  aria-pressed={active}
                  title={tip}
                  onClick={() => onSelect(season, ep.number)}
                  onContextMenu={
                    onToggleWatched
                      ? (e) => {
                          e.preventDefault();
                          onToggleWatched(season, ep.number);
                        }
                      : undefined
                  }
                  className={`relative flex w-full items-center gap-2.5 overflow-hidden px-2.5 py-2.5 text-left text-xs transition-colors duration-150 ${
                    active
                      ? 'bg-surface font-medium text-ink'
                      : isWatched
                        ? 'text-muted hover:bg-surface hover:text-ink'
                        : 'text-ink hover:bg-surface'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-1.5 left-0 w-[2.5px] rounded-r-full bg-accent"
                    />
                  )}
                  {ep.still && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={ep.still}
                      alt=""
                      loading="lazy"
                      className="h-10 w-16 shrink-0 rounded object-cover opacity-90"
                    />
                  )}
                  <span
                    className={`w-6 shrink-0 font-mono text-[11px] tabular-nums ${
                      active ? 'text-accent' : 'text-muted'
                    }`}
                  >
                    {String(ep.number).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{ep.name}</span>
                  {isWatched && (
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-3.5 w-3.5 shrink-0 text-accent"
                      aria-label="Watched"
                    >
                      <path d="M3.5 8.5 6.5 11.5 12.5 5" />
                    </svg>
                  )}
                  {isInProgress && (
                    <span className="shrink-0 text-[10px] font-medium text-accent">
                      {pct !== null ? `${pct}%` : 'In progress'}
                    </span>
                  )}
                  {ep.runtime && (
                    <span className={`shrink-0 text-[10px] ${active ? 'opacity-80' : 'text-muted'}`}>
                      {ep.runtime}m
                    </span>
                  )}
                  {isInProgress && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-bg">
                      <span className="block h-full bg-accent" style={{ width: `${barWidth}%` }} />
                    </span>
                  )}
                </button>
              );
            })}
            {!filtered.length && (
              <p className="py-4 text-center text-xs text-muted">No matching episodes.</p>
            )}
          </div>
        )
      ) : (
        <div className="grid max-h-[24rem] grid-cols-4 gap-1.5 overflow-y-auto">
          {fallbackNumbers.map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`Episode ${n}`}
              aria-pressed={episode === n}
              onClick={() => onSelect(season, n)}
              className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                episode === n ? 'bg-accent text-[#110f0d]' : 'bg-surface text-ink hover:text-accent'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
