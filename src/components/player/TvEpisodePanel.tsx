'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Grid3X3, LayoutGrid, List as ListIcon, Play } from 'lucide-react';
import { episodeKey, type EpisodeWatchMap } from '@/lib/media/watched';

export interface TvSeasonInfo {
  number: number;
  name: string;
  episodeCount: number;
}

export interface TvEpisodeInfo {
  number: number;
  name: string;
  runtime: number | null;
  still: string | null;
  airDate: string | null;
}

type TvEpisodeViewMode = 'gallery' | 'list' | 'compact';

interface TvEpisodePanelProps {
  tmdbId: number;
  season: number;
  episode: number;
  theaterMode?: boolean;
  storyBackdrop?: string | null;
  onSelect: (season: number, episode: number) => void;
  onSeasonEpisodeCount?: (count: number) => void;
  onActiveEpisodeMeta?: (meta: TvEpisodeInfo | null) => void;
  watchStates?: EpisodeWatchMap;
  onToggleWatched?: (season: number, episode: number) => void;
}

function isFutureAirDate(airDate: string | null): boolean {
  if (!airDate) return false;
  const parsed = Date.parse(airDate);
  if (!Number.isFinite(parsed)) return false;
  return parsed > Date.now();
}

export function TvEpisodePanel({
  tmdbId,
  season,
  episode,
  theaterMode = false,
  storyBackdrop = null,
  onSelect,
  onSeasonEpisodeCount,
  onActiveEpisodeMeta,
  watchStates,
  onToggleWatched,
}: TvEpisodePanelProps) {
  const [seasons, setSeasons] = useState<TvSeasonInfo[]>([]);
  const [episodes, setEpisodes] = useState<TvEpisodeInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [failedStills, setFailedStills] = useState<Record<number, boolean>>({});
  const listContainerRef = useRef<HTMLDivElement>(null);
  const activeRowRef = useRef<HTMLButtonElement>(null);

  const [sidebarView, setSidebarView] = useState<TvEpisodeViewMode>(() => {
    try {
      const saved = localStorage.getItem('pokayori:tv-episodes:view:sidebar');
      if (saved === 'gallery' || saved === 'list' || saved === 'compact') return saved;
      const legacy = localStorage.getItem('pokayori:tv-episodes:view');
      if (legacy === 'grid') return 'compact';
    } catch {
      // Private session
    }
    return 'list';
  });

  const [fullView, setFullView] = useState<TvEpisodeViewMode>(() => {
    try {
      const saved = localStorage.getItem('pokayori:tv-episodes:view:full');
      if (saved === 'gallery' || saved === 'list' || saved === 'compact') return saved;
    } catch {
      // Private session
    }
    return 'gallery';
  });

  const activeView: TvEpisodeViewMode = theaterMode ? fullView : sidebarView;
  const setActiveView = (next: TvEpisodeViewMode) => {
    if (theaterMode) {
      setFullView(next);
      try {
        localStorage.setItem('pokayori:tv-episodes:view:full', next);
      } catch {}
    } else {
      setSidebarView(next);
      try {
        localStorage.setItem('pokayori:tv-episodes:view:sidebar', next);
      } catch {}
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailedStills({});
    fetch(`/api/tmdb/tv?id=${tmdbId}&season=${season}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { seasons: [], episodes: [] }))
      .then((data: { seasons?: TvSeasonInfo[]; episodes?: TvEpisodeInfo[] }) => {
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

  useEffect(() => {
    const current = episodes.find((ep) => ep.number === episode) ?? null;
    onActiveEpisodeMeta?.(current);
  }, [episodes, episode, onActiveEpisodeMeta]);

  const pageSize = episodes.length > 120 ? 50 : 60;
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (episodes.length <= pageSize) {
      setPage(0);
      return;
    }
    const idx = episodes.findIndex((ep) => ep.number === episode);
    if (idx >= 0) {
      setPage(Math.floor(idx / pageSize));
    }
  }, [episode, episodes, pageSize]);

  // Gently scroll active episode into view inside the sidebar container only
  useEffect(() => {
    const container = listContainerRef.current;
    const row = activeRowRef.current;
    if (!container || !row || theaterMode) return;
    if (episode <= 1) {
      if (typeof container.scrollTo === 'function') container.scrollTo({ top: 0 });
      return;
    }
    const rowTop = row.offsetTop;
    const rowBottom = rowTop + row.clientHeight;
    if (rowTop < container.scrollTop || rowBottom > container.scrollTop + container.clientHeight) {
      const targetTop = rowTop - container.clientHeight / 2 + row.clientHeight / 2;
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
      }
    }
  }, [episode, activeView, page, theaterMode]);

  const trimmed = query.trim().toLowerCase();
  const visibleEpisodes = useMemo(() => {
    if (trimmed) {
      return episodes.filter(
        (ep) => String(ep.number) === trimmed || ep.name.toLowerCase().includes(trimmed)
      );
    }
    if (episodes.length > pageSize) {
      const start = page * pageSize;
      return episodes.slice(start, start + pageSize);
    }
    return episodes;
  }, [episodes, trimmed, page, pageSize]);

  const fallbackNumbers = Array.from({ length: 12 }, (_, i) => i + 1);
  const seasonLabel =
    seasons.find((s) => s.number === season)?.name ||
    (season === 0 ? 'Specials' : `Season ${season}`);

  const renderInner = () => (
    <div
      className={`flex min-w-0 flex-col ${
        theaterMode
          ? 'space-y-6 border-t border-border pt-6'
          : 'min-h-0 flex-1 space-y-3 lg:border-l lg:border-border lg:pl-5'
      }`}
    >
      {/* Header: Episodes + Count + Season Selector + View Switcher */}
      <div
        className={
          theaterMode
            ? 'flex flex-wrap items-center justify-between gap-4'
            : 'space-y-2.5'
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-baseline gap-2.5">
            <h3
              className={`font-display font-semibold tracking-tight text-ink ${
                theaterMode ? 'text-xl' : 'text-base'
              }`}
            >
              Episodes
            </h3>
            {episodes.length > 0 && (
              <span className="text-xs tabular-nums text-muted">{episodes.length}</span>
            )}
          </div>

          {/* Full-width Season Dropdown beside heading */}
          {theaterMode && seasons.length > 1 && (
            <select
              aria-label="Season"
              value={season}
              onChange={(e) => {
                setQuery('');
                onSelect(+e.target.value, 1);
              }}
              className="max-w-[14rem] rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
            >
              {seasons.map((s) => (
                <option key={s.number} value={s.number}>
                  {s.name} ({s.episodeCount})
                </option>
              ))}
            </select>
          )}

          {/* Sidebar compact 3-mode View Switcher */}
          {!theaterMode && (
            <div className="flex items-center gap-1.5">
              {episodes.length > pageSize && (
                <select
                  aria-label="Episode range"
                  className="rounded-md border border-border bg-surface px-1.5 py-1 text-[11px] text-ink focus:border-accent focus:outline-none"
                  value={page}
                  onChange={(e) => {
                    setPage(+e.target.value);
                    setQuery('');
                  }}
                >
                  {Array.from({ length: Math.ceil(episodes.length / pageSize) }, (_, i) => (
                    <option key={i} value={i}>
                      {i * pageSize + 1}–{Math.min(episodes.length, (i + 1) * pageSize)}
                    </option>
                  ))}
                </select>
              )}
              <div
                className="inline-flex items-center rounded-md border border-border bg-surface p-0.5"
                role="group"
                aria-label="Episode view mode"
              >
                <button
                  type="button"
                  aria-label="Gallery"
                  aria-pressed={activeView === 'gallery'}
                  title="Gallery view"
                  onClick={() => setActiveView('gallery')}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded transition-colors ${
                    activeView === 'gallery' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  <LayoutGrid size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="List"
                  aria-pressed={activeView === 'list'}
                  title="Thumbnail list"
                  onClick={() => setActiveView('list')}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded transition-colors ${
                    activeView === 'list' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  <ListIcon size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Grid"
                  aria-pressed={activeView === 'compact'}
                  title="Compact number grid"
                  onClick={() => setActiveView('compact')}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded transition-colors ${
                    activeView === 'compact' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  <Grid3X3 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Full-width Right Controls: Search + Range + 3-Mode View Switcher */}
        {theaterMode && (
          <div className="flex flex-wrap items-center gap-2.5">
            {episodes.length > 10 && (
              <input
                type="search"
                placeholder="Find episode…"
                aria-label="Episode"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && trimmed && visibleEpisodes.length > 0) {
                    setQuery('');
                    onSelect(season, visibleEpisodes[0].number);
                  }
                }}
                className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none sm:w-44"
              />
            )}
            {episodes.length > pageSize && (
              <select
                aria-label="Episode range"
                className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                value={page}
                onChange={(e) => {
                  setPage(+e.target.value);
                  setQuery('');
                }}
              >
                {Array.from({ length: Math.ceil(episodes.length / pageSize) }, (_, i) => (
                  <option key={i} value={i}>
                    {i * pageSize + 1}–{Math.min(episodes.length, (i + 1) * pageSize)}
                  </option>
                ))}
              </select>
            )}
            <div
              className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5 text-xs"
              role="group"
              aria-label="Episode view mode"
            >
              <button
                type="button"
                aria-label="Gallery"
                aria-pressed={activeView === 'gallery'}
                onClick={() => setActiveView('gallery')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  activeView === 'gallery' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <LayoutGrid size={13} aria-hidden="true" />
                <span>Gallery</span>
              </button>
              <button
                type="button"
                aria-label="List"
                aria-pressed={activeView === 'list'}
                onClick={() => setActiveView('list')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  activeView === 'list' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <ListIcon size={13} aria-hidden="true" />
                <span>List</span>
              </button>
              <button
                type="button"
                aria-label="Grid"
                aria-pressed={activeView === 'compact'}
                onClick={() => setActiveView('compact')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  activeView === 'compact' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <Grid3X3 size={13} aria-hidden="true" />
                <span>Grid</span>
              </button>
            </div>
          </div>
        )}

        {/* Sidebar Season Selector + Search */}
        {!theaterMode && (
          <div className="space-y-2">
            {seasons.length > 1 ? (
              <select
                aria-label="Season"
                value={season}
                onChange={(e) => {
                  setQuery('');
                  onSelect(+e.target.value, 1);
                }}
                className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
              >
                {seasons.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.name} ({s.episodeCount})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-[11px] font-medium text-muted">{seasonLabel}</p>
            )}

            {episodes.length > 8 && (
              <input
                type="search"
                placeholder="Find episode or number…"
                aria-label="Episode"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && trimmed && visibleEpisodes.length > 0) {
                    setQuery('');
                    onSelect(season, visibleEpisodes[0].number);
                  }
                }}
                className="w-full border-b border-border bg-transparent px-1 py-1.5 text-xs text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none"
              />
            )}
          </div>
        )}
      </div>

      {/* Loading Skeleton */}
      {loading && episodes.length === 0 ? (
        <div
          className={
            theaterMode
              ? 'grid grid-cols-1 gap-x-6 gap-y-8 min-[460px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              : 'space-y-2.5 py-1'
          }
        >
          {Array.from({ length: theaterMode ? 8 : 6 }).map((_, i) =>
            theaterMode ? (
              <div key={i} className="space-y-2">
                <div className="aspect-video w-full animate-pulse rounded-[6px] bg-surface" />
                <div className="h-3 w-20 animate-pulse rounded bg-surface" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-surface" />
              </div>
            ) : (
              <div key={i} className="flex items-center gap-3">
                <div className="aspect-video w-[114px] shrink-0 animate-pulse rounded-[5px] bg-surface" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-16 animate-pulse rounded bg-surface" />
                  <div className="h-3.5 w-4/5 animate-pulse rounded bg-surface" />
                </div>
              </div>
            )
          )}
        </div>
      ) : episodes.length > 0 ? (
        activeView === 'gallery' ? (
          /* Cinematic Thumbnail Gallery */
          <div
            ref={listContainerRef}
            className={
              theaterMode
                ? 'grid grid-cols-1 gap-x-6 gap-y-8 min-[460px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                : 'grid max-h-[34rem] min-h-0 flex-1 grid-cols-1 gap-y-6 overflow-y-auto pr-1 lg:max-h-none'
            }
          >
            {visibleEpisodes.map((ep) => {
              const isActive = episode === ep.number;
              const thumbSrc = !failedStills[ep.number] && ep.still ? ep.still : storyBackdrop;
              const upcoming = isFutureAirDate(ep.airDate);
              const state = watchStates?.[episodeKey(season, ep.number)];
              const isWatched = !isActive && state?.status === 'watched';
              const isInProgress = !isActive && state?.status === 'in_progress';
              const pct = state?.progress !== undefined ? Math.round(state.progress * 100) : null;
              const barWidth = isWatched ? 100 : isInProgress ? Math.max(14, pct ?? 35) : 0;
              const statusLabel = isWatched
                ? 'Watched (right-click to unmark)'
                : isInProgress
                  ? `In progress${pct !== null ? ` (${pct}%)` : ''} · Right-click to mark watched`
                  : 'Right-click to mark watched';

              return (
                <button
                  key={ep.number}
                  ref={isActive ? activeRowRef : undefined}
                  type="button"
                  aria-label={`Episode ${ep.number}: ${ep.name}${isWatched ? ' (watched)' : isInProgress ? ' (in progress)' : ''}`}
                  aria-pressed={isActive}
                  title={`Episode ${String(ep.number).padStart(2, '0')} — ${ep.name} · ${statusLabel}`}
                  onClick={() => onSelect(season, ep.number)}
                  onContextMenu={
                    onToggleWatched
                      ? (e) => {
                          e.preventDefault();
                          onToggleWatched(season, ep.number);
                        }
                      : undefined
                  }
                  className="group flex w-full flex-col text-left focus:outline-none"
                >
                  <div
                    className={`relative aspect-video w-full overflow-hidden rounded-[6px] bg-surface transition-all duration-200 ${
                      isActive
                        ? 'ring-1 ring-accent'
                        : 'ring-1 ring-transparent group-hover:ring-border'
                    }`}
                  >
                    {thumbSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbSrc}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={() => {
                          if (!failedStills[ep.number]) {
                            setFailedStills((prev) => ({ ...prev, [ep.number]: true }));
                          }
                        }}
                        className={`h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
                          isWatched || upcoming ? 'opacity-70' : ''
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-display text-lg text-muted">
                        {String(ep.number).padStart(2, '0')}
                      </div>
                    )}

                    {isActive && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.9)' }}
                        className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#f2ebe1] ring-1 ring-inset ring-accent"
                      >
                        <Play size={9} className="fill-current text-accent" />
                        <span>Playing</span>
                      </span>
                    )}

                    {ep.runtime ? (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.86)' }}
                        className="absolute bottom-2 right-2 rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#f2ebe1]"
                      >
                        {ep.runtime}m
                      </span>
                    ) : null}

                    {isWatched && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.86)' }}
                        className="absolute right-2 top-2 inline-flex h-5 w-5 items-center justify-center rounded-full text-accent"
                      >
                        <Check size={11} strokeWidth={2.5} />
                      </span>
                    )}

                    {barWidth > 0 && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.78)' }}
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
                      >
                        <span className="block h-full bg-accent" style={{ width: `${barWidth}%` }} />
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 pt-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-muted">
                      <span className={isActive ? 'font-medium text-accent' : ''}>
                        Episode {String(ep.number).padStart(2, '0')}
                        {upcoming ? ' · Upcoming' : ''}
                      </span>
                      {isInProgress && pct !== null && (
                        <span className="text-[10px] text-accent">{pct}%</span>
                      )}
                    </div>
                    <p
                      className={`line-clamp-2 text-[15px] leading-snug transition-colors duration-150 ${
                        isActive
                          ? 'font-semibold text-ink'
                          : isWatched
                            ? 'font-medium text-muted group-hover:text-ink'
                            : 'font-medium text-ink group-hover:text-accent'
                      }`}
                    >
                      {ep.name}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : activeView === 'list' ? (
          /* Editorial Horizontal Thumbnail Rows */
          <div
            ref={listContainerRef}
            className={
              'relative divide-y divide-border ' +
              (theaterMode
                ? 'grid grid-cols-1 gap-x-8 sm:grid-cols-2'
                : 'max-h-[34rem] min-h-0 flex-1 overflow-y-auto lg:max-h-none')
            }
          >
            {visibleEpisodes.map((ep) => {
              const isActive = episode === ep.number;
              const thumbSrc = !failedStills[ep.number] && ep.still ? ep.still : storyBackdrop;
              const upcoming = isFutureAirDate(ep.airDate);
              const state = watchStates?.[episodeKey(season, ep.number)];
              const isWatched = !isActive && state?.status === 'watched';
              const isInProgress = !isActive && state?.status === 'in_progress';
              const pct = state?.progress !== undefined ? Math.round(state.progress * 100) : null;
              const barWidth = isWatched ? 100 : isInProgress ? Math.max(16, pct ?? 35) : 0;
              const statusLabel = isWatched
                ? 'Watched (right-click to unmark)'
                : isInProgress
                  ? `In progress${pct !== null ? ` (${pct}%)` : ''} · Right-click to mark watched`
                  : 'Right-click to mark watched';

              return (
                <button
                  key={ep.number}
                  ref={isActive ? activeRowRef : undefined}
                  type="button"
                  aria-label={`Episode ${ep.number}: ${ep.name}${isWatched ? ' (watched)' : isInProgress ? ' (in progress)' : ''}`}
                  aria-pressed={isActive}
                  title={`Episode ${String(ep.number).padStart(2, '0')} — ${ep.name} · ${statusLabel}`}
                  onClick={() => onSelect(season, ep.number)}
                  onContextMenu={
                    onToggleWatched
                      ? (e) => {
                          e.preventDefault();
                          onToggleWatched(season, ep.number);
                        }
                      : undefined
                  }
                  className={
                    'group relative flex w-full items-center gap-3 px-2.5 py-2.5 text-left transition-colors duration-150 ' +
                    (isActive
                      ? 'bg-surface text-ink'
                      : isWatched
                        ? 'text-muted hover:bg-surface hover:text-ink'
                        : 'text-ink hover:bg-surface')
                  }
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-2 left-0 w-[2.5px] rounded-r-full bg-accent"
                    />
                  )}

                  <div className="relative aspect-video w-[114px] shrink-0 overflow-hidden rounded-[5px] bg-elevated sm:w-[124px]">
                    {thumbSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbSrc}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={() => {
                          if (!failedStills[ep.number]) {
                            setFailedStills((prev) => ({ ...prev, [ep.number]: true }));
                          }
                        }}
                        className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03] ${
                          isWatched || upcoming ? 'opacity-65' : ''
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-display text-xs text-muted">
                        {String(ep.number).padStart(2, '0')}
                      </div>
                    )}

                    {isActive && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.9)' }}
                        className="absolute bottom-1 left-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-[#f2ebe1] ring-1 ring-inset ring-accent"
                      >
                        <Play size={8} className="fill-current text-accent" />
                        <span>Playing</span>
                      </span>
                    )}

                    {ep.runtime ? (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.86)' }}
                        className="absolute bottom-1 right-1 rounded px-1 py-0.5 text-[9px] font-medium tabular-nums text-[#f2ebe1]"
                      >
                        {ep.runtime}m
                      </span>
                    ) : null}

                    {isWatched && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.86)' }}
                        className="absolute right-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-accent"
                      >
                        <Check size={10} strokeWidth={2.5} />
                      </span>
                    )}

                    {barWidth > 0 && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.78)' }}
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
                      >
                        <span className="block h-full bg-accent" style={{ width: `${barWidth}%` }} />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] tabular-nums text-muted">
                      <span className={isActive ? 'font-medium text-accent' : ''}>
                        Ep {String(ep.number).padStart(2, '0')}
                      </span>
                      {upcoming && <span>· Upcoming</span>}
                      {isInProgress && pct !== null && (
                        <span className="ml-auto text-[10px] text-accent">{pct}%</span>
                      )}
                    </div>
                    <p
                      className={`line-clamp-2 text-[13px] leading-snug ${
                        isActive
                          ? 'font-semibold text-ink'
                          : isWatched
                            ? 'font-normal text-muted group-hover:text-ink'
                            : 'font-medium text-ink group-hover:text-accent'
                      }`}
                    >
                      {ep.name}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          /* Compact Number Grid */
          <div
            className={`grid gap-1.5 overflow-y-auto pr-0.5 ${
              theaterMode
                ? 'grid-cols-6 sm:grid-cols-10 md:grid-cols-12'
                : 'max-h-[34rem] min-h-0 flex-1 grid-cols-5 content-start lg:max-h-none'
            }`}
          >
            {visibleEpisodes.map((ep) => {
              const isActive = episode === ep.number;
              const state = watchStates?.[episodeKey(season, ep.number)];
              const isWatched = !isActive && state?.status === 'watched';
              const isInProgress = !isActive && state?.status === 'in_progress';
              const pct = state?.progress !== undefined ? Math.round(state.progress * 100) : null;
              const barWidth = Math.max(22, pct ?? 35);
              return (
                <button
                  key={ep.number}
                  type="button"
                  aria-label={`Episode ${ep.number}: ${ep.name}${isWatched ? ' (watched)' : isInProgress ? ' (in progress)' : ''}`}
                  aria-pressed={isActive}
                  title={`Episode ${String(ep.number).padStart(2, '0')} — ${ep.name}`}
                  onClick={() => onSelect(season, ep.number)}
                  onContextMenu={
                    onToggleWatched
                      ? (e) => {
                          e.preventDefault();
                          onToggleWatched(season, ep.number);
                        }
                      : undefined
                  }
                  className={`relative flex h-10 items-center justify-center overflow-hidden rounded-md text-xs font-medium tabular-nums transition-colors duration-150 ${
                    isActive
                      ? 'bg-accent font-semibold text-accent-ink'
                      : isWatched
                        ? 'border border-border bg-bg text-muted hover:border-accent hover:text-ink'
                        : 'border border-border bg-surface text-ink hover:border-accent hover:text-accent'
                  }`}
                >
                  {ep.number}
                  {isWatched && (
                    <Check
                      size={10}
                      strokeWidth={2.5}
                      className="absolute right-1 top-1 text-accent"
                      aria-hidden="true"
                    />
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
        )
      ) : (
        /* Fallback numbered picker when TMDB episode list is unavailable */
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-4">
            {fallbackNumbers.map((n) => {
              const isActive = episode === n;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onSelect(season, n)}
                  className={`flex h-10 items-center justify-center rounded-md text-xs font-medium tabular-nums transition-colors ${
                    isActive
                      ? 'bg-accent font-semibold text-accent-ink'
                      : 'border border-border bg-surface text-ink hover:border-accent hover:text-accent'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted">
            Episode metadata unavailable — choose any episode above.
          </p>
        </div>
      )}

      {episodes.length > 0 && visibleEpisodes.length === 0 && (
        <p className="py-4 text-center text-xs text-muted">
          No episodes match &ldquo;{query}&rdquo;.
        </p>
      )}
    </div>
  );

  if (theaterMode) {
    return (
      <aside aria-label="Seasons and episodes" className="min-w-0">
        {renderInner()}
      </aside>
    );
  }

  return (
    <aside aria-label="Seasons and episodes" className="min-w-0 lg:relative">
      <div className="flex flex-col lg:absolute lg:inset-0">{renderInner()}</div>
    </aside>
  );
}
