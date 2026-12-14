import { compliantFetch } from '@/lib/scraper/httpClient';
import { sanitizeExternalUrl, sanitizeSynopsis } from '@/lib/utils/sanitize';
import type { AdapterScrapeResult, MetadataScraperAdapter, ScrapeOptions } from '@/lib/scraper/types';
import type { MediaType, MoodTag, StoryItem, StoryReleaseStatus } from '@/types/story';

const TMDB_BASE = 'https://api.themoviedb.org/3';

interface TmdbDetail {
  id: number;
  title?: string;
  original_title?: string;
  name?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
  vote_average?: number;
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_episodes?: number | null;
  status?: string;
  original_language?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genres?: Array<{ name: string }>;
  created_by?: Array<{ name: string }>;
  credits?: {
    cast?: Array<{ name: string }>;
    crew?: Array<{ name: string; job: string }>;
  };
}

function mapTmdbStatus(raw?: string): StoryReleaseStatus {
  const lower = (raw ?? '').toLowerCase();
  if (lower.includes('ended') || lower.includes('released') || lower.includes('canceled')) {
    return 'completed';
  }
  if (lower.includes('planned') || lower.includes('production')) return 'upcoming';
  return 'ongoing';
}

function inferMoods(genres: string[]): MoodTag[] {
  const lower = genres.map((g) => g.toLowerCase());
  if (lower.includes('thriller') || lower.includes('mystery') || lower.includes('crime')) {
    return ['late-night-thriller', 'slow-burn-cinema'];
  }
  if (lower.includes('drama') || lower.includes('romance')) {
    return ['bittersweet-beauty', 'slow-burn-cinema'];
  }
  if (lower.includes('adventure') || lower.includes('fantasy') || lower.includes('science fiction')) {
    return ['grand-adventure'];
  }
  return ['rainy-comfort', 'slow-burn-cinema'];
}

export function normalizeTmdbDetail(detail: TmdbDetail, mediaType: 'movie' | 'tv'): StoryItem {
  const title = (mediaType === 'movie' ? detail.title : detail.name) || 'Untitled';
  const originalTitle =
    (mediaType === 'movie' ? detail.original_title : detail.original_name) || null;
  const releaseDate =
    (mediaType === 'movie' ? detail.release_date : detail.first_air_date) || null;
  const year = releaseDate ? Number.parseInt(releaseDate.slice(0, 4), 10) || null : null;
  const genres = (detail.genres ?? []).map((g) => g.name);

  const director =
    mediaType === 'movie'
      ? detail.credits?.crew?.find((c) => c.job === 'Director')?.name ?? null
      : detail.created_by?.[0]?.name ?? null;

  const cast = (detail.credits?.cast ?? []).slice(0, 8).map((c) => c.name);
  const runtimeMinutes =
    mediaType === 'movie'
      ? detail.runtime ?? null
      : detail.episode_run_time?.[0] ?? null;

  const sourceUrl = `https://www.themoviedb.org/${mediaType}/${detail.id}`;

  return {
    id: `tmdb-${mediaType}-${detail.id}`,
    slug: `tmdb-${mediaType}-${detail.id}`,
    title,
    nativeTitle: originalTitle && originalTitle !== title ? originalTitle : null,
    alternativeTitles: originalTitle && originalTitle !== title ? [originalTitle] : [],
    mediaType,
    year,
    releaseDate,
    status: mapTmdbStatus(detail.status),
    rating:
      typeof detail.vote_average === 'number' && detail.vote_average > 0
        ? Number(detail.vote_average.toFixed(1))
        : null,
    coverImage: detail.poster_path
      ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w500${detail.poster_path}`)
      : null,
    bannerImage: detail.backdrop_path
      ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w1280${detail.backdrop_path}`)
      : null,
    synopsis: sanitizeSynopsis(detail.overview),
    genres,
    tags: genres,
    moods: inferMoods(genres),
    totalUnits: mediaType === 'movie' ? runtimeMinutes : (detail.number_of_episodes ?? null),
    unitLabel: mediaType === 'movie' ? 'min' : 'eps',
    franchiseId: null,
    externalLinks: [{ label: 'View on TMDB', url: sourceUrl, kind: 'info' }],
    source: 'tmdb',
    director,
    cast,
    runtimeMinutes,
    originalLanguage: detail.original_language ?? null,
    sourceUrl,
    sourceName: 'TMDB',
    lastScrapedAt: new Date().toISOString(),
  };
}

export class TmdbMetadataAdapter implements MetadataScraperAdapter {
  public readonly name = 'tmdb-movie-tv-metadata';
  public readonly supportedCategories: MediaType[] = ['movie', 'tv'];

  public async collect(options: ScrapeOptions): Promise<AdapterScrapeResult> {
    const apiKey = process.env.TMDB_API_KEY;
    if (!apiKey) {
      return {
        adapter: this.name,
        items: [],
        errors: ['Skipped TMDB adapter: TMDB_API_KEY is not configured in .env.local'],
      };
    }

    const items: StoryItem[] = [];
    const errors: string[] = [];
    const perType = Math.max(1, Math.min(15, options.limit));
    const types: Array<'movie' | 'tv'> = [];
    if (options.category === 'all' || options.category === 'movie') types.push('movie');
    if (options.category === 'all' || options.category === 'tv') types.push('tv');

    for (const kind of types) {
      try {
        const listRes = await compliantFetch(
          `${TMDB_BASE}/${kind}/top_rated?api_key=${encodeURIComponent(apiKey)}&page=1`,
          { skipRobotsCheck: true, minDelayMs: 350 }
        );
        if (!listRes.ok) {
          errors.push(`TMDB list HTTP ${listRes.status} for ${kind}`);
          continue;
        }
        const listJson = (await listRes.json()) as { results?: Array<{ id: number }> };
        const ids = (listJson.results ?? []).slice(0, perType).map((r) => r.id);

        for (const id of ids) {
          try {
            const detailRes = await compliantFetch(
              `${TMDB_BASE}/${kind}/${id}?api_key=${encodeURIComponent(apiKey)}&append_to_response=credits`,
              { skipRobotsCheck: true, minDelayMs: 300 }
            );
            if (!detailRes.ok) {
              errors.push(`TMDB detail HTTP ${detailRes.status} for ${kind}/${id}`);
              continue;
            }
            const detail = (await detailRes.json()) as TmdbDetail;
            items.push(normalizeTmdbDetail(detail, kind));
          } catch (err) {
            errors.push(err instanceof Error ? err.message : `TMDB detail error for ${kind}/${id}`);
          }
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `TMDB error for ${kind}`);
      }
    }

    return { adapter: this.name, items, errors };
  }
}
