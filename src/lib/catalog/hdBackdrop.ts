import { searchTmdbMovies, searchTmdbTv } from '@/lib/api/tmdb';
import { baseTitleKey } from '@/lib/catalog/classification';
import type { StoryItem } from '@/types/story';

const HERO_BACKDROP_CACHE_TTL_MS = 24 * 60 * 60_000;
const heroBackdropCache = new Map<string, { url: string | null; expiresAt: number }>();

const SEQUEL_SEASON_RE =
  /\s*(?::\s*)?(?:\b(?:season\s*[2-9]\d*|part\s*[2-9]\d*|cour\s*[2-9]\d*|[2-9]\d*(?:st|nd|rd|th)\s*season|final\s*season)\b|\b(?:II|III|IV|V)\b).*$/i;

function isSequelSeasonTitle(item: StoryItem): boolean {
  return (
    (typeof item.animeSeasonNumber === 'number' && item.animeSeasonNumber > 1) ||
    SEQUEL_SEASON_RE.test(item.title)
  );
}

function stripSubtitleForSearch(title: string): string | null {
  const withoutSeason = title.replace(SEQUEL_SEASON_RE, '').trim();
  const cleaned = withoutSeason
    .replace(/['’]s\s+viewpoint\b/i, '')
    .split(/\s*[:–—-]\s*/)[0]
    ?.trim();
  if (!cleaned || cleaned.toLowerCase() === title.trim().toLowerCase() || cleaned.length < 4) {
    if (withoutSeason && withoutSeason.toLowerCase() !== title.trim().toLowerCase() && withoutSeason.length >= 4) {
      return withoutSeason;
    }
    return null;
  }
  return cleaned;
}

function titlesMatchForBackdrop(item: StoryItem, candidate: StoryItem): boolean {
  const targetKeys = [baseTitleKey(item.title)];
  const shortTitle = stripSubtitleForSearch(item.title);
  if (shortTitle) targetKeys.push(baseTitleKey(shortTitle));
  const candKey = baseTitleKey(candidate.title);
  if (!candKey) return false;
  if (item.nativeTitle && candidate.nativeTitle && item.nativeTitle === candidate.nativeTitle) {
    return true;
  }
  return targetKeys.some((targetKey) => {
    if (!targetKey) return false;
    if (candKey === targetKey) return true;
    const shorter = Math.min(targetKey.length, candKey.length);
    return shorter >= 6 && (candKey.startsWith(targetKey) || targetKey.startsWith(candKey));
  });
}

const EAST_ASIAN_LANGS = new Set(['ja', 'jp', 'ko', 'kr', 'zh', 'cn']);

function normalizeLang(code?: string | null): string {
  const c = (code ?? '').trim().toLowerCase();
  if (c === 'jp') return 'ja';
  if (c === 'kr') return 'ko';
  if (c === 'cn') return 'zh';
  return c;
}

export function isCompatibleBackdropCandidate(item: StoryItem, candidate: StoryItem): boolean {
  if (!candidate.bannerImage?.includes('image.tmdb.org')) return false;
  if (!titlesMatchForBackdrop(item, candidate)) return false;

  const isAnimeOrComic =
    item.mediaType === 'anime' || item.mediaType === 'manga' || item.mediaType === 'manhwa';
  if (isAnimeOrComic) {
    const isAnimation = candidate.genres.some((g) => g.toLowerCase() === 'animation');
    const candLang = normalizeLang(candidate.originalLanguage);
    const itemLang = normalizeLang(item.originalLanguage);
    const sameEastAsianOrigin =
      EAST_ASIAN_LANGS.has(candLang) && (!itemLang || candLang === itemLang);

    // Anime/manga/manhwa must NEVER match an unrelated Western/English live-action movie or show
    if (!isAnimation && !sameEastAsianOrigin) return false;

    // A comic adaptation cannot premiere years before the manga/manhwa itself existed
    if (
      (item.mediaType === 'manga' || item.mediaType === 'manhwa') &&
      item.year &&
      candidate.year &&
      candidate.year < item.year - 1
    ) {
      return false;
    }
  }

  const isWatchable = item.mediaType === 'anime' || item.mediaType === 'movie' || item.mediaType === 'tv';
  const isFilm = item.mediaType === 'movie' || item.animeFormat === 'MOVIE';
  const isSequel = isSequelSeasonTitle(item);
  if (isWatchable && item.year && candidate.year) {
    if (isSequel && !isFilm) {
      if (candidate.year > item.year + 1 || item.year - candidate.year > 20) return false;
    } else if (Math.abs(item.year - candidate.year) > 1) {
      return false;
    }
  }
  return true;
}

export async function resolveHdTmdbBackdrop(item: StoryItem): Promise<string | null> {
  if (item.bannerImage?.includes('image.tmdb.org')) {
    return item.bannerImage.replace(/\/t\/p\/w\d+\//, '/t/p/original/');
  }

  const cacheKey = `v3:${item.mediaType}:${baseTitleKey(item.title)}:${item.year ?? ''}`;
  const cached = heroBackdropCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  const isFilm = item.mediaType === 'movie' || item.animeFormat === 'MOVIE';
  const isSequel = isSequelSeasonTitle(item);
  const queries: string[] = [];
  const pushQuery = (q?: string | null) => {
    const clean = q?.trim();
    if (!clean) return;
    if (!queries.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
      queries.push(clean);
    }
  };
  const shortQuery = stripSubtitleForSearch(item.title);
  // For sequel seasons (e.g. "Blue Box Season 2"), query the base series name first
  if (isSequel && shortQuery) {
    pushQuery(shortQuery);
    pushQuery(item.title);
  } else {
    pushQuery(item.title);
    pushQuery(shortQuery);
  }
  pushQuery(item.alternativeTitles?.[0]);
  pushQuery(item.nativeTitle);

  try {
    const pickFrom = (list: StoryItem[]) => list.find((c) => isCompatibleBackdropCandidate(item, c));

    let match: StoryItem | undefined;
    for (const q of queries) {
      const primary = isFilm ? await searchTmdbMovies(q) : await searchTmdbTv(q);
      match = pickFrom(primary);
      if (match) break;
      if (!isFilm) {
        const secondary = await searchTmdbMovies(q);
        match = pickFrom(secondary);
        if (match) break;
      }
    }

    const hdUrl = match?.bannerImage
      ? match.bannerImage.replace(/\/t\/p\/w\d+\//, '/t/p/original/')
      : null;
    heroBackdropCache.set(cacheKey, {
      url: hdUrl,
      expiresAt: Date.now() + HERO_BACKDROP_CACHE_TTL_MS,
    });
    return hdUrl;
  } catch {
    return null;
  }
}
