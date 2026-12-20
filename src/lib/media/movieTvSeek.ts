export const MOVIE_TV_SEEK_STEPS = [5, 10, 15, 30] as const;
export type MovieTvSeekStep = typeof MOVIE_TV_SEEK_STEPS[number];
const KEY = 'pokayori:movie-tv:seek-step';

export function loadMovieTvSeekStep(): MovieTvSeekStep {
  try {
    const value = Number(localStorage.getItem(KEY));
    return MOVIE_TV_SEEK_STEPS.find(step => step === value) ?? 5;
  } catch { return 5; }
}

export function saveMovieTvSeekStep(step: MovieTvSeekStep) {
  try { localStorage.setItem(KEY, String(step)); } catch {}
}

export function movieTvSeekTarget(time: number, duration: number, delta: number): number | null {
  if (!Number.isFinite(time) || time < 0 || !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(delta)) return null;
  return Math.min(duration, Math.max(0, time + delta));
}
