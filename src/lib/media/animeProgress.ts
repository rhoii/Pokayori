import type { StoryItem } from '@/types/story';
import { episodeKey, getEpisodeStates, saveEpisodePlayback } from './watched';

const DISMISSED = 'pokayori:anime-recovery-dismissed:';

export function setAnimeRecoveryDismissed(id: string, dismissed: boolean) {
  try {
    if (dismissed) localStorage.setItem(DISMISSED + id, '1');
    else localStorage.removeItem(DISMISSED + id);
  } catch {}
}

export function animeRecoveryDismissed(id: string) {
  try { return localStorage.getItem(DISMISSED + id) === '1'; } catch { return false; }
}

// Older native sessions may have only a timestamp bookmark and no watch map.
export function animeBookmarkSignals(storage: Storage, includeDismissed = false) {
  const found = new Map<string, { id: string; episode: number; seconds: number }>();
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      const match = key && /^pokayori:animepahe:(.+):(\d+)$/.exec(key);
      if (!match || (!includeDismissed && animeRecoveryDismissed(match[1]))) continue;
      const episode = Number(match[2]);
      const seconds = Number(storage.getItem(key!));
      if (episode < 1 || !Number.isFinite(seconds) || seconds <= 0) continue;
      const previous = found.get(match[1]);
      const current = Number(storage.getItem('pokayori:play:' + match[1] + ':episode'));
      if (!previous || episode === current || (previous.episode !== current && episode > previous.episode)) {
        found.set(match[1], { id: match[1], episode, seconds });
      }
    }
  } catch {}
  return [...found.values()];
}

export function savedAnimeEpisode(id: string) {
  if (typeof window === 'undefined') return 1;
  try {
    const selected = Number(localStorage.getItem('pokayori:play:' + id + ':episode'));
    if (Number.isInteger(selected) && selected > 0) return selected;
    const bookmark = animeBookmarkSignals(localStorage, true).find(item => item.id === id);
    if (bookmark) return bookmark.episode;
    const recent = Object.entries(getEpisodeStates(id))
      .filter(([key, state]) => /^\d+:\d+$/.test(key) && state.status === 'in_progress' &&
        ((state.seconds ?? 0) > 0 || (state.progress ?? 0) > 0))
      .sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0))[0];
    return recent ? Number(recent[0].split(':')[1]) : 1;
  } catch { return 1; }
}

export function recordAnimePlayback(story: StoryItem, season: number, episode: number, seconds: number, duration: number, observedAt: number) {
  if (story.mediaType !== 'anime' || !Number.isFinite(seconds) || !Number.isFinite(duration)
    || seconds < 1 || duration <= 0 || seconds >= duration) return null;
  const previous = getEpisodeStates(story.id)[episodeKey(season, episode)];
  if (previous?.updatedAt && previous.updatedAt > observedAt) return null;
  return saveEpisodePlayback(story.id, season, episode, {
    status: 'in_progress', seconds, duration, progress: seconds / duration, updatedAt: observedAt,
    ...(previous?.status === 'watched' || previous?.previouslyWatched ? { previouslyWatched: true } : {}),
  });
}
