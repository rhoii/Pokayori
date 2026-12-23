/**
 * Public Anime Metadata Cross-Mapping via ARM (arm.haglund.dev) & AniZip (api.ani.zip).
 *
 * Adapted from the metadata mapping pattern in Kuhi API v3.0 (MIT License, github.com/aryaniiil/anime-api).
 * Provides bounded caching, in-flight deduplication, request cancellation, and short timeouts.
 * Failures degrade gracefully to null so playback is never blocked.
 */

export interface MappedEpisodeInfo {
  episodeNumber: number;
  providerSeasonNumber?: number;
  providerEpisodeNumber?: number;
  absoluteEpisodeNumber?: number;
  title?: string;
  overview?: string;
  image?: string;
  airDate?: string;
  runtimeMinutes?: number;
  isSpecial: boolean;
}

export interface AnimeCrossMapping {
  anilistId?: number;
  malId?: number;
  tmdbId?: number;
  /** TMDB ID explicitly linked by AniZip to this anime entry. */
  episodeTmdbId?: number;
  tvdbId?: number;
  anidbId?: number;
  imdbId?: string;
  alternativeTitles: string[];
  episodeCount: number;
  specialCount: number;
  isSplitCour: boolean;
  episodes: MappedEpisodeInfo[];
  fetchedAt: number;
  expiresAt: number;
}

interface ArmIdsResponse {
  anilist?: number | null;
  myanimelist?: number | null;
  themoviedb?: number | null;
  thetvdb?: number | null;
  anidb?: number | null;
  imdb?: string | null;
}

interface AniZipEpisode {
  seasonNumber?: number;
  episodeNumber?: number;
  absoluteEpisodeNumber?: number;
  episode?: string;
  title?: Record<string, string | undefined>;
  overview?: string;
  image?: string;
  airDate?: string;
  runtime?: number;
}

interface AniZipResponse {
  titles?: Record<string, string | undefined>;
  episodes?: Record<string, AniZipEpisode>;
  episodeCount?: number;
  specialCount?: number;
  mappings?: {
    anilist_id?: number;
    mal_id?: number;
    themoviedb_id?: number | string;
    thetvdb_id?: number;
    anidb_id?: number;
    imdb_id?: string;
  };
}

const ARM_BASE = 'https://arm.haglund.dev/api/v2/ids';
const ANIZIP_BASE = 'https://api.ani.zip/mappings';
const DEFAULT_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const DEFAULT_TIMEOUT_MS = 4_000;

const mappingCache = new Map<string, AnimeCrossMapping>();
const inFlight = new Map<string, Promise<AnimeCrossMapping | null>>();

