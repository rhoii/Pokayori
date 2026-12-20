interface TmdbSeasonSummary {
  season_number: number;
  name: string;
  episode_count: number;
  air_date?: string | null;
}

interface TmdbEpisodeSummary {
  episode_number: number;
  name: string;
  overview?: string;
  runtime?: number | null;
  still_path?: string | null;
  air_date?: string | null;
}

interface TvSeasonPayload {
  seasons: { number: number; name: string; episodeCount: number }[];
  episodes: {
    number: number;
    name: string;
    runtime: number | null;
    still: string | null;
    airDate: string | null;
    overview: string | null;
  }[];
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, { value: TvSeasonPayload; expiresAt: number }>();

export async function GET(req: Request) {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    return Response.json({ seasons: [], episodes: [] }, { status: 200 });
  }

  const params = new URL(req.url).searchParams;
  const id = Number(params.get('id'));
  const season = Number(params.get('season') ?? '1');
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(season) || season < 0 || season > 999) {
    return Response.json({ seasons: [], episodes: [] }, { status: 400 });
  }

  const cacheKey = `${id}:${season}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return Response.json(cached.value, { headers: { 'Cache-Control': 'private, max-age=300' } });
  }

  try {
    const [showRes, seasonRes] = await Promise.all([
      fetch(`https://api.themoviedb.org/3/tv/${id}?api_key=${encodeURIComponent(apiKey)}`, {
        signal: AbortSignal.timeout(6000),
      }),
      fetch(
        `https://api.themoviedb.org/3/tv/${id}/season/${season}?api_key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(6000) }
      ),
    ]);

    const showJson = showRes.ok ? ((await showRes.json()) as { seasons?: TmdbSeasonSummary[] }) : {};
    const seasonJson = seasonRes.ok
      ? ((await seasonRes.json()) as { episodes?: TmdbEpisodeSummary[] })
      : {};

    const seasons = (showJson.seasons ?? [])
      .filter((s) => s.season_number >= 0 && s.episode_count > 0)
      .sort((a, b) => {
        // Place regular seasons (1..N) first, and Season 0 (Specials) at the end
        if (a.season_number === 0 && b.season_number !== 0) return 1;
        if (b.season_number === 0 && a.season_number !== 0) return -1;
        return a.season_number - b.season_number;
      })
      .map((s) => ({
        number: s.season_number,
        name: s.name || (s.season_number === 0 ? 'Specials' : `Season ${s.season_number}`),
        episodeCount: s.episode_count,
      }));

    const episodes = (seasonJson.episodes ?? []).map((ep) => ({
      number: ep.episode_number,
      name: ep.name || `Episode ${ep.episode_number}`,
      runtime: typeof ep.runtime === 'number' && ep.runtime > 0 ? ep.runtime : null,
      still: ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : null,
      airDate: ep.air_date || null,
      overview: ep.overview?.trim() || null,
    }));

    const payload: TvSeasonPayload = { seasons, episodes };
    if (seasons.length || episodes.length) {
      cache.set(cacheKey, { value: payload, expiresAt: Date.now() + CACHE_TTL_MS });
    }
    return Response.json(payload, { headers: { 'Cache-Control': 'private, max-age=300' } });
  } catch {
    return Response.json({ seasons: [], episodes: [] }, { status: 200 });
  }
}
