import type { AnimeSeasonEntry, LiveAnimeCheckpoint, MediaType } from '@/types/story';

export type { LiveAnimeCheckpoint };

interface MangaUpdatesSearchRecord {
  series_id?: number;
  title?: string;
  year?: string;
  type?: string;
  bayesian_rating?: number | null;
}

interface MangaUpdatesSearchResult {
  record?: MangaUpdatesSearchRecord;
  hit_title?: string;
}

interface MangaUpdatesSeriesDetail {
  series_id?: number;
  title?: string;
  anime?: {
    start?: string | null;
    end?: string | null;
  } | null;
}

const MU_CACHE_TTL_MS = 24 * 60 * 60_000;
const muCache = new Map<string, { entries: LiveAnimeCheckpoint[]; expiresAt: number }>();
const muInFlight = new Map<string, Promise<LiveAnimeCheckpoint[]>>();

const SPINOFF_PATTERNS =
  /\b(?:gaiden|betsutan|gashuu|tanpenshuu|gakuen|anthology|art\s+of|another\s+story|side\s+story|fanbook|databook|guidebook|official\s+guide|4-koma|yonkoma|spinoff|spin-off|dj|doujinshi)\b/i;

function stripNovelSuffix(value: string): string {
  return value.replace(/\s*\((?:light\s+)?novel\)\s*$/i, '').trim();
}

function normalizeTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/[×✕]/g, 'x')
    .replace(/[’'`]/g, "'")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, ' ')
    .trim();
}

function diceSimilarity(a: string, b: string): number {
  const s1 = normalizeTitle(a);
  const s2 = normalizeTitle(b);
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) return 0;
  const bigrams = new Map<string, number>();
  for (let i = 0; i < s1.length - 1; i++) {
    const bg = s1.slice(i, i + 2);
    bigrams.set(bg, (bigrams.get(bg) ?? 0) + 1);
  }
  let overlap = 0;
  for (let i = 0; i < s2.length - 1; i++) {
    const bg = s2.slice(i, i + 2);
    const count = bigrams.get(bg) ?? 0;
    if (count > 0) {
      bigrams.set(bg, count - 1);
      overlap += 1;
    }
  }
  return (2 * overlap) / (s1.length - 1 + (s2.length - 1));
}

function parseLabelMeta(rawLabel: string | null): {
  seasonNumber: number | null;
  partNumber: number | null;
  isMovie: boolean;
  seasonLabel: string;
} {
  if (!rawLabel) {
    return { seasonNumber: 1, partNumber: null, isMovie: false, seasonLabel: 'Season 1' };
  }
  const clean = rawLabel.trim();
  if (/\b(?:movie|film|ova|special)\b/i.test(clean)) {
    const label = /\bmovie\b/i.test(clean) ? clean : `${clean} Movie`;
    return { seasonNumber: null, partNumber: null, isMovie: true, seasonLabel: label };
  }
  const sp = /\b(?:s|season\s*)(\d+)\s*(?:p|part\s*|cour\s*)(\d+)\b/i.exec(clean);
  if (sp) {
    const s = Number(sp[1]);
    const p = Number(sp[2]);
    return { seasonNumber: s, partNumber: p, isMovie: false, seasonLabel: `Season ${s} Part ${p}` };
  }
  const sOnly = /\b(?:s|season\s*)(\d+)\b/i.exec(clean);
  if (sOnly) {
    const s = Number(sOnly[1]);
    return { seasonNumber: s, partNumber: null, isMovie: false, seasonLabel: `Season ${s}` };
  }
  const ordinal = /\b(\d+)(?:st|nd|rd|th)\s*season\b/i.exec(clean);
  if (ordinal) {
    const s = Number(ordinal[1]);
    return { seasonNumber: s, partNumber: null, isMovie: false, seasonLabel: `Season ${s}` };
  }
  const partOnly = /\b(?:part|cour)\s*(\d+)\b/i.exec(clean);
  if (partOnly) {
    const p = Number(partOnly[1]);
    return { seasonNumber: 1, partNumber: p, isMovie: false, seasonLabel: `Season 1 Part ${p}` };
  }
  return { seasonNumber: null, partNumber: null, isMovie: false, seasonLabel: clean };
}

