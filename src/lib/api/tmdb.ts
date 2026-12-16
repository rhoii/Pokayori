import type { StoryItem } from '@/types/story';
import { sanitizeExternalUrl, sanitizeSynopsis } from '@/lib/utils/sanitize';

export interface TmdbMovieResult {
  id: number;
  title?: string | null;
  original_title?: string | null;
  release_date?: string | null;
  vote_average?: number | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string | null;
}

export function normalizeTmdbMovie(movie: TmdbMovieResult): StoryItem {
  const year = movie.release_date ? Number.parseInt(movie.release_date.slice(0, 4), 10) : null;
  const coverImage = movie.poster_path
    ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w500${movie.poster_path}`)
    : null;
  const bannerImage = movie.backdrop_path
    ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`)
    : null;

  return {
    id: `tmdb-movie-${movie.id}`,
    slug: `tmdb-movie-${movie.id}`,
    title: movie.title || movie.original_title || 'Untitled Movie',
    nativeTitle: movie.original_title && movie.original_title !== movie.title ? movie.original_title : null,
    mediaType: 'movie',
    year: Number.isNaN(year) ? null : year,
    releaseDate: movie.release_date || null,
    status: mapTmdbStatus(null, movie.release_date, 'movie'),
    rating:
      typeof movie.vote_average === 'number' && movie.vote_average > 0
        ? Number(movie.vote_average.toFixed(1))
        : null,
    coverImage,
    bannerImage,
    synopsis: sanitizeSynopsis(movie.overview),
    genres: ['Cinema'],
    moods: ['slow-burn-cinema'],
    totalUnits: null,
    unitLabel: 'min',
    franchiseId: null,
    externalLinks: [
      {
        label: 'View on TMDB',
        url: `https://www.themoviedb.org/movie/${movie.id}`,
        kind: 'info',
      },
    ],
    source: 'tmdb',
  };
}

export interface TmdbTvResult {
  id: number;
  name?: string | null;
  original_name?: string | null;
  first_air_date?: string | null;
  vote_average?: number | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string | null;
}

export function normalizeTmdbTv(tv: TmdbTvResult): StoryItem {
  const year = tv.first_air_date ? Number.parseInt(tv.first_air_date.slice(0, 4), 10) : null;
  const coverImage = tv.poster_path
    ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w500${tv.poster_path}`)
    : null;
  const bannerImage = tv.backdrop_path
    ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w1280${tv.backdrop_path}`)
    : null;

  return {
    id: `tmdb-tv-${tv.id}`,
    slug: `tmdb-tv-${tv.id}`,
    title: tv.name || tv.original_name || 'Untitled Series',
    nativeTitle: tv.original_name && tv.original_name !== tv.name ? tv.original_name : null,
    mediaType: 'tv',
    year: Number.isNaN(year) ? null : year,
    releaseDate: tv.first_air_date || null,
    status: mapTmdbStatus(null, tv.first_air_date),
    rating:
      typeof tv.vote_average === 'number' && tv.vote_average > 0
        ? Number(tv.vote_average.toFixed(1))
        : null,
    coverImage,
    bannerImage,
    synopsis: sanitizeSynopsis(tv.overview),
    genres: ['TV Series'],
    moods: ['late-night-thriller'],
    totalUnits: null,
    unitLabel: 'eps',
    franchiseId: null,
    externalLinks: [
      {
        label: 'View on TMDB',
        url: `https://www.themoviedb.org/tv/${tv.id}`,
        kind: 'info',
      },
    ],
    source: 'tmdb',
  };
}

export async function searchTmdbTv(query: string, discover = false): Promise<StoryItem[]> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || (!query.trim() && !discover)) {
    return [];
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const url = `https://api.themoviedb.org/3/${discover ? 'tv/popular' : 'search/tv'}?api_key=${encodeURIComponent(
      apiKey
    )}&include_adult=false${discover ? '' : '&query=' + encodeURIComponent(query.trim())}`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: TmdbTvResult[] };
    return (json.results ?? []).slice(0, discover ? 18 : 8).map(normalizeTmdbTv);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export function extractTmdbId(id: string): { type: 'movie' | 'tv'; numericId: number } | null {
  const movieMatch = /^tmdb-movie-(\d+)$/.exec(id);
  if (movieMatch) return { type: 'movie', numericId: Number(movieMatch[1]) };
  const tvMatch = /^tmdb-tv-(\d+)$/.exec(id);
  if (tvMatch) return { type: 'tv', numericId: Number(tvMatch[1]) };
  return null;
}

