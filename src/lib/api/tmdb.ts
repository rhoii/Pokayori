import type { StoryItem, StoryRelation } from '@/types/story';
import { sanitizeExternalUrl, sanitizeSynopsis } from '@/lib/utils/sanitize';

export interface TmdbMovieResult {
  id: number;
  title?: string | null;
  original_title?: string | null;
  original_language?: string | null;
  release_date?: string | null;
  vote_average?: number | null;
  vote_count?: number | null;
  popularity?: number | null;
  genre_ids?: number[] | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string | null;
}

export function normalizeTmdbMovie(movie: TmdbMovieResult): StoryItem {
  const year = movie.release_date ? Number.parseInt(movie.release_date.slice(0, 4), 10) : null;
  const coverImage = movie.poster_path
    ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w780${movie.poster_path}`)
    : movie.backdrop_path
      ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`)
      : null;
  const bannerImage = movie.backdrop_path
    ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/original${movie.backdrop_path}`)
    : null;

  return {
    id: `tmdb-movie-${movie.id}`,
    slug: `tmdb-movie-${movie.id}`,
    title: movie.title || movie.original_title || 'Untitled Movie',
    nativeTitle: movie.original_title && movie.original_title !== movie.title ? movie.original_title : null,
    mediaType: 'movie',
    originalLanguage: movie.original_language ?? null,
    year: Number.isNaN(year) ? null : year,
    releaseDate: movie.release_date || null,
    status: mapTmdbStatus(null, movie.release_date, 'movie'),
    rating:
      typeof movie.vote_average === 'number' && movie.vote_average > 0
        ? Number(movie.vote_average.toFixed(1))
        : null,
    voteCount: typeof movie.vote_count === 'number' ? movie.vote_count : null,
    popularity: typeof movie.popularity === 'number' ? movie.popularity : null,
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
  original_language?: string | null;
  first_air_date?: string | null;
  vote_average?: number | null;
  vote_count?: number | null;
  popularity?: number | null;
  genre_ids?: number[] | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string | null;
}

export function normalizeTmdbTv(tv: TmdbTvResult): StoryItem {
  const year = tv.first_air_date ? Number.parseInt(tv.first_air_date.slice(0, 4), 10) : null;
  const coverImage = tv.poster_path
    ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w780${tv.poster_path}`)
    : null;
  const bannerImage = tv.backdrop_path
    ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/original${tv.backdrop_path}`)
    : null;

  return {
    id: `tmdb-tv-${tv.id}`,
    slug: `tmdb-tv-${tv.id}`,
    title: tv.name || tv.original_name || 'Untitled Series',
    nativeTitle: tv.original_name && tv.original_name !== tv.name ? tv.original_name : null,
    mediaType: 'tv',
    originalLanguage: tv.original_language ?? null,
    year: Number.isNaN(year) ? null : year,
    releaseDate: tv.first_air_date || null,
    status: mapTmdbStatus(null, tv.first_air_date),
    rating:
      typeof tv.vote_average === 'number' && tv.vote_average > 0
        ? Number(tv.vote_average.toFixed(1))
        : null,
    voteCount: typeof tv.vote_count === 'number' ? tv.vote_count : null,
    popularity: typeof tv.popularity === 'number' ? tv.popularity : null,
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

export async function fetchTmdbTrending(
  type: 'movie' | 'tv',
  window: 'day' | 'week' | 'month'
): Promise<StoryItem[]> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    let url: string;
    if (window === 'day' || window === 'week') {
      url = `https://api.themoviedb.org/3/trending/${type}/${window}?api_key=${encodeURIComponent(
        apiKey
      )}&include_adult=false`;
    } else {
      const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
      const dateParam = type === 'movie' ? 'primary_release_date.gte' : 'first_air_date.gte';
      url = `https://api.themoviedb.org/3/discover/${type}?api_key=${encodeURIComponent(
        apiKey
      )}&include_adult=false&sort_by=popularity.desc&${dateParam}=${monthAgo}`;
    }

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: (TmdbMovieResult | TmdbTvResult)[] };
    const rows = (json.results ?? []).slice(0, 20);
    return type === 'movie'
      ? (rows as TmdbMovieResult[]).map(normalizeTmdbMovie)
      : (rows as TmdbTvResult[]).map(normalizeTmdbTv);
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
  belongs_to_collection?: { id: number; name: string } | null;
  genres?: { id: number; name: string }[];
  credits?: {
    cast?: { name: string; character?: string | null; profile_path?: string | null }[];
    crew?: { name: string; job: string }[];
  };
  recommendations?: { results?: (TmdbMovieResult & { adult?: boolean })[] };
  similar?: { results?: (TmdbMovieResult & { adult?: boolean })[] };
}

interface TmdbDetailTv extends TmdbTvResult {
  number_of_episodes?: number | null;
  status?: string | null;
  original_language?: string | null;
  genres?: { id: number; name: string }[];
  created_by?: { name: string }[];
  credits?: {
    cast?: { name: string; character?: string | null; profile_path?: string | null }[];
  };
  recommendations?: { results?: (TmdbTvResult & { adult?: boolean })[] };
  similar?: { results?: (TmdbTvResult & { adult?: boolean })[] };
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

export async function fetchTmdbStoryWithRecommendations(
  type: 'movie' | 'tv',
  numericId: number
): Promise<{ story: StoryItem | null; recommendations: StoryItem[] }> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || !Number.isInteger(numericId) || numericId <= 0) {
    return { story: null, recommendations: [] };
  }

  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/${type}/${numericId}?api_key=${encodeURIComponent(
        apiKey
      )}&append_to_response=credits,recommendations,similar`,
      { signal: AbortSignal.timeout(5500), cache: 'no-store' }
    );
    if (!res.ok) return { story: null, recommendations: [] };

    if (type === 'movie') {
      const m = (await res.json()) as TmdbDetailMovie;
      const base = normalizeTmdbMovie(m);
      const director = m.credits?.crew?.find((c) => c.job === 'Director')?.name ?? null;
      const rawCast = (m.credits?.cast ?? []).slice(0, 12);
      const cast = rawCast.map((c) => c.name);
      const castMembers = rawCast.map((c) => ({
        name: c.name,
        character: c.character || null,
        photo: c.profile_path ? `https://image.tmdb.org/t/p/w342${c.profile_path}` : null,
      }));
      const genres = (m.genres ?? []).map((g) => g.name).filter(Boolean);
      const story: StoryItem = {
        ...base,
        status: mapTmdbStatus(m.status, m.release_date, 'movie'),
        totalUnits: typeof m.runtime === 'number' && m.runtime > 0 ? m.runtime : base.totalUnits,
        genres: genres.length ? genres : base.genres,
        director,
        cast: cast.length ? cast : undefined,
        castMembers: castMembers.length ? castMembers : undefined,
        originalLanguage: m.original_language ?? null,
      };
      const seen = new Set<number>([m.id]);
      const recommendations: StoryItem[] = [];
      for (const row of [...(m.recommendations?.results ?? []), ...(m.similar?.results ?? [])]) {
        if (!row || row.adult || !row.poster_path || seen.has(row.id)) continue;
        seen.add(row.id);
        recommendations.push(normalizeTmdbMovie(row));
        if (recommendations.length >= 16) break;
      }
      return { story, recommendations };
    }

    const tv = (await res.json()) as TmdbDetailTv;
    const base = normalizeTmdbTv(tv);
    const creator = tv.created_by?.[0]?.name ?? null;
    const rawCast = (tv.credits?.cast ?? []).slice(0, 12);
    const cast = rawCast.map((c) => c.name);
    const castMembers = rawCast.map((c) => ({
      name: c.name,
      character: c.character || null,
      photo: c.profile_path ? `https://image.tmdb.org/t/p/w342${c.profile_path}` : null,
    }));
    const genres = (tv.genres ?? []).map((g) => g.name).filter(Boolean);
    const story: StoryItem = {
      ...base,
      status: mapTmdbStatus(tv.status, tv.first_air_date),
      totalUnits:
        typeof tv.number_of_episodes === 'number' && tv.number_of_episodes > 0
          ? tv.number_of_episodes
          : base.totalUnits,
      genres: genres.length ? genres : base.genres,
      director: creator,
      cast: cast.length ? cast : undefined,
      castMembers: castMembers.length ? castMembers : undefined,
      originalLanguage: tv.original_language ?? null,
    };
    const seen = new Set<number>([tv.id]);
    const recommendations: StoryItem[] = [];
    for (const row of [...(tv.recommendations?.results ?? []), ...(tv.similar?.results ?? [])]) {
      if (!row || row.adult || !row.poster_path || seen.has(row.id)) continue;
      seen.add(row.id);
      recommendations.push(normalizeTmdbTv(row));
      if (recommendations.length >= 16) break;
    }
    return { story, recommendations };
  } catch {
    return { story: null, recommendations: [] };
  }
}