function toPositiveInt(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number.parseInt(value, 10) : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : undefined;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<T | null> {
  if (signal?.aborted) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

export function normalizeCrossMapping(
  arm: ArmIdsResponse | null,
  anizip: AniZipResponse | null,
  seed: { anilistId?: number; malId?: number } = {},
  ttlMs: number = DEFAULT_TTL_MS
): AnimeCrossMapping | null {
  if (!arm && !anizip) return null;

  const anilistId =
    toPositiveInt(arm?.anilist) ??
    toPositiveInt(anizip?.mappings?.anilist_id) ??
    toPositiveInt(seed.anilistId);
  const malId =
    toPositiveInt(arm?.myanimelist) ??
    toPositiveInt(anizip?.mappings?.mal_id) ??
    toPositiveInt(seed.malId);
  const tmdbId =
    toPositiveInt(arm?.themoviedb) ??
    toPositiveInt(anizip?.mappings?.themoviedb_id);
  const tvdbId =
    toPositiveInt(arm?.thetvdb) ??
    toPositiveInt(anizip?.mappings?.thetvdb_id);
  const anidbId =
    toPositiveInt(arm?.anidb) ??
    toPositiveInt(anizip?.mappings?.anidb_id);
  const imdbId =
    (typeof arm?.imdb === 'string' && arm.imdb.trim()) ||
    (typeof anizip?.mappings?.imdb_id === 'string' && anizip.mappings.imdb_id.trim()) ||
    undefined;

  const titleSet = new Set<string>();
  if (anizip?.titles) {
    for (const val of Object.values(anizip.titles)) {
      if (typeof val === 'string' && val.trim()) {
        titleSet.add(val.trim());
      }
    }
  }

  const episodes: MappedEpisodeInfo[] = [];
  let hasAbsoluteOffset = false;

  if (anizip?.episodes) {
    for (const [key, ep] of Object.entries(anizip.episodes)) {
      const isSpecial = !/^\d+$/.test(key) || (ep.episodeNumber !== undefined && ep.episodeNumber <= 0);
      const exactKeyNum = /^\d+$/.test(key) ? Number.parseInt(key, 10) : undefined;
      const numericFromKey = Number.parseInt(key.replace(/^\D+/, ''), 10);
      // For regular episodes, AniZip's numeric key ("1".."1184") is the canonical anime episode number,
      // whereas ep.episodeNumber can be a TVDB season-local number that repeats across multi-season runs
      // (e.g. Gintama S1-S4 or One Piece).
      const episodeNumber = isSpecial
        ? (Number.isFinite(numericFromKey) ? numericFromKey : toPositiveInt(ep.episodeNumber) ?? 0)
        : (exactKeyNum ?? toPositiveInt(ep.episodeNumber) ?? (Number.isFinite(numericFromKey) ? numericFromKey : 0));
      if (episodeNumber <= 0) continue;

      const absNum = toPositiveInt(ep.absoluteEpisodeNumber);
      if (!isSpecial && absNum && absNum > episodeNumber) {
        hasAbsoluteOffset = true;
      }

      const rawTitle = ep.title?.en || ep.title?.['x-jat'] || ep.title?.ja;
      const cleanTitle = rawTitle?.replace(/`/g, "'").trim() || undefined;
      const cleanImage =
        typeof ep.image === 'string' && /^https:\/\//i.test(ep.image.trim())
          ? ep.image.trim()
          : undefined;
      const cleanOverview =
        typeof ep.overview === 'string' ? ep.overview.replace(/`/g, "'").trim() || undefined : undefined;

      episodes.push({
        episodeNumber,
        providerSeasonNumber: toPositiveInt(ep.seasonNumber),
        providerEpisodeNumber: toPositiveInt(ep.episodeNumber),
        absoluteEpisodeNumber: absNum,
        title: cleanTitle,
        overview: cleanOverview,
        image: cleanImage,
        airDate: typeof ep.airDate === 'string' ? ep.airDate : undefined,
        runtimeMinutes: toPositiveInt(ep.runtime),
        isSpecial,
      });
    }
  }

  episodes.sort((a, b) => {
    if (a.isSpecial !== b.isSpecial) return a.isSpecial ? 1 : -1;
    return a.episodeNumber - b.episodeNumber;
  });

  const regularCount = episodes.filter((e) => !e.isSpecial).length;
  const specialCount =
    toPositiveInt(anizip?.specialCount) ?? episodes.filter((e) => e.isSpecial).length;
  const episodeCount = toPositiveInt(anizip?.episodeCount) ?? regularCount;

  const alternativeTitles = Array.from(titleSet);
  const isSplitCour =
    hasAbsoluteOffset ||
    alternativeTitles.some((t) => /\b(?:part|cour)\s*[2-9]\b/i.test(t));

  const now = Date.now();
  return {
    anilistId,
    malId,
    tmdbId,
    episodeTmdbId: anizip?.mappings &&
      ((seed.anilistId && anizip.mappings.anilist_id === seed.anilistId) ||
       (seed.malId && anizip.mappings.mal_id === seed.malId))
      ? toPositiveInt(anizip.mappings.themoviedb_id) : undefined,
    tvdbId,
    anidbId,
    imdbId,
    alternativeTitles,
    episodeCount,
    specialCount,
    isSplitCour,
    episodes,
    fetchedAt: now,
    expiresAt: now + ttlMs,
  };
}

function setCachedMapping(key: string, value: AnimeCrossMapping): void {
  if (mappingCache.has(key)) {
    mappingCache.delete(key);
  }
  mappingCache.set(key, value);
  while (mappingCache.size > MAX_CACHE_ENTRIES) {
    const oldest = mappingCache.keys().next().value;
    if (oldest !== undefined) mappingCache.delete(oldest);
    else break;
  }
}

export function clearAnimeCrossMappingCache(): void {
  mappingCache.clear();
  inFlight.clear();
}

/**
 * Resolves AniList/MAL/TMDB/TVDB/AniDB cross-IDs and episode metadata using
 * ARM and AniZip in parallel. Never throws; returns null on network/timeout errors.
 */
export async function resolveAnimeCrossMapping(
  ids: { anilistId?: number; malId?: number },
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<AnimeCrossMapping | null> {
  const anilistId = toPositiveInt(ids.anilistId);
  const malId = toPositiveInt(ids.malId);
  if (!anilistId && !malId) return null;

  const cacheKey = anilistId ? `anilist:${anilistId}` : `mal:${malId}`;
  const cached = mappingCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }
  if (cached) {
    mappingCache.delete(cacheKey);
  }

  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const armUrl = anilistId
    ? `${ARM_BASE}?source=anilist&id=${anilistId}`
    : `${ARM_BASE}?source=myanimelist&id=${malId}`;
  const anizipUrl = anilistId
    ? `${ANIZIP_BASE}?anilist_id=${anilistId}`
    : `${ANIZIP_BASE}?mal_id=${malId}`;

  const task = (async () => {
    const [arm, anizip] = await Promise.all([
      fetchJsonWithTimeout<ArmIdsResponse>(armUrl, timeoutMs, options?.signal),
      fetchJsonWithTimeout<AniZipResponse>(anizipUrl, timeoutMs, options?.signal),
    ]);
    const normalized = normalizeCrossMapping(arm, anizip, { anilistId, malId },
      anizip?.episodes && Object.keys(anizip.episodes).length ? DEFAULT_TTL_MS : 60_000);
    // Do not retain an ARM-only result after a transient AniZip failure.
    if (normalized && anizip && Array.isArray(normalized.episodes) && normalized.episodes.length > 0) {
      setCachedMapping(cacheKey, normalized);
    }
    return normalized;
  })();

  inFlight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlight.delete(cacheKey);
  }
}