interface TmdbDetailMovie extends TmdbMovieResult {
  runtime?: number | null;
  status?: string | null;
  original_language?: string | null;
  genres?: { id: number; name: string }[];
  credits?: {
    cast?: { name: string }[];
    crew?: { name: string; job: string }[];
  };
}

interface TmdbDetailTv extends TmdbTvResult {
  number_of_episodes?: number | null;
  status?: string | null;
  original_language?: string | null;
  genres?: { id: number; name: string }[];
  created_by?: { name: string }[];
  credits?: {
    cast?: { name: string }[];
  };
}

export function mapTmdbStatus(status?: string | null, releaseDate?: string | null, type: 'movie' | 'tv' = 'tv'): StoryItem['status'] {
  const value = status?.trim().toLowerCase();
  if (value === 'canceled' || value === 'cancelled') return 'cancelled';
  if (value === 'ended') return 'completed';
  if (releaseDate && releaseDate > new Date().toISOString().slice(0, 10)) return 'upcoming';
  if (value === 'returning series' || (value === 'in production' && type === 'tv' && releaseDate)) return 'ongoing';
  if (['planned', 'pilot', 'rumored', 'in production', 'post production', 'upcoming'].includes(value ?? '')) return 'upcoming';
  if (value === 'released' || (type === 'movie' && releaseDate)) return 'completed';
  return 'unknown';
}

export async function fetchTmdbStoryById(
  type: 'movie' | 'tv',
  numericId: number
): Promise<StoryItem | null> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || !Number.isInteger(numericId) || numericId <= 0) return null;

  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/${type}/${numericId}?api_key=${encodeURIComponent(
        apiKey
      )}&append_to_response=credits`,
      { signal: AbortSignal.timeout(5500), cache: 'no-store' }
    );
    if (!res.ok) return null;

    if (type === 'movie') {
      const m = (await res.json()) as TmdbDetailMovie;
      const base = normalizeTmdbMovie(m);
      const director = m.credits?.crew?.find((c) => c.job === 'Director')?.name ?? null;
      const cast = (m.credits?.cast ?? []).slice(0, 6).map((c) => c.name);
      const genres = (m.genres ?? []).map((g) => g.name).filter(Boolean);
      return {
        ...base,
        status: mapTmdbStatus(m.status, m.release_date, 'movie'),
        totalUnits: typeof m.runtime === 'number' && m.runtime > 0 ? m.runtime : base.totalUnits,
        genres: genres.length ? genres : base.genres,
        director,
        cast: cast.length ? cast : undefined,
        originalLanguage: m.original_language ?? null,
      };
    }

    const tv = (await res.json()) as TmdbDetailTv;
    const base = normalizeTmdbTv(tv);
    const creator = tv.created_by?.[0]?.name ?? null;
    const cast = (tv.credits?.cast ?? []).slice(0, 6).map((c) => c.name);
    const genres = (tv.genres ?? []).map((g) => g.name).filter(Boolean);
    return {
      ...base,
      status: mapTmdbStatus(tv.status, tv.first_air_date),
      totalUnits:
        typeof tv.number_of_episodes === 'number' && tv.number_of_episodes > 0
          ? tv.number_of_episodes
          : base.totalUnits,
      genres: genres.length ? genres : base.genres,
      director: creator,
      cast: cast.length ? cast : undefined,
      originalLanguage: tv.original_language ?? null,
    };
  } catch {
    return null;
  }
}

export async function searchTmdbMovies(query: string, discover=false): Promise<StoryItem[]> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || (!query.trim() && !discover)) {
    return [];
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const url = `https://api.themoviedb.org/3/${discover?'movie/popular':'search/movie'}?api_key=${encodeURIComponent(
      apiKey
    )}&include_adult=false${discover?'':'&query='+encodeURIComponent(query.trim())}`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: TmdbMovieResult[] };
    return (json.results ?? []).slice(0, discover?18:8).map(normalizeTmdbMovie);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