/**
 * Parses MangaUpdates' `anime.end` string (e.g.
 * `"Vol 27, Chap 270 (S1) / Vol 33, Chap 333 (S2)"` or
 * `"Vol 21, Chap 181 Page 14 (S3)"` or
 * `"Vol 5, Chap 38 (S1) Skips most of Chap 2 / Vol 6, Chap 52 (Reze Movie)"`)
 * into structured per-season / canon-movie checkpoints.
 */
export function parseMangaUpdatesAnimeEnd(endText?: string | null): LiveAnimeCheckpoint[] {
  if (!endText || typeof endText !== 'string') return [];
  const trimmed = endText.trim();
  if (!trimmed || /^(?:n\/a|none|unknown|ongoing|tba|-)$/i.test(trimmed)) return [];

  const segments = trimmed
    .split(/\s*(?:\/|;|\r?\n)\s*/)
    .map((seg) => seg.trim())
    .filter(Boolean);

  const results: LiveAnimeCheckpoint[] = [];

  for (const rawSeg of segments) {
    // Strip trailing editorial notes like "Skips Chap 62.5, 68-68.5, 78"
    const seg = rawSeg.replace(/\b(?:skips?|skipped|omits?|omitted|mostly|plus|includes?)\b[\s\S]*$/i, '').trim();
    if (!seg) continue;

    // Accept explicit chapter reference ("Chap 333", "Chaps 62-63") OR Light Novel volume-only ("Vol 8 (S2)")
    const chapMatch = /\b(?:chaps?(?:ters?)?\.?|ch\.?)\s*(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\b/i.exec(seg);
    const volMatch = /\bvols?(?:umes?)?\.?\s*(\d+)(?:\s*-\s*(\d+))?\b/i.exec(seg);
    if (!chapMatch && !volMatch) continue;

    const volume = volMatch ? Number(volMatch[2] ?? volMatch[1]) : null;
    const hasPartialPage = /\bpage\s*\d+/i.test(seg);

    // Pick parenthetical label like "(S2)", "(S1P2)", "(Reze Movie)"
    const parenMatches = Array.from(seg.matchAll(/\(([^)]+)\)/g)).map((m) => m[1].trim());
    const labelMatch =
      parenMatches.find((lbl) =>
        /\b(?:s\d+|season\s*\d+|p\d+|part\s*\d+|cour\s*\d+|movie|film|ova|arc)\b/i.test(lbl)
      ) ??
      parenMatches[0] ??
      null;

    const meta = parseLabelMeta(labelMatch);

    if (chapMatch) {
      const chapNum = Number(chapMatch[2] ?? chapMatch[1]);
      if (!Number.isFinite(chapNum) || chapNum <= 0) continue;
      const endsAtChapter = Math.floor(chapNum);
      const continueChapter = hasPartialPage ? endsAtChapter : endsAtChapter + 1;

      results.push({
        seasonNumber: meta.seasonNumber,
        partNumber: meta.partNumber,
        isMovie: meta.isMovie,
        rawLabel: labelMatch,
        seasonLabel: meta.seasonLabel,
        volume,
        endsAtChapter,
        continueChapter,
        unit: 'chapter',
      });
    } else if (volume != null && Number.isFinite(volume) && volume > 0) {
      const endsAtVolume = Math.floor(volume);
      results.push({
        seasonNumber: meta.seasonNumber,
        partNumber: meta.partNumber,
        isMovie: meta.isMovie,
        rawLabel: labelMatch,
        seasonLabel: meta.seasonLabel,
        volume: endsAtVolume,
        endsAtChapter: 0,
        continueChapter: 0,
        unit: 'volume',
        endsAtVolume,
        continueVolume: endsAtVolume + 1,
      });
    }
  }

  return results;
}

