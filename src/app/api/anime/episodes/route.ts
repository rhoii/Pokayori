import { resolveAnimeCrossMapping } from '@/lib/streaming/anime-metadata';

export interface AnimeEpisodeMetaItem {
  number: number;
  title: string | null;
  image: string | null;
  runtime: number | null;
  overview: string | null;
  airDate: string | null;
}

const TMDB_STILL_BASE = 'https://image.tmdb.org/t/p/w300';

async function fetchTmdbSeasonEpisodes(
  tmdbId: number,
  season: number,
  signal?: AbortSignal
): Promise<Map<number, { title: string | null; image: string | null; runtime: number | null; overview: string | null }>> {
  const map = new Map<
    number,
    { title: string | null; image: string | null; runtime: number | null; overview: string | null }
  >();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!apiKey) return map;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3_500);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await fetch(
        `https://api.themoviedb.org/3/tv/${tmdbId}/season/${season}?api_key=${encodeURIComponent(apiKey)}&language=en-US`,
        { signal: controller.signal, next: { revalidate: 3600 } }
      );
      if (!res.ok) return map;
      const data = (await res.json()) as {
        episodes?: {
          episode_number?: number;
          name?: string;
          still_path?: string | null;
          runtime?: number | null;
          overview?: string | null;
        }[];
      };
      for (const ep of data.episodes ?? []) {
        if (!ep.episode_number || ep.episode_number <= 0) continue;
        map.set(ep.episode_number, {
          title: ep.name?.trim() || null,
          image: ep.still_path ? `${TMDB_STILL_BASE}${ep.still_path}` : null,
          runtime: ep.runtime && ep.runtime > 0 ? ep.runtime : null,
          overview: ep.overview?.trim() || null,
        });
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  } catch {
    // Non-blocking fallback
  }
  return map;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const anilistId = Number.parseInt(searchParams.get('anilistId') || '', 10);
  const malId = Number.parseInt(searchParams.get('malId') || '', 10);
  const season = Math.max(1, Number.parseInt(searchParams.get('season') || '1', 10) || 1);

  const validAnilist = Number.isFinite(anilistId) && anilistId > 0 ? anilistId : undefined;
  const validMal = Number.isFinite(malId) && malId > 0 ? malId : undefined;

  if (!validAnilist && !validMal) {
    return Response.json(
      { ok: true, episodes: [], totalEpisodes: 0 },
      { headers: { 'Cache-Control': 'public, max-age=300' } }
    );
  }

  const mapped = await resolveAnimeCrossMapping(
    { anilistId: validAnilist, malId: validMal },
    { signal: request.signal, timeoutMs: 5_000 }
  ).catch(() => null);

  if (!mapped) {
    return Response.json(
      { ok: true, episodes: [], totalEpisodes: 0 },
      { headers: { 'Cache-Control': 'public, max-age=120' } }
    );
  }

  const regular = mapped.episodes.filter((e) => !e.isSpecial);
  const needsTmdbFill =
    Boolean(mapped.tmdbId) &&
    (regular.length === 0 || regular.some((e) => !e.image || !e.title));

  const tmdbByNumber =
    needsTmdbFill && mapped.tmdbId
      ? await fetchTmdbSeasonEpisodes(mapped.tmdbId, season, request.signal)
      : new Map();

  const episodes: AnimeEpisodeMetaItem[] = regular.map((ep) => {
    const tmdb = tmdbByNumber.get(ep.episodeNumber);
    return {
      number: ep.episodeNumber,
      title: ep.title ?? tmdb?.title ?? null,
      image: ep.image ?? tmdb?.image ?? null,
      runtime: ep.runtimeMinutes ?? tmdb?.runtime ?? null,
      overview: ep.overview ?? tmdb?.overview ?? null,
      airDate: ep.airDate ?? null,
    };
  });

  return Response.json(
    {
      ok: true,
      episodes,
      totalEpisodes: mapped.episodeCount || episodes.length,
      tmdbId: mapped.tmdbId ?? null,
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      },
    }
  );
}
