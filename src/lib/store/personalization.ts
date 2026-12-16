import type { MediaType, MoodTag, StoryItem } from '@/types/story';

const HISTORY_KEY = 'pokayori:history:v1';
const DISMISSED_KEY = 'pokayori:dismissed:v1';
const FAVORITES_KEY = 'pokayori:favorites:v1';
const MAX_HISTORY = 16;

export interface HistoryEntry {
  storyId: string;
  title: string;
  mediaType: MediaType;
  coverImage: string | null;
  year: number | null;
  moods: MoodTag[];
  genres: string[];
  viewedAt: string;
}

export function getViewHistory(): HistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is HistoryEntry =>
        Boolean(x) &&
        typeof x === 'object' &&
        typeof (x as HistoryEntry).storyId === 'string' &&
        typeof (x as HistoryEntry).title === 'string'
    );
  } catch {
    return [];
  }
}

export function recordStoryView(story: StoryItem): HistoryEntry[] {
  if (typeof window === 'undefined') return [];
  const existing = getViewHistory().filter((item) => item.storyId !== story.id);
  const entry: HistoryEntry = {
    storyId: story.id,
    title: story.title,
    mediaType: story.mediaType,
    coverImage: story.coverImage,
    year: story.year,
    moods: story.moods ?? [],
    genres: story.genres ?? [],
    viewedAt: new Date().toISOString(),
  };
  const next = [entry, ...existing].slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function clearViewHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getDismissedIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((id): id is string => typeof id === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

export function dismissRecommendation(storyId: string): Set<string> {
  const next = getDismissedIds();
  next.add(storyId);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(Array.from(next).slice(-100)));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function clearDismissedRecommendations(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(DISMISSED_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function replaceFavoriteIds(ids: string[]): Set<string> {
  const clean = new Set(ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0));
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(clean)));
    } catch {
      // Ignore storage errors
    }
  }
  return clean;
}

export function getFavoriteIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((id): id is string => typeof id === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

export function toggleFavoriteStory(storyId: string): { favorites: Set<string>; isFavorite: boolean } {
  const next = getFavoriteIds();
  let isFavorite: boolean;
  if (next.has(storyId)) {
    next.delete(storyId);
    isFavorite = false;
  } else {
    next.add(storyId);
    isFavorite = true;
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(next)));
    } catch {
      // Ignore storage errors
    }
  }
  return { favorites: next, isFavorite };
}

/**
 * Generates personalized "Because You Watched / Read" recommendations from actual
 * viewing history & shelf entries, scored by overlapping moods/genres and rating.
 */
export function buildPersonalizedRecommendations(
  catalog: StoryItem[],
  history: HistoryEntry[],
  excludedIds: Set<string>,
  limit = 6
): { seed: HistoryEntry | null; items: StoryItem[] } {
  if (!history.length || !catalog.length) {
    return { seed: null, items: [] };
  }

  const seed = history[0];
  const seedMoods = new Set(seed.moods);
  const seedGenres = new Set(seed.genres.map((g) => g.toLowerCase()));

  const scored = catalog
    .filter((item) => item.id !== seed.storyId && !excludedIds.has(item.id))
    .map((item) => {
      const moodHits = item.moods.filter((m) => seedMoods.has(m)).length;
      const genreHits = item.genres.filter((g) => seedGenres.has(g.toLowerCase())).length;
      const ratingBoost = (item.rating ?? 0) * 0.15;
      const score = moodHits * 3 + genreHits * 2 + ratingBoost;
      return { item, score, overlap: moodHits + genreHits };
    })
    .filter((entry) => entry.overlap > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);

  return { seed, items: scored };
}

/**
 * Picks a quality-weighted random story for "Surprise Me" discovery.
 */
export function pickSurpriseStory(
  stories: StoryItem[],
  excludeIds: Set<string> = new Set()
): StoryItem | null {
  const pool = stories.filter((s) => s.status !== 'upcoming' && !excludeIds.has(s.id));
  const candidates = pool.length ? pool : stories;
  if (!candidates.length) return null;
  const highRated = candidates.filter((s) => (s.rating ?? 0) >= 7.5);
  const target = highRated.length >= 5 ? highRated : candidates;
  return target[Math.floor(Math.random() * target.length)] ?? null;
}
