import { storyPath } from '@/lib/catalog/storyUrl';
import { getEpisodeStates } from '@/lib/media/watched';
import { animeBookmarkSignals } from '@/lib/media/animeProgress';
import { readReadingProgress } from '@/lib/media/readingProgress';
import { formatPlaybackTime } from '@/lib/media/playerPrefs';
import type { ShelfEntry } from '@/types/story';
import type { DisplayMediaCategory } from '@/lib/catalog/classification';

export type ShelfCategory = 'all' | 'in_progress' | 'saved' | 'completed';
export type ShelfSort = 'recent' | 'title' | 'progress';
export type ShelfFormat = DisplayMediaCategory | 'unclassified';

export function isWatchableMedia(type: ShelfEntry['mediaType']) {
  return type === 'movie' || type === 'tv' || type === 'anime';
}

export function matchesShelfCategory(entry: ShelfEntry, category: ShelfCategory, readStorage = true) {
  if (category === 'all') return true;
  if (category === 'completed') return entry.status === 'completed';
  const unfinished = hasResumeProgress(entry, readStorage);
  if (category === 'saved') return entry.status === 'plan_to' && !unfinished;
  return unfinished;
}

function activeEpisode(entry: ShelfEntry) {
  const states = getEpisodeStates(entry.storyId);
  let current = '';
  try {
    const key = 'pokayori:play:' + entry.storyId;
    current = (localStorage.getItem(key + ':season') || '1') + ':' + (localStorage.getItem(key + ':episode') || '1');
  } catch {}
  if (entry.mediaType === 'anime') {
    const bookmark = animeBookmarkSignals(localStorage).find(item => item.id === entry.storyId);
    if (bookmark && (!states[current] || states[current].status === 'watched')) {
      return { key: '1:' + bookmark.episode, seconds: bookmark.seconds,
        duration: undefined, fraction: undefined };
    }
  }
  const key = states[current]?.status === 'in_progress' ? current :
    Object.keys(states).filter(id => states[id].status === 'in_progress')
      .sort((a, b) => (states[b].updatedAt ?? 0) - (states[a].updatedAt ?? 0))[0];
  if (!key) return null;
  const state = states[key];
  let seconds = state.seconds;
  if (seconds === undefined) {
    try {
      const raw = localStorage.getItem('pokayori:play:' + entry.storyId + ':' + key);
      if (raw !== null && Number.isFinite(Number(raw)) && Number(raw) >= 0) seconds = Number(raw);
    } catch {}
  }
  const fraction = state.progress ?? (seconds !== undefined && state.duration ? seconds / state.duration : undefined);
  return { key, seconds, duration: state.duration, fraction };
}

export function shelfPlaybackDetail(entry: ShelfEntry) {
  if (!isWatchableMedia(entry.mediaType) || entry.mediaType === 'movie' || typeof window === 'undefined') return null;
  const active = activeEpisode(entry);
  if (active?.seconds === undefined) return null;
  return formatPlaybackTime(active.seconds) + (active.duration ? ' / ' + formatPlaybackTime(active.duration) : '');
}

export function shelfProgress(entry: ShelfEntry, readStorage = false): { label: string; percent: number | null } {
  if (entry.status === 'completed') return { label: 'Completed', percent: 100 };
  if (readStorage && isWatchableMedia(entry.mediaType) && entry.mediaType !== 'movie') {
    const active = activeEpisode(entry);
    if (active) {
      const [season, episode] = active.key.split(':');
      return { label: (entry.mediaType === 'tv' ? 'Season ' + season + ' \u00b7 ' : '') + 'Episode ' + episode,
        percent: active.fraction === undefined ? null : Math.min(99, Math.max(0, Math.round(active.fraction * 100))) };
    }
  }
  if (readStorage && !isWatchableMedia(entry.mediaType)) {
    try {
      const key = 'pokayori:chapter:' + entry.storyId;
      const saved = readReadingProgress(localStorage, entry.storyId);
      const chapter = saved?.chapterNumber || localStorage.getItem(key + ':resume-number');
      const chapterLabel = chapter === '0' ? 'Oneshot' : chapter ? 'Chapter ' + chapter : 'Chapter in progress';
      if (saved) return { label: chapterLabel + ' · Page ' + saved.page + '/' + saved.pageCount,
        percent: Math.min(100, Math.round(saved.page / saved.pageCount * 100)) };
      if (chapter) return { label: chapterLabel, percent: entry.totalUnits && entry.progress > 0
        ? Math.min(100, Math.round(entry.progress / entry.totalUnits * 100)) : null };
      if (localStorage.getItem(key)) return { label: 'Chapter in progress', percent: null };
    } catch {}
  }
  if (readStorage && entry.mediaType === 'movie') {
    try {
      const state = getEpisodeStates(entry.storyId)['1:1'];
      const seconds = state?.seconds ?? Number(localStorage.getItem('pokayori:play:' + entry.storyId + ':1:1'));
      if (seconds > 0) {
        const percent = state?.progress ?? (state?.duration ? seconds / state.duration : undefined);
        return { label: formatPlaybackTime(seconds) + (state?.duration ? ' / ' + formatPlaybackTime(state.duration) : ''),
          percent: percent === undefined ? null : Math.min(99, Math.round(percent * 100)) };
      }
    } catch {}
  }
  if (entry.progress > 0) {
    const unit = entry.unitLabel === 'ch' ? 'Chapter' : entry.unitLabel === 'eps' ? 'Episode' : 'Minutes';
    return { label: unit + ' ' + entry.progress, percent: entry.totalUnits
      ? Math.min(100, Math.round(entry.progress / entry.totalUnits * 100)) : null };
  }
  return { label: entry.status === 'plan_to' ? 'Saved for later' : 'Not started', percent: null };
}

