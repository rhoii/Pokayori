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
    status: 'completed',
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
    status: 'completed',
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
