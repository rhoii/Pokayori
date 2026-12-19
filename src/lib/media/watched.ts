import { notifyProgressChanged } from './progressEvents';

const STORAGE_PREFIX = 'pokayori:watch-progress:';
export const WATCHED_THRESHOLD = 0.85;

export type EpisodeWatchStatus = 'in_progress' | 'watched';

export interface EpisodeWatchState {
  status: EpisodeWatchStatus;
  /** Playback completion fraction between 0 and 1, when known. */
  progress?: number;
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

function saveEpisodeStates(storyId: string, states: EpisodeWatchMap): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PREFIX + storyId, JSON.stringify(states));
    notifyProgressChanged();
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
  saveEpisodeStates(storyId, next);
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
