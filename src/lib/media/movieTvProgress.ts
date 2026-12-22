import { episodeKey, getEpisodeStates, saveEpisodePlayback, toggleEpisodeWatched, type EpisodeWatchMap, type EpisodeWatchState } from './watched';

export type MovieTvProgressIdentity = { type: 'movie' | 'tv'; id: number; storyId: string; season: number; episode: number };
const prefix = (type: 'movie' | 'tv', id: number) => `pokayori:movie-tv:progress:v1:${type}:${id}:`;
const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export function playbackProgress(time: number, duration?: number) {
  if (!valid(time)) return null;
  const length = valid(duration) && duration > 0 ? duration : undefined;
  const seconds = Math.floor(length ? Math.min(time, length) : time);
  return { seconds, ...(length ? { duration: length, progress: Math.min(1, seconds / length) } : {}) };
}

export function toggleMovieTvWatched(id: MovieTvProgressIdentity): EpisodeWatchMap {
  const states = toggleEpisodeWatched(id.storyId, id.season, id.episode);
  try {
    const episode = episodeKey(id.season, id.episode);
    const key = prefix(id.type, id.id) + episode;
    if (states[episode]?.status === 'watched') localStorage.setItem(key, JSON.stringify(states[episode]));
    else localStorage.removeItem(key);
    localStorage.removeItem(`pokayori:play:${id.storyId}:${episode}`);
  } catch {}
  return states;
}

export function movieTvEpisodeStates(storyId: string, type: 'movie' | 'tv', id: number | null): EpisodeWatchMap {
  const states = getEpisodeStates(storyId);
  if (typeof window !== 'undefined') {
    try {
      for (const [key, state] of Object.entries(states)) {
        const seconds = Number(localStorage.getItem(`pokayori:play:${storyId}:${key}`));
        if (state.status === 'in_progress' && !state.seconds && valid(seconds) && seconds > 0) states[key] = { ...state, seconds };
      }
    } catch {}
  }
  if (!id || typeof window === 'undefined') return states;
  try {
    const base = prefix(type, id);
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(base)) continue;
      const episode = key.slice(base.length);
      const value = JSON.parse(localStorage.getItem(key) || 'null') as EpisodeWatchState | null;
      if (value && (value.status === 'watched' || value.status === 'in_progress') && valid(value.seconds)) states[episode] = value;
    }
  } catch {}
  return states;
}

export function movieTvResume(id: MovieTvProgressIdentity): number {
  if (typeof window === 'undefined') return 0;
  try {
    const legacy = localStorage.getItem(`pokayori:play:${id.storyId}:${id.season}:${id.episode}`);
    const raw = localStorage.getItem(prefix(id.type, id.id) + episodeKey(id.season, id.episode));
    const state = raw ? JSON.parse(raw) as EpisodeWatchState : null;
    if (state) return state.status !== 'watched' && valid(state.seconds) && (!state.duration || state.seconds < state.duration) ? Math.floor(state.seconds) : 0;
    return legacy !== null && valid(Number(legacy)) ? Math.floor(Number(legacy)) : 0;
  } catch { return 0; }
}

export function saveMovieTvProgress(id: MovieTvProgressIdentity, time: number, duration?: number, ended = false, observedAt = Date.now()): EpisodeWatchMap | null {
  if (typeof window === 'undefined') return null;
  try {
    const key = prefix(id.type, id.id) + episodeKey(id.season, id.episode);
    const old = (JSON.parse(localStorage.getItem(key) || 'null') as EpisodeWatchState | null) ??
      getEpisodeStates(id.storyId)[episodeKey(id.season, id.episode)];
    if (old?.updatedAt && old.updatedAt > observedAt) return movieTvEpisodeStates(id.storyId, id.type, id.id);
    const length = duration && Number.isFinite(duration) && duration > 0 ? duration : old?.duration;
    const sample = playbackProgress(time, length);
    if (!sample || (sample.seconds === 0 && !old)) return null;
    if (sample.seconds === 0 && old?.status === 'watched') return movieTvEpisodeStates(id.storyId, id.type, id.id);
    // An ended event far from the reported duration is unreliable for embeds.
    // Embed time updates can lag the ended event by several seconds.
    const completed = ended && sample.seconds > 0 && Boolean(length && length - sample.seconds <= Math.min(15, length * 0.05));
    const previouslyWatched = old?.status === 'watched' || old?.previouslyWatched === true;
    // Pause, restore and exit can report the same position long after playback
    // stopped. Those reports must not make an older story look newly watched.
    const activityAt = !completed && old?.seconds === sample.seconds && old.updatedAt
      ? old.updatedAt : observedAt;
    const state: EpisodeWatchState = { ...sample, updatedAt: activityAt,
      status: completed ? 'watched' : 'in_progress',
      ...(!completed && previouslyWatched ? { previouslyWatched: true } : {}) };
    localStorage.setItem(key, JSON.stringify(state));
    localStorage.setItem(`pokayori:play:${id.storyId}:${id.season}:${id.episode}`, String(completed ? 0 : sample.seconds));
    saveEpisodePlayback(id.storyId, id.season, id.episode, state);
    return movieTvEpisodeStates(id.storyId, id.type, id.id);
  } catch { return null; }
}