export function inferAnimeSeasonAndPart(
  story: {
    id: string;
    title: string;
    nativeTitle?: string | null;
    animeSeasonNumber?: number | null;
    animeFormat?: string | null;
  },
  animeSeasons: AnimeSeasonEntry[] = []
): { seasonNumber: number | null; partNumber: number | null; isMovie: boolean } {
  const seasonEntry = animeSeasons.find((s) => s.id === story.id);
  const isMovie =
    story.animeFormat === 'MOVIE' ||
    seasonEntry?.format === 'MOVIE' ||
    seasonEntry?.group === 'movie';

  if (isMovie) {
    return { seasonNumber: null, partNumber: null, isMovie: true };
  }

  const combined = `${story.title} ${story.nativeTitle ?? ''}`;

  let partNumber: number | null = seasonEntry?.part ?? null;
  if (partNumber == null) {
    const partMatch = /\b(?:part|cour)\s*(\d+)\b/i.exec(combined);
    if (partMatch) partNumber = Number(partMatch[1]);
  }

  let seasonNumber: number | null =
    seasonEntry?.season ??
    (typeof story.animeSeasonNumber === 'number' && story.animeSeasonNumber > 0
      ? story.animeSeasonNumber
      : null);

  if (seasonNumber == null) {
    const explicit =
      /\bseason\s*(\d+)\b/i.exec(combined) ??
      /\b(\d+)(?:st|nd|rd|th)\s*season\b/i.exec(combined) ??
      /第\s*(\d+)\s*期/.exec(combined);
    if (explicit) {
      seasonNumber = Number(explicit[1]);
    } else if (/\bIII\b/.test(story.title)) {
      seasonNumber = 3;
    } else if (/\bII\b/.test(story.title)) {
      seasonNumber = 2;
    } else {
      const tvSeasons = animeSeasons.filter((s) => s.group === 'season');
      const idx = tvSeasons.findIndex((s) => s.id === story.id);
      if (idx >= 0) {
        seasonNumber = idx + 1;
      } else if (partNumber != null || tvSeasons.length === 0) {
        seasonNumber = 1;
      }
    }
  }

  return { seasonNumber, partNumber, isMovie: false };
}

export function matchLiveCheckpointForAnime(
  entries: LiveAnimeCheckpoint[],
  story: {
    id: string;
    title: string;
    nativeTitle?: string | null;
    mediaType: MediaType;
    animeSeasonNumber?: number | null;
    animeFormat?: string | null;
  },
  animeSeasons: AnimeSeasonEntry[] = []
): LiveAnimeCheckpoint | null {
  if (story.mediaType !== 'anime' || entries.length === 0) return null;

  const target = inferAnimeSeasonAndPart(story, animeSeasons);

  if (target.isMovie) {
    const movieEntries = entries.filter((e) => e.isMovie);
    if (!movieEntries.length) return null;
    const normTitle = normalizeTitle(story.title);
    for (const entry of movieEntries) {
      const tokens = normalizeTitle(entry.rawLabel ?? '')
        .split(' ')
        .filter((t) => t.length >= 3 && !['movie', 'film', 'arc', 'the'].includes(t));
      if (tokens.length > 0 && tokens.some((t) => normTitle.includes(t))) {
        return entry;
      }
    }
    if (movieEntries.length === 1 && !movieEntries[0].rawLabel?.replace(/\b(?:movie|film)\b/gi, '').trim()) {
      return movieEntries[0];
    }
    return null;
  }

  if (target.seasonNumber == null) return null;

  const sameSeason = entries.filter((e) => !e.isMovie && e.seasonNumber === target.seasonNumber);
  if (!sameSeason.length) return null;

  if (target.partNumber != null) {
    const exactPart = sameSeason.find((e) => e.partNumber === target.partNumber);
    if (exactPart) return exactPart;
    const wholeSeason = sameSeason.find((e) => e.partNumber === null);
    if (wholeSeason) {
      if (target.partNumber >= 2) return wholeSeason;
      // When MangaUpdates only lists an unsplit season entry (e.g. "(S3)") and no Part 2 exists yet,
      // that unsplit entry describes the currently aired Part 1 (e.g. JJK Season 3: The Culling Game Part 1).
      const hasLaterPart = animeSeasons.some(
        (s) => s.id !== story.id && s.season === target.seasonNumber && (s.part ?? 0) >= 2
      );
      if (!hasLaterPart) return wholeSeason;
    }
    return null;
  }

  const whole = sameSeason.find((e) => e.partNumber === null);
  if (whole) return whole;
  return [...sameSeason].sort((a, b) => (b.partNumber ?? 0) - (a.partNumber ?? 0))[0] ?? null;
}