export function shelfResumeUrl(entry: ShelfEntry) {
  // The player and reader restore their own saved source, language and position.
  return storyPath({ id: entry.storyId, title: entry.title }) + '?open=1';
}

export function hasResumeProgress(entry: ShelfEntry, readStorage = true) {
  if (entry.status === 'completed' || entry.status === 'dropped' || entry.status === 'paused') return false;
  if (entry.progress > 0) return true;
  if (!readStorage || typeof window === 'undefined') return false;
  try {
    if (!isWatchableMedia(entry.mediaType)) {
      const saved = readReadingProgress(localStorage, entry.storyId);
      const chapterId = saved?.chapterId || localStorage.getItem('pokayori:chapter:' + entry.storyId);
      if (!chapterId) return false;
      let hash = 0;
      for (const char of chapterId) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
      return localStorage.getItem('pokayori:reader:done:' + entry.storyId + ':' + hash) !== '1';
    }
    if (entry.mediaType === 'movie') {
      const state = getEpisodeStates(entry.storyId)['1:1'];
      return (state?.status !== 'watched') && ((state?.seconds ?? 0) > 0 ||
        (state?.progress ?? 0) > 0 || Number(localStorage.getItem('pokayori:play:' + entry.storyId + ':1:1')) > 0);
    }
    if (entry.mediaType === 'anime' && animeBookmarkSignals(localStorage).some(item => item.id === entry.storyId)) return true;
    return Object.entries(getEpisodeStates(entry.storyId)).some(([key, state]) =>
      state.status === 'in_progress' && ((state.seconds ?? 0) > 0 || (state.progress ?? 0) > 0 ||
        Number(localStorage.getItem('pokayori:play:' + entry.storyId + ':' + key)) > 0));
  } catch { return false; }
}

export const SHELF_FORMATS: { id: DisplayMediaCategory; label: string }[] = [
  { id: 'movie', label: 'Movies' }, { id: 'tv', label: 'TV' },
  { id: 'anime', label: 'Anime' }, { id: 'donghua', label: 'Donghua' },
  { id: 'manga', label: 'Manga' }, { id: 'manhwa', label: 'Manhwa' },
];

export function groupShelfFormats(entries: ShelfEntry[], formats: Record<string, DisplayMediaCategory>) {
  const seen = new Set<string>();
  const groups = new Map<ShelfFormat, ShelfEntry[]>();
  for (const entry of entries) {
    if (seen.has(entry.storyId)) continue;
    seen.add(entry.storyId);
    const format = formats[entry.storyId] ?? entry.displayCategory ??
      (entry.mediaType === 'anime' ? 'unclassified' : entry.mediaType);
    const group = groups.get(format) ?? [];
    group.push(entry);
    groups.set(format, group);
  }
  const ordered: { id: ShelfFormat; label: string }[] = [
    ...SHELF_FORMATS, { id: 'unclassified', label: 'Unclassified animation' },
  ];
  return ordered.flatMap(format => {
    const items = groups.get(format.id);
    return items?.length ? [{ ...format, entries: items }] : [];
  });
}

export function bookDimensions(id: string) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return { width: 44 + (hash % 5) * 6, height: 164 + ((hash >>> 5) % 5) * 11,
    binding: (hash >>> 9) % 5, cloth: (hash >>> 13) % 2 };
}

export function displayBookDimensions(id: string) {
  const dimensions = bookDimensions(id);
  const height = 190;
  return { ...dimensions, height, width: Math.round(height * 2 / 3) + 26 };
}

export function continueMaterial(id: string) {
  return (['forest', 'blue', 'burgundy', 'walnut'] as const)[bookDimensions(id).binding % 4];
}

export function packShelfRows(entries: ShelfEntry[], availableWidth: number,
  widthFor = (id: string) => bookDimensions(id).width, gap = 3) {
  const rows: ShelfEntry[][] = [];
  let row: ShelfEntry[] = [];
  let used = 0;
  const width = Math.max(1, availableWidth);
  for (const entry of entries) {
    const next = widthFor(entry.storyId);
    if (row.length && used + gap + next > width) {
      rows.push(row);
      row = [];
      used = 0;
    }
    used += (row.length ? gap : 0) + next;
    row.push(entry);
  }
  if (row.length) rows.push(row);
  return rows;
}
