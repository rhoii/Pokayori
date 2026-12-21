import { notifyProgressChanged } from './progressEvents';

const STORAGE_PREFIX = 'pokayori:watch-progress:';
export const WATCHED_THRESHOLD = 0.85;

export type EpisodeWatchStatus = 'in_progress' | 'watched';

export interface EpisodeWatchState {
  status: EpisodeWatchStatus;
  /** Playback completion fraction between 0 and 1, when known. */
  progress?: number;
  seconds?: number;
  duration?: number;
  updatedAt?: number;
  /** A previous viewing completed before the current replay began. */
  previouslyWatched?: boolean;
}

export type EpisodeWatchMap = Record<string, EpisodeWatchState>;

export function episodeKey(season: number, episode: number): string {
  return `${season}:${episode}`;
}

export function getEpisodeStates(storyId: string): EpisodeWatchMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + storyId);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const result: EpisodeWatchMap = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (
          v &&
          typeof v === 'object' &&
          ((v as EpisodeWatchState).status === 'in_progress' ||
            (v as EpisodeWatchState).status === 'watched')
        ) {
          const state = v as EpisodeWatchState;
          result[k] = {
            status: state.status,
            progress:
              typeof state.progress === 'number' && Number.isFinite(state.progress)
                ? Math.max(0, Math.min(1, state.progress))
                : undefined,
            ...(typeof state.seconds === 'number' && Number.isFinite(state.seconds) && state.seconds >= 0 ? { seconds: state.seconds } : {}),
            ...(typeof state.duration === 'number' && Number.isFinite(state.duration) && state.duration > 0 ? { duration: state.duration } : {}),
            ...(typeof state.updatedAt === 'number' && Number.isFinite(state.updatedAt) ? { updatedAt: state.updatedAt } : {}),
            ...(state.previouslyWatched === true ? { previouslyWatched: true } : {}),
          };
        }
      }
      return result;
    }
    return {};
  } catch {
    return {};
  }
}

// Movie/TV completion is driven by the player's ended event or an explicit user action.
export function saveEpisodePlayback(storyId: string, season: number, episode: number, state: EpisodeWatchState): EpisodeWatchMap {
  const next = getEpisodeStates(storyId);
  const key = episodeKey(season, episode);
  if (next[key]?.status === 'watched' && state.status === 'in_progress' && !state.previouslyWatched) return next;
  next[key] = state;
  saveEpisodeStates(storyId, next, state.status === 'in_progress' && (state.seconds ?? 0) > 0);
  return next;
}

function saveEpisodeStates(storyId: string, states: EpisodeWatchMap, playback = false): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PREFIX + storyId, JSON.stringify(states));
    notifyProgressChanged(playback ? storyId : undefined);
  } catch {
    // Ignore storage errors (private browsing / quota)
  }
}

export function markEpisodeInProgress(
  storyId: string,
  season: number,
  episode: number,
  progress?: number
): EpisodeWatchMap {
  const next = getEpisodeStates(storyId);
  const key = episodeKey(season, episode);
  const existing = next[key];
  const clamped =
    typeof progress === 'number' && Number.isFinite(progress)
      ? Math.max(0, Math.min(1, progress))
      : undefined;

  if (clamped !== undefined && clamped >= WATCHED_THRESHOLD) {
    next[key] = { status: 'watched', progress: 1 };
    saveEpisodeStates(storyId, next);
    return next;
  }

  // Never downgrade an episode that is already completed
  if (existing?.status === 'watched') {
    return next;
  }

  const bestProgress =
    clamped !== undefined
      ? Math.max(clamped, existing?.progress ?? 0)
      : existing?.progress;

  if (
    existing?.status === 'in_progress' &&
    existing.progress === bestProgress
  ) {
    return next;
  }

  next[key] = {
    status: 'in_progress',
    ...(bestProgress !== undefined ? { progress: bestProgress } : {}),
  };
  saveEpisodeStates(storyId, next, true);
  return next;
}

export function markEpisodeWatched(
  storyId: string,
  season: number,
  episode: number
): EpisodeWatchMap {
  const next = getEpisodeStates(storyId);
  const key = episodeKey(season, episode);
  if (next[key]?.status === 'watched') return next;
  next[key] = { status: 'watched', progress: 1 };
  saveEpisodeStates(storyId, next);
  return next;
}

export function toggleEpisodeWatched(
  storyId: string,
  season: number,
  episode: number
): EpisodeWatchMap {
  const next = getEpisodeStates(storyId);
  const key = episodeKey(season, episode);
  if (next[key]?.status === 'watched') {
    delete next[key];
  } else {
    next[key] = { status: 'watched', progress: 1 };
  }
  saveEpisodeStates(storyId, next);
  return next;
}
