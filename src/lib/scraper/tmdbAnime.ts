import { bingeApiUrl, embedUrl } from '@/lib/media/providers';

const TMDB_ANIMATION_GENRE_ID = 16;

interface TmdbTvResult {
  id: number;
  name?: string;
  original_name?: string;
  first_air_date?: string;
  popularity?: number;
  genre_ids?: number[];
  origin_country?: string[];
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const tmdbCache = new Map<string, { id: number; name: string; expiresAt: number }>();

const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function pickBestAnimeResult(
  results: TmdbTvResult[],
  accepted: Set<string>,
  year: number
): TmdbTvResult | undefined {
  // Never resolve an anime episode to a live-action TV show with a matching title.
  const animated = results.filter(
    (r) => Array.isArray(r.genre_ids) && r.genre_ids.includes(TMDB_ANIMATION_GENRE_ID)
  );
  if (!animated.length) return undefined;

  const exactTitle = animated.filter(
    (r) =>
      (r.name && accepted.has(normalize(r.name))) ||
      (r.original_name && accepted.has(normalize(r.original_name)))
  );
  const pool = exactTitle.length ? exactTitle : animated;
  const japanese = pool.filter((r) => r.origin_country?.includes('JP'));
  const regionalPool = japanese.length ? japanese : pool;

  if (year > 1900) {
    const yearMatch = regionalPool.find((r) => {
      const airYear = r.first_air_date ? Number(r.first_air_date.slice(0, 4)) : 0;
      return airYear > 0 && Math.abs(airYear - year) <= 1;
    });
    if (yearMatch) return yearMatch;
  }

  return exactTitle.length ? regionalPool[0] : undefined;
}

export async function resolveTmdbAnime(
  title: string,
  year: number,
  episode: number,
  alternative?: string,
  context?: { storyId?: string; mal?: number; ani?: number }
) {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return null;

  const names = [...new Set([title, alternative].filter((s): s is string => !!s?.trim()))];
  const accepted = new Set(names.map(normalize).filter(Boolean));
  const cacheKey = `binge:anime:${context?.storyId ?? ''}:${context?.mal ?? ''}:${context?.ani ?? ''}:${names[0] || ''}:${year || 0}`.toLowerCase();

  let cached = tmdbCache.get(cacheKey);
  if (!cached || cached.expiresAt <= Date.now()) {
    let best: TmdbTvResult | undefined;
    for (const name of names.slice(0, 2)) {
      const url = new URL('https://api.themoviedb.org/3/search/tv');
      url.searchParams.set('api_key', apiKey);
      url.searchParams.set('query', name);
      if (year > 1900) url.searchParams.set('first_air_date_year', String(year));

      const res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: 'no-store' }).catch(
        () => null
      );
      if (!res || !res.ok) continue;
      const data = (await res.json()) as { results?: TmdbTvResult[] };
      const results = data.results || [];
      if (!results.length) continue;

      best = pickBestAnimeResult(results, accepted, year);
      if (best?.id) break;
    }

    // Retry without year filter if year-filtered search returned nothing.
    if (!best?.id && year > 1900) {
      const url = new URL('https://api.themoviedb.org/3/search/tv');
      url.searchParams.set('api_key', apiKey);
      url.searchParams.set('query', names[0]);
      const res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: 'no-store' }).catch(
        () => null
      );
      if (res?.ok) {
        const data = (await res.json()) as { results?: TmdbTvResult[] };
        const results = data.results || [];
        best = pickBestAnimeResult(results, accepted, year);
      }
    }

    if (!best?.id) return null;
    cached = { id: best.id, name: best.name || title, expiresAt: Date.now() + CACHE_TTL_MS };
    tmdbCache.set(cacheKey, cached);
  }

  return {
    title: cached.name,
    provider: 'BingeAPI',
    mediaType: 'anime' as const,
    episode,
    tmdbId: cached.id,
    options: [
      {
        url: `${bingeApiUrl('tv', cached.id, 1, episode)}&sub_lang=eng&sub_os=1`,
        label: 'Sadaharu · Ad-free',
      },
      {
        url: embedUrl('tv', cached.id, 1, episode, false, true, 0),
        label: 'Hijikata · Backup',
      },
    ],
  };
}
