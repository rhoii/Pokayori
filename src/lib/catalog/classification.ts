import type { MediaType, StoryItem } from '@/types/story';

export type DisplayMediaCategory = MediaType | 'donghua';

/**
 * Normalizes a title to a franchise/base key for cross-provider deduplication.
 */
export function baseTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/\b(season|part|cour|vol\.?)\s*\d+.*$/i, '')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 22);
}

/**
 * Strict Chinese Donghua classification:
 * AniList ANIME with countryOfOrigin === 'CN' (or explicit donghua tag).
 */
export function isDonghua(story: Pick<StoryItem, 'mediaType' | 'originalLanguage' | 'tags'>): boolean {
  if (story.mediaType !== 'anime') return false;
  const origin = story.originalLanguage?.toUpperCase();
  if (origin) return origin === 'CN';
  return Boolean(story.tags?.some((t) => /donghua|chinese/i.test(t)));
}

/**
 * Strict Japanese Anime classification:
 * AniList ANIME with countryOfOrigin === 'JP' (never TMDB animation, never CN donghua).
 */
export function isJapaneseAnime(
  story: Pick<StoryItem, 'mediaType' | 'originalLanguage' | 'source' | 'tags'>
): boolean {
  if (story.mediaType !== 'anime') return false;
  if (story.source === 'tmdb') return false;
  if (isDonghua(story)) return false;
  const origin = story.originalLanguage?.toUpperCase();
  // Curated anime records may omit originalLanguage; live AniList records must be JP.
  if (origin) return origin === 'JP';
  return story.source !== 'anilist';
}

/** Chinese-language comics may be catalogued by existing providers as manga. */
export function isManhuaStory(story: Pick<StoryItem, 'mediaType' | 'originalLanguage' | 'tags'>): boolean {
  if (story.mediaType !== 'manga') return false;
  const origin = story.originalLanguage?.trim().toUpperCase();
  if (origin) return origin === 'CN' || origin === 'ZH' || origin === 'CHINESE';
  return Boolean(story.tags?.some((tag) => /manhua|chinese comic/i.test(tag)));
}

export function classifyDisplayCategory(
  story: Pick<StoryItem, 'mediaType' | 'originalLanguage' | 'source' | 'tags'>
): DisplayMediaCategory {
  if (isDonghua(story)) return 'donghua';
  return story.mediaType;
}

/**
 * Resolves duplicate anime (AniList) and TV (TMDB) entries by keeping the anime record
 * whenever both exist for the same normalized title.
 */
export function dedupeCrossProviderStories(items: StoryItem[]): StoryItem[] {
  const byTitle = new Map<string, StoryItem>();
  for (const item of items) {
    const key = baseTitleKey(item.title);
    if (!key) continue;
    const existing = byTitle.get(key);
    if (!existing) {
      byTitle.set(key, item);
    } else if (existing.mediaType === 'tv' && item.mediaType === 'anime') {
      byTitle.set(key, item);
    }
  }
  // Providers can return the same ID with different localized titles.
  const seenIds = new Set<string>();
  return Array.from(byTitle.values()).filter((item) => {
    if (seenIds.has(item.id)) return false;
    seenIds.add(item.id);
    return true;
  });
}

/**
 * Ensures a story matches a requested display category strictly.
 */
export function matchesDisplayCategory(
  story: Pick<StoryItem, 'mediaType' | 'originalLanguage' | 'source' | 'tags'>,
  category: DisplayMediaCategory | 'all'
): boolean {
  if (category === 'all') return true;
  if (category === 'donghua') return isDonghua(story);
  if (category === 'anime') return isJapaneseAnime(story);
  return story.mediaType === category;
}
