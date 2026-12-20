import { fetchRecentAiringByOrigin } from '@/lib/api/anilist';
import { fetchTmdbRecentMovies, fetchTmdbRecentTvEpisodes } from '@/lib/api/tmdb';
import { isDiscoveryEligible } from '@/lib/catalog/availability';
import { registerDynamicStories } from '@/lib/catalog/catalog';
import {
  dedupeCrossProviderStories,
  matchesDisplayCategory,
  type DisplayMediaCategory,
} from '@/lib/catalog/classification';
import { fetchRecentMangaDexChapters } from '@/lib/manga/providers/mangadex';
import { dedupeInFlight } from '@/lib/media/providerHealth';
import type { StoryItem } from '@/types/story';

export type LatestUpdatesCategory = 'all' | DisplayMediaCategory;

export interface LatestUpdatesStats {
  category: LatestUpdatesCategory;
  candidatesFetched: number;
  eligibleCount: number;
  timestampSource: string;
}

export interface LatestUpdatesResponse {
  category: LatestUpdatesCategory;
  items: StoryItem[];
  stats: LatestUpdatesStats;
}

const CACHE_TTL_MS = 10 * 60_000;

const g = globalThis as typeof globalThis & {
  __pokayoriLatestUpdatesCache?: Map<
    string,
    { value: LatestUpdatesResponse; expiresAt: number }
  >;
};

const updatesCache = (g.__pokayoriLatestUpdatesCache ??= new Map());

export function parseReleaseMs(dateStr?: string | null): number {
  if (!dateStr) return 0;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00Z` : dateStr;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : 0;
}

export function clearLatestUpdatesCache(): void {
  updatesCache.clear();
}

export async function fetchLatestUpdatesByCategory(
  category: LatestUpdatesCategory = 'all',
  limit = 27
): Promise<LatestUpdatesResponse> {
  const cacheKey = category + ':' + limit;
  const cached = updatesCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  return dedupeInFlight(`latest-updates:${category}:${limit}`, async () => {
    const perSourceLimit = category === 'all' ? 12 : limit;
    let rawItems: StoryItem[] = [];
    let candidatesFetched = 0;
    let timestampSource = 'AniList airingAt + TMDB air_date/release_date + MangaDex readableAt';

    if (category === 'anime') {
      const res = await fetchRecentAiringByOrigin('JP', perSourceLimit);
      rawItems = res.items;
      candidatesFetched = res.candidatesFetched;
      timestampSource = 'AniList airingSchedules (airingAt, countryOfOrigin=JP)';
    } else if (category === 'donghua') {
      const res = await fetchRecentAiringByOrigin('CN', perSourceLimit);
      rawItems = res.items;
      candidatesFetched = res.candidatesFetched;
      timestampSource = 'AniList airingSchedules (airingAt, countryOfOrigin=CN)';
    } else if (category === 'tv') {
      const res = await fetchTmdbRecentTvEpisodes(perSourceLimit);
      rawItems = res.items;
      candidatesFetched = res.candidatesFetched;
      timestampSource = 'TMDB last_episode_to_air.air_date';
    } else if (category === 'movie') {
      const res = await fetchTmdbRecentMovies(perSourceLimit);
      rawItems = res.items;
      candidatesFetched = res.candidatesFetched;
      timestampSource = 'TMDB movie/now_playing release_date';
    } else if (category === 'manga') {
      const res = await fetchRecentMangaDexChapters('ja', perSourceLimit);
      rawItems = res.items;
      candidatesFetched = res.candidatesFetched;
      timestampSource = 'MangaDex chapter.readableAt (originalLanguage=ja)';
    } else if (category === 'manhwa') {
      const res = await fetchRecentMangaDexChapters('ko', perSourceLimit);
      rawItems = res.items;
      candidatesFetched = res.candidatesFetched;
      timestampSource = 'MangaDex chapter.readableAt (originalLanguage=ko)';
    } else {
      const [jpAnime, cnDonghua, tvRes, movieRes, mangaRes, manhwaRes] = await Promise.all([
        fetchRecentAiringByOrigin('JP', 10),
        fetchRecentAiringByOrigin('CN', 8),
        fetchTmdbRecentTvEpisodes(8),
        fetchTmdbRecentMovies(8),
        fetchRecentMangaDexChapters('ja', 8),
        fetchRecentMangaDexChapters('ko', 8),
      ]);
      rawItems = [
        ...jpAnime.items,
        ...cnDonghua.items,
        ...tvRes.items,
        ...movieRes.items,
        ...mangaRes.items,
        ...manhwaRes.items,
      ];
      candidatesFetched =
        jpAnime.candidatesFetched +
        cnDonghua.candidatesFetched +
        tvRes.candidatesFetched +
        movieRes.candidatesFetched +
        mangaRes.candidatesFetched +
        manhwaRes.candidatesFetched;
    }

    const now = Date.now();
    const eligible = dedupeCrossProviderStories(rawItems)
      .filter((s) => {
        if (!isDiscoveryEligible(s)) return false;
        if (!matchesDisplayCategory(s, category)) return false;
        if (!s.coverImage) return false;
        const ms = parseReleaseMs(s.releaseDate);
        if (ms <= 0 || ms > now) return false;
        return true;
      })
      .sort((a, b) => parseReleaseMs(b.releaseDate) - parseReleaseMs(a.releaseDate))
      .slice(0, limit);

    if (eligible.length > 0) {
      registerDynamicStories(eligible);
    }

    const result: LatestUpdatesResponse = {
      category,
      items: eligible,
      stats: {
        category,
        candidatesFetched,
        eligibleCount: eligible.length,
        timestampSource,
      },
    };

    updatesCache.set(cacheKey, {
      value: result,
      expiresAt: Date.now() + (eligible.length > 0 ? CACHE_TTL_MS : 60_000),
    });

    return result;
  });
}