export function rankMangaUpdatesCandidates(
  results: MangaUpdatesSearchResult[],
  referenceTitles: string[],
  year?: number | null
): { record: MangaUpdatesSearchRecord; score: number }[] {
  const queryHasSpinoff = referenceTitles.some((ref) => SPINOFF_PATTERNS.test(ref));
  const ranked: { record: MangaUpdatesSearchRecord; score: number }[] = [];

  for (const item of results) {
    const rec = item.record;
    if (!rec?.series_id || !rec.title) continue;

    const candidateNames = [rec.title, item.hit_title]
      .filter((v): v is string => Boolean(v))
      .map(stripNovelSuffix);
    let score = 0;
    for (const ref of referenceTitles) {
      const cleanRef = stripNovelSuffix(ref);
      for (const name of candidateNames) {
        score = Math.max(score, diceSimilarity(name, cleanRef));
      }
    }

    // Penalize spinoffs/artbooks/anthologies when the query is for the main series
    if (!queryHasSpinoff && candidateNames.some((n) => SPINOFF_PATTERNS.test(n))) {
      score -= 0.28;
    }

    if (year && rec.year && Math.abs(Number(rec.year) - year) <= 1) {
      score += 0.1;
    }
    if (typeof rec.bayesian_rating === 'number' && rec.bayesian_rating >= 7.0) {
      score += 0.03;
    }

    ranked.push({ record: rec, score });
  }

  ranked.sort((a, b) => b.score - a.score);
  return ranked;
}

async function searchMangaUpdatesQuery(
  searchQuery: string,
  referenceTitles: string[],
  year: number | null | undefined,
  types: string[],
  signal: AbortSignal
): Promise<LiveAnimeCheckpoint[] | null> {
  const searchRes = await fetch('https://api.mangaupdates.com/v1/series/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      search: searchQuery,
      perpage: 10,
      type: types,
    }),
    signal,
  });
  if (!searchRes.ok) return null;

  const searchJson = (await searchRes.json()) as {
    results?: MangaUpdatesSearchResult[];
  };
  const ranked = rankMangaUpdatesCandidates(searchJson.results ?? [], referenceTitles, year);
  const topCandidates = ranked.filter((c) => c.score >= 0.72).slice(0, 2);
  if (!topCandidates.length) return [];

  for (const candidate of topCandidates) {
    const detailRes = await fetch(
      `https://api.mangaupdates.com/v1/series/${candidate.record.series_id}`,
      {
        headers: { Accept: 'application/json' },
        signal,
      }
    );
    if (!detailRes.ok) continue;
    const detail = (await detailRes.json()) as MangaUpdatesSeriesDetail;
    const entries = parseMangaUpdatesAnimeEnd(detail.anime?.end);
    if (entries.length > 0) return entries;
  }

  return [];
}

export async function fetchMangaUpdatesAnimeCheckpoints(
  mangaTitle: string,
  options?: { alternativeTitles?: string[]; year?: number | null; preferNovel?: boolean }
): Promise<LiveAnimeCheckpoint[]> {
  const cleanTitle = mangaTitle.trim();
  if (!cleanTitle) return [];

  const altTitles = (options?.alternativeTitles ?? [])
    .map((t) => t.trim())
    .filter((t) => t && normalizeTitle(t) !== normalizeTitle(cleanTitle));
  const referenceTitles = [cleanTitle, ...altTitles];

  const cacheKey = `${normalizeTitle(cleanTitle)}:${options?.preferNovel ? 'novel' : 'manga'}`;
  const cached = muCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.entries;

  const inflight = muInFlight.get(cacheKey);
  if (inflight) return inflight;

  const task: Promise<LiveAnimeCheckpoint[]> = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    try {
      const queries = [cleanTitle, ...altTitles.slice(0, 1)];
      const typePasses = options?.preferNovel
        ? [['Novel'], ['Manga', 'Manhwa', 'Manhua']]
        : [['Manga', 'Manhwa', 'Manhua'], ['Novel']];
      let sawSuccess = false;

      for (const types of typePasses) {
        for (const q of queries) {
          const result = await searchMangaUpdatesQuery(q, referenceTitles, options?.year, types, controller.signal);
          if (result === null) continue;
          sawSuccess = true;
          if (result.length > 0) {
            muCache.set(cacheKey, { entries: result, expiresAt: Date.now() + MU_CACHE_TTL_MS });
            return result;
          }
        }
      }

      if (sawSuccess) {
        muCache.set(cacheKey, { entries: [], expiresAt: Date.now() + MU_CACHE_TTL_MS });
        return [];
      }
      return cached?.entries ?? [];
    } catch {
      return cached?.entries ?? [];
    } finally {
      clearTimeout(timer);
    }
  })().finally(() => {
    muInFlight.delete(cacheKey);
  });

  muInFlight.set(cacheKey, task);
  return task;
}
