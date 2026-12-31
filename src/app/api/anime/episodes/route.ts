import { resolveAnimeCrossMapping } from '@/lib/streaming/anime-metadata';
import { artworkSeasons, matchEpisodeArtwork, type TmdbEpisodeArtwork } from '@/lib/streaming/episodeArtwork';

export interface AnimeEpisodeMetaItem {
  number: number;
  title: string | null;
  image: string | null;
  fallbackImage?: string | null;
  runtime: number | null;
  overview: string | null;
  airDate: string | null;
}

const TMDB_STILL_BASE = 'https://image.tmdb.org/t/p/w780';

async function fetchTmdbSeasonEpisodes(
  tmdbId: number,
  season: number,
  signal?: AbortSignal
): Promise<Map<number, TmdbEpisodeArtwork>> {
  const map = new Map<number, TmdbEpisodeArtwork>();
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
          air_date?: string | null;
        }[];
      };
      for (const ep of data.episodes ?? []) {
        if (!ep.episode_number || ep.episode_number <= 0) continue;
        map.set(ep.episode_number, {
          title: ep.name?.trim() || null,
          image: ep.still_path ? `${TMDB_STILL_BASE}${ep.still_path}` : null,
          runtime: ep.runtime && ep.runtime > 0 ? ep.runtime : null,
          overview: ep.overview?.trim() || null,
          airDate: ep.air_date || null,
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
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const format = searchParams.get('format');
  const regular = mapped.episodes.filter((e) => !e.isSpecial);
  // A standalone OVA/special can contain only special-numbered episodes.
  // Keep those on its own entry, without mixing them into a TV season.
  const visible = regular.length === 0 && (format === 'SPECIAL' || format === 'OVA' || format === 'ONA')
    ? mapped.episodes.filter((e) => e.isSpecial)
    : regular;
  // AniZip supplies the actual TVDB season and episode numbers for this
  // anime entry, including split cours. Fetch whole seasons, never individual
  // episodes, and verify each match before using its artwork.
  const tmdbSeasons = new Map<number, Map<number, TmdbEpisodeArtwork>>();
  if (mapped.episodeTmdbId && process.env.TMDB_API_KEY?.trim()) {
    const tmdbId = mapped.episodeTmdbId;
    await Promise.all(artworkSeasons(regular).map(async (season) => {
      tmdbSeasons.set(season, await fetchTmdbSeasonEpisodes(tmdbId, season, request.signal));
    }));
  }

  const episodes: AnimeEpisodeMetaItem[] = visible.map((ep) => {
    const tmdb = matchEpisodeArtwork(ep, tmdbSeasons);
    return {
      number: ep.episodeNumber,
      title: ep.title ?? tmdb?.title ?? null,
      image: ep.image ?? tmdb?.image ?? null,
      fallbackImage: ep.image && tmdb?.image !== ep.image ? tmdb?.image ?? null : null,
      runtime: ep.runtimeMinutes ?? tmdb?.runtime ?? null,
      overview: ep.overview ?? tmdb?.overview ?? null,
      airDate: ep.airDate ?? null,
    };
  });

  return Response.json(
    {
      ok: true,
      episodes,
      totalEpisodes: regular.length ? mapped.episodeCount || episodes.length : episodes.length,
      tmdbId: mapped.tmdbId ?? null,
    },
    {
      headers: {
        'Cache-Control': episodes.length ? 'public, max-age=3600, stale-while-revalidate=86400' : 'no-store',
      },
    }
  );
}
