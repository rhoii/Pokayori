import type { ShelfEntry, StoryItem } from '@/types/story';
import { getEpisodeStates } from './watched';
import { animeBookmarkSignals, animeRecoveryDismissed } from './animeProgress';
import { readReadingProgress } from './readingProgress';

export type ContinueSignal = {
  id: string;
  kind: 'watch' | 'read';
  season?: number;
  episode?: number;
  chapter?: string;
  chapterId?: string;
  page?: number;
  pageCount?: number;
  source?: string;
  language?: string;
  fraction?: number;
  updatedAt: number;
};

// Restore the selected episode before the existing story player mounts.
export function prepareContinueResume(storage: Storage, signal?: ContinueSignal) {
  if (!signal) return;
  try {
    if (signal.kind === 'read' && signal.chapterId) {
      const key = 'pokayori:chapter:' + signal.id;
      storage.setItem(key, signal.chapterId);
      if (signal.chapter) storage.setItem(key + ':resume-number', signal.chapter);
      if (signal.source) storage.setItem(key + ':provider', signal.source);
      if (signal.language) storage.setItem(key + ':language', signal.language);
      return;
    }
    if (signal.kind !== 'watch' || !signal.episode || signal.season === undefined) return;
    const key = 'pokayori:play:' + signal.id;
    storage.setItem(key + ':season', String(signal.season));
    storage.setItem(key + ':episode', String(signal.episode));
    storage.setItem(key + ':' + signal.season + ':episode', String(signal.episode));
  } catch {}
}

// Playback and reader bookmarks can exist without a My Shelf entry.
export function readContinueSignals(storage: Storage): ContinueSignal[] {
  const signals = new Map<string, ContinueSignal>();
  const setReadSignal = (signal: ContinueSignal) => {
    const current = signals.get(signal.id);
    if (!current || signal.updatedAt >= current.updatedAt) signals.set(signal.id, signal);
  };
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key) continue;
      const watch = /^pokayori:watch-progress:(.+)$/.exec(key);
      if (watch) {
        const id = watch[1];
        if (animeRecoveryDismissed(id)) continue;
        const current = storage.getItem('pokayori:play:' + id + ':season') || '1';
        const episode = storage.getItem('pokayori:play:' + id + ':episode') || '1';
        const candidates = Object.entries(getEpisodeStates(id)).flatMap(([position, state]) => {
          const [s, e] = position.split(':').map(Number);
          const nativeSeconds = Number(storage.getItem('pokayori:animepahe:' + id + ':' + e) || 0);
          const seconds = Number(storage.getItem('pokayori:play:' + id + ':' + position) || 0);
          if (!Number.isInteger(s) || !Number.isInteger(e) || e < 1 ||
            (!(state.status === 'in_progress' && ((state.progress ?? 0) > 0 || (state.seconds ?? 0) > 0 || seconds > 0)) && nativeSeconds <= 0)) return [];
          return [{ id, kind: 'watch' as const, season: s, episode: e,
            fraction: state.status === 'in_progress' ? state.progress : undefined,
            updatedAt: state.updatedAt ?? 0, current: String(s) === current && String(e) === episode }];
        }).sort((a, b) => b.updatedAt - a.updatedAt || Number(b.current) - Number(a.current) || b.episode - a.episode);
        if (candidates[0] && (!signals.has(id) || candidates[0].updatedAt >= signals.get(id)!.updatedAt)) {
          signals.set(id, candidates[0]);
        }
      }
      const read = /^pokayori:chapter:(.+):resume-number$/.exec(key);
      if (read) {
        const id = read[1];
        if (animeRecoveryDismissed(id)) continue;
        const chapterId = storage.getItem('pokayori:chapter:' + id);
        const chapter = storage.getItem(key);
        if (!chapterId || !chapter) continue;
        let hash = 0;
        for (const char of chapterId) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
        const page = Number(storage.getItem('pokayori:reader:' + id + ':' + hash));
        const done = storage.getItem('pokayori:reader:done:' + id + ':' + hash) === '1';
        if (!done && page > 1) setReadSignal({ id, kind: 'read', chapterId, chapter, page, updatedAt: 0 });
      }
      const reading = /^pokayori:chapter:(.+):reading-progress$/.exec(key);
      if (reading) {
        const id = reading[1];
        if (animeRecoveryDismissed(id)) continue;
        const progress = readReadingProgress(storage, id);
        if (!progress) continue;
        let hash = 0;
        for (const char of progress.chapterId) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
        const done = storage.getItem('pokayori:reader:done:' + id + ':' + hash) === '1';
        if (!done) setReadSignal({
          id, kind: 'read', chapterId: progress.chapterId, chapter: progress.chapterNumber ||
            storage.getItem('pokayori:chapter:' + id + ':resume-number') || undefined,
          page: progress.page, pageCount: progress.pageCount, fraction: progress.page / progress.pageCount,
          source: progress.source || undefined, language: progress.language || undefined, updatedAt: progress.updatedAt,
        });
      }
    }
  } catch {
    // Storage may be unavailable in private sessions.
  }
  for (const bookmark of animeBookmarkSignals(storage)) {
    if (!signals.has(bookmark.id)) signals.set(bookmark.id, {
      id: bookmark.id, kind: 'watch', season: 1, episode: bookmark.episode, updatedAt: 0,
    });
  }
  return [...signals.values()];
}

// Shelf updatedAt also changes for notes, ratings and status edits. Playback
// timestamps take precedence whenever a video has a saved playback signal.
export function sortByContinueActivity(entries: ShelfEntry[], signals: ContinueSignal[]) {
  const byId = new Map(signals.map(signal => [signal.id, signal]));
  const activity = (entry: ShelfEntry) => {
    const signal = byId.get(entry.storyId);
    if (signal?.kind === 'watch') return signal.updatedAt;
    if (signal?.kind === 'read') return signal.updatedAt;
    // Older video entries without a playback timestamp have unknown recency.
    if (entry.mediaType === 'movie' || entry.mediaType === 'tv' || entry.mediaType === 'anime') return 0;
    const fallback = Date.parse(entry.updatedAt);
    return Number.isFinite(fallback) ? fallback : 0;
  };
  return [...entries].sort((a, b) => activity(b) - activity(a) || a.storyId.localeCompare(b.storyId));
}

export function homeContinueEntries(
  entries: ShelfEntry[], signals: ContinueSignal[], stories: ReadonlyMap<string, StoryItem>
): ShelfEntry[] {
  const byId = new Map(entries.map(entry => [entry.storyId, entry]));
  const result = new Map(entries.filter(entry => entry.status === 'in_progress' && !entry.continueDismissed)
    .map(entry => [entry.storyId, entry]));
  for (const signal of signals) {
    const existing = byId.get(signal.id);
    if (existing?.continueDismissed || (existing && ['completed', 'dropped', 'paused'].includes(existing.status))) continue;
    const story = stories.get(signal.id);
    if (!existing && !story) continue;
    if (existing) result.set(signal.id, { ...existing, status: 'in_progress' });
    else if (story) result.set(signal.id, {
      storyId: story.id, title: story.title, mediaType: story.mediaType, coverImage: story.coverImage,
      unitLabel: story.unitLabel, totalUnits: story.totalUnits, progress: 0, status: 'in_progress',
      rating: null, note: '', customListIds: [], updatedAt: new Date(signal.updatedAt).toISOString(),
    });
  }
  return sortByContinueActivity([...result.values()], signals).slice(0, 6);
}
