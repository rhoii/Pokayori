'use client';

import { type EpisodeInfo } from './EpisodePicker';
import { MovieTvEpisodeModal } from './MovieTvEpisodeModal';
import type { EpisodeWatchMap } from '@/lib/media/watched';
import type { useMovieTvScreening } from './useMovieTvScreening';

export function MovieTvScreeningOverlay({ screening, episodic, episodes, season, seasons, tvId, episode, watchStates,
  canAdvance, auto, error, onNext, onSelect, onRetry }: {
  screening: ReturnType<typeof useMovieTvScreening>; episodic: boolean; episodes: EpisodeInfo[];
  season: number; seasons: { number: number; name: string }[]; tvId: number | null; episode: number; watchStates: EpisodeWatchMap; canAdvance: boolean;
  auto: boolean; error?: string; onNext: () => void; onSelect: (season: number, episode: number) => void;
  onRetry: () => void;
}) {
  if (!screening.active && !screening.episodesOpen && !screening.loading) return null;
  return <>
    {screening.episodesOpen && <MovieTvEpisodeModal season={season} seasons={seasons} tvId={tvId} episode={episode}
      episodes={episodes} watchStates={watchStates} onClose={screening.closeEpisodes}
      onSelect={(s, n) => { screening.closeEpisodes(); onSelect(s, n); }} />}
    {screening.active && episodic && canAdvance && screening.remaining !== null && <div className="movie-tv-up-next" role="group" aria-label="Up next">
      {auto && <span>Up next in {screening.remaining}s</span>}
      <button type="button" onClick={onNext}>Next Episode</button>
      {auto && <button type="button" onClick={screening.cancel}>Cancel</button>}
    </div>}
    {screening.loading === 'loading' && <span className="sr-only" role="status">Loading episode…</span>}
    {screening.loading === 'slow' && <div className="movie-tv-loading" role="status">
      Still loading <button type="button" onClick={onRetry}>Retry</button>
    </div>}
    {error && <div className="movie-tv-loading" role="status">{error} <button type="button" onClick={onRetry}>Retry</button></div>}
  </>;
}