export async function fetchTmdbStoryById(
  type: 'movie' | 'tv',
  numericId: number
): Promise<StoryItem | null> {
  return (await fetchTmdbStoryWithRecommendations(type, numericId)).story;
}

export async function fetchTmdbMovieCollectionRelations(
  numericId: number
): Promise<{ relations: StoryRelation[]; items: StoryItem[] }> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || !Number.isInteger(numericId) || numericId <= 0) {
    return { relations: [], items: [] };
  }
  try {
    const movieRes = await fetch(
      `https://api.themoviedb.org/3/movie/${numericId}?api_key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(4500), cache: 'no-store' }
    );
    if (!movieRes.ok) return { relations: [], items: [] };
    const movie = (await movieRes.json()) as TmdbDetailMovie;
    const collectionId = movie.belongs_to_collection?.id;
    if (!collectionId) return { relations: [], items: [] };

    const colRes = await fetch(
      `https://api.themoviedb.org/3/collection/${collectionId}?api_key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(4500), cache: 'no-store' }
    );
    if (!colRes.ok) return { relations: [], items: [] };
    const col = (await colRes.json()) as { parts?: TmdbMovieResult[] };
    const parts = (col.parts ?? [])
      .filter((p) => typeof p.id === 'number')
      .sort((a, b) => (a.release_date || '9999').localeCompare(b.release_date || '9999'));
    if (parts.length <= 1) return { relations: [], items: [] };

    const currentIdx = parts.findIndex((p) => p.id === numericId);
    const items: StoryItem[] = [];
    const relations: StoryRelation[] = [];

    parts.forEach((part, idx) => {
      if (part.id === numericId) return;
      const story = normalizeTmdbMovie(part);
      items.push(story);
      const isBefore = currentIdx >= 0 ? idx < currentIdx : false;
      relations.push({
        id: story.id,
        title: story.title,
        mediaType: 'movie',
        relationType: isBefore ? 'PREQUEL' : 'SEQUEL',
        relationLabel: `Part ${idx + 1}`,
        year: story.year,
        totalUnits: story.totalUnits,
        unitLabel: story.unitLabel,
        coverImage: story.coverImage,
      });
    });

    return { relations, items };
  } catch {
    return { relations: [], items: [] };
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

const TMDB_MOVIE_GENRES: Record<string, string> = {
  action: '28',
  adventure: '12',
  animation: '16',
  comedy: '35',
  crime: '80',
  documentary: '99',
  drama: '18',
  family: '10751',
  fantasy: '14',
  history: '36',
  horror: '27',
  music: '10402',
  mystery: '9648',
  romance: '10749',
  'sci-fi': '878',
  thriller: '53',
  war: '10752',
  western: '37',
};

const TMDB_TV_GENRES: Record<string, string> = {
  action: '10759',
  adventure: '10759',
  animation: '16',
  comedy: '35',
  crime: '80',
  documentary: '99',
  drama: '18',
  family: '10751',
  fantasy: '10765',
  mystery: '9648',
  'sci-fi': '10765',
  thriller: '9648',
  western: '37',
};

export async function discoverTmdbPage(params: {
  page: number;
  mediaType: 'movie' | 'tv';
  status?: StoryItem['status'] | 'all';
  sort: string;
  genre?: string;
  year?: number;
  q?: string;
}): Promise<{ items: StoryItem[]; hasNextPage: boolean; total: number | null }> {
  const { page, mediaType, status = 'all', sort, genre, year, q } = params;
  // Standalone movies are never ongoing or on hiatus
  if (mediaType === 'movie' && (status === 'ongoing' || status === 'hiatus')) {
    return { items: [], hasNextPage: false, total: 0 };
  }
  const token = process.env.TMDB_ACCESS_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim();
  if (!token) throw new Error('TMDB catalog is not configured');

  const isBearer = token.startsWith('eyJ') || Boolean(process.env.TMDB_ACCESS_TOKEN?.trim());
  const today = new Date().toISOString().slice(0, 10);
  const searchParams = new URLSearchParams({
    page: String(page),
    include_adult: 'false',
  });
  if (!isBearer) {
    searchParams.set('api_key', token);
  }

  let endpoint = `/discover/${mediaType}`;

  if (q?.trim()) {
    endpoint = `/search/${mediaType}`;
    searchParams.set('query', q.trim());
    if (year) {
      searchParams.set(
        mediaType === 'movie' ? 'primary_release_year' : 'first_air_date_year',
        String(year)
      );
    }
  } else if (
    (sort === 'popular_day' || sort === 'popular_week') &&
    status === 'all' &&
    !genre &&
    !year
  ) {
    endpoint = `/trending/${mediaType}/${sort === 'popular_day' ? 'day' : 'week'}`;
  } else {
    const sortBy = (() => {
      switch (sort) {
        case 'newest':
        case 'recently_updated':
          return mediaType === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc';
        case 'rating':
          return 'vote_average.desc';
        case 'title':
          return mediaType === 'movie' ? 'title.asc' : 'name.asc';
        default:
          return 'popularity.desc';
      }
    })();
    searchParams.set('sort_by', sortBy);

    if (sort === 'rating') {
      searchParams.set('vote_count.gte', '200');
    }

    const dateKey = mediaType === 'movie' ? 'primary_release_date' : 'first_air_date';
    if (year) {
      searchParams.set(`${dateKey}.gte`, `${year}-01-01`);
      const maxDate =
        status === 'upcoming' || `${year}-12-31` <= today ? `${year}-12-31` : today;
      searchParams.set(`${dateKey}.lte`, maxDate);
    } else if (status === 'upcoming') {
      searchParams.set(`${dateKey}.gte`, today);
    } else {
      searchParams.set(`${dateKey}.lte`, today);
    }

    if (mediaType === 'tv' && status !== 'all') {
      const tvStatus =
        status === 'ongoing'
          ? '0'
          : status === 'completed'
            ? '3'
            : status === 'cancelled'
              ? '4'
              : status === 'upcoming'
                ? '1'
                : undefined;
      if (tvStatus) searchParams.set('with_status', tvStatus);
      if (status === 'ongoing') {
        searchParams.set('air_date.lte', today);
      }
    }

    if (genre?.trim()) {
      const map = mediaType === 'movie' ? TMDB_MOVIE_GENRES : TMDB_TV_GENRES;
      const gId = map[genre.trim().toLowerCase()];
      if (gId) searchParams.set('with_genres', gId);
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(
      `https://api.themoviedb.org/3${endpoint}?${searchParams.toString()}`,
      {
        headers: isBearer
          ? { Authorization: `Bearer ${token}`, Accept: 'application/json' }
          : { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    if (!res.ok) throw new Error(`TMDB catalog HTTP ${res.status}`);
    const json = (await res.json()) as {
      page?: number;
      total_pages?: number;
      total_results?: number;
      results?: (TmdbMovieResult | TmdbTvResult)[];
    };
    if (!Array.isArray(json.results)) throw new Error('Invalid TMDB catalog response');
    const rows = json.results;
    const normalized =
      mediaType === 'movie'
        ? (rows as TmdbMovieResult[]).map(normalizeTmdbMovie)
        : (rows as TmdbTvResult[]).map((row) => {
            const item = normalizeTmdbTv(row);
            if (
              endpoint.startsWith('/discover/tv') &&
              status !== 'all' &&
              (!item.releaseDate || item.releaseDate <= today)
            ) {
              return { ...item, status };
            }
            return item;
          });
    const filtered = normalized.filter((item) => {
      if (status !== 'all' && item.status !== status) return false;
      if (status !== 'upcoming') {
        if (item.status === 'upcoming') return false;
        if (item.releaseDate && item.releaseDate > today) return false;
      }
      if (!q?.trim() && !item.coverImage) return false;
      return true;
    });
    const totalPages = typeof json.total_pages === 'number' ? Math.min(500, json.total_pages) : 1;
    return {
      items: filtered,
      hasNextPage: page < totalPages && rows.length > 0,
      total: typeof json.total_results === 'number' ? json.total_results : null,
    };
  } finally {
    clearTimeout(timer);
  }
}

const EXCLUDED_TMDB_GENRE_IDS = new Set([99, 10763, 10764, 10767]); // Documentary, News, Reality, Talk
const EXCLUDED_TITLE_REGEX = /\b(podcast|behind the scenes|making of|bonus|trailer|interview|special feature|aftershow)\b/i;

export async function fetchTmdbRecentMovies(
  limit = 24
): Promise<{ items: StoryItem[]; candidatesFetched: number }> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return { items: [], candidatesFetched: 0 };

  const today = new Date().toISOString().slice(0, 10);
  const items: StoryItem[] = [];
  const seen = new Set<number>();
  let candidatesFetched = 0;

  for (let page = 1; page <= 2 && items.length < limit; page += 1) {
    try {
      const res = await fetch(
        `https://api.themoviedb.org/3/movie/now_playing?api_key=${encodeURIComponent(apiKey)}&page=${page}&include_adult=false`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!res.ok) break;
      const json = (await res.json()) as { results?: TmdbMovieResult[] };
      const rows = json.results ?? [];
      candidatesFetched += rows.length;
      if (rows.length === 0) break;

      for (const row of rows) {
        if (seen.has(row.id)) continue;
        if (!row.poster_path || !row.release_date || row.release_date > today) continue;
        if ((row.vote_count ?? 0) < 40) continue;
        if (row.genre_ids?.some((id) => EXCLUDED_TMDB_GENRE_IDS.has(id))) continue;
        if (EXCLUDED_TITLE_REGEX.test(`${row.title ?? ''} ${row.overview ?? ''}`)) continue;
        seen.add(row.id);
        items.push(normalizeTmdbMovie(row));
        if (items.length >= limit) break;
      }
    } catch {
      break;
    }
  }

  return { items, candidatesFetched };
}

export async function fetchTmdbRecentTvEpisodes(
  limit = 24
): Promise<{ items: StoryItem[]; candidatesFetched: number }> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return { items: [], candidatesFetched: 0 };

  const today = new Date().toISOString().slice(0, 10);
  const candidates: TmdbTvResult[] = [];
  const seen = new Set<number>();
  let candidatesFetched = 0;

  for (let page = 1; page <= 2 && candidates.length < limit + 6; page += 1) {
    try {
      const res = await fetch(
        `https://api.themoviedb.org/3/tv/on_the_air?api_key=${encodeURIComponent(apiKey)}&page=${page}&include_adult=false`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!res.ok) break;
      const json = (await res.json()) as { results?: TmdbTvResult[] };
      const rows = json.results ?? [];
      candidatesFetched += rows.length;
      if (rows.length === 0) break;

      for (const row of rows) {
        if (seen.has(row.id)) continue;
        if (!row.poster_path) continue;
        if ((row.vote_count ?? 0) < 25) continue;
        if (row.genre_ids?.some((id) => EXCLUDED_TMDB_GENRE_IDS.has(id))) continue;
        if (EXCLUDED_TITLE_REGEX.test(`${row.name ?? ''} ${row.overview ?? ''}`)) continue;
        seen.add(row.id);
        candidates.push(row);
      }
    } catch {
      break;
    }
  }

  const slice = candidates.slice(0, limit);
  const items: StoryItem[] = [];
  let idx = 0;

  await Promise.all(
    Array.from({ length: Math.min(4, slice.length) }, async () => {
      while (idx < slice.length) {
        const row = slice[idx++];
        try {
          const detailRes = await fetch(
            `https://api.themoviedb.org/3/tv/${row.id}?api_key=${encodeURIComponent(apiKey)}`,
            { signal: AbortSignal.timeout(4000) }
          );
          if (!detailRes.ok) continue;
          const detail = (await detailRes.json()) as TmdbDetailTv & {
            last_episode_to_air?: {
              air_date?: string | null;
              episode_number?: number | null;
              season_number?: number | null;
            } | null;
          };
          const lastEp = detail.last_episode_to_air;
          if (!lastEp?.air_date || lastEp.air_date > today) continue;
          if (detail.genres?.some((g) => EXCLUDED_TMDB_GENRE_IDS.has(g.id))) continue;

          const base = normalizeTmdbTv(row);
          base.releaseDate = lastEp.air_date;
          if (
            typeof lastEp.season_number === 'number' &&
            typeof lastEp.episode_number === 'number' &&
            lastEp.episode_number > 0
          ) {
            base.latestChapter = `Season ${lastEp.season_number}, Episode ${lastEp.episode_number}`;
          }
          items.push(base);
        } catch {
          // Skip timed-out detail lookup cleanly
        }
      }
    })
  );

  return { items, candidatesFetched };
}
