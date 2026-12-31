import type { AnimeSeasonEntry, LiveAnimeCheckpoint, MediaType } from '@/types/story';

export type { LiveAnimeCheckpoint };

interface MangaUpdatesSearchRecord {
  series_id?: number;
  title?: string;
  year?: string;
  type?: string;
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

    // Require an explicit chapter reference ("Chap 333", "Ch. 333", "Chapter 333")
    const chapMatch = /\b(?:chap(?:ter)?\.?|ch\.?)\s*(\d+(?:\.\d+)?)\b/i.exec(seg);
    if (!chapMatch) continue;

    const chapNum = Number(chapMatch[1]);
    if (!Number.isFinite(chapNum) || chapNum <= 0) continue;

    const volMatch = /\bvol(?:ume)?\.?\s*(\d+)\b/i.exec(seg);
    const volume = volMatch ? Number(volMatch[1]) : null;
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
    });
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
    } else if (partNumber != null) {
      seasonNumber = 1;
    } else {
      // Check if this is the first main TV season in animeSeasons
      const tvSeasons = animeSeasons.filter((s) => s.group === 'season');
      if (tvSeasons.length > 0 && tvSeasons[0].id === story.id) {
        seasonNumber = 1;
      } else if (tvSeasons.length === 0) {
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
    // Match by distinctive keywords in the movie's MangaUpdates label (e.g. "Reze", "Mugen", "Dumpster")
    for (const entry of movieEntries) {
      const tokens = normalizeTitle(entry.rawLabel ?? '')
        .split(' ')
        .filter((t) => t.length >= 3 && !['movie', 'film', 'arc', 'the'].includes(t));
      if (tokens.length > 0 && tokens.some((t) => normTitle.includes(t))) {
        return entry;
      }
    }
    // Only use an unlabeled sole movie entry if the franchise has just 1 movie entry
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
    // If only an unsplit whole-season entry exists, use it only for Part 2+ (final cour of the season)
    const wholeSeason = sameSeason.find((e) => e.partNumber === null);
    if (wholeSeason && target.partNumber >= 2) return wholeSeason;
    return null;
  }

  // No specific part requested: prefer whole-season entry, or the highest part of that season
  const whole = sameSeason.find((e) => e.partNumber === null);
  if (whole) return whole;
  return [...sameSeason].sort((a, b) => (b.partNumber ?? 0) - (a.partNumber ?? 0))[0] ?? null;
}

export async function fetchMangaUpdatesAnimeCheckpoints(
  mangaTitle: string,
  options?: { alternativeTitles?: string[]; year?: number | null }
): Promise<LiveAnimeCheckpoint[]> {
  const cleanTitle = mangaTitle.trim();
  if (!cleanTitle) return [];

  const cacheKey = normalizeTitle(cleanTitle);
  const cached = muCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.entries;

  const inflight = muInFlight.get(cacheKey);
  if (inflight) return inflight;

  const task: Promise<LiveAnimeCheckpoint[]> = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const searchRes = await fetch('https://api.mangaupdates.com/v1/series/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          search: cleanTitle,
          perpage: 5,
          type: ['Manga', 'Manhwa', 'Manhua'],
        }),
        signal: controller.signal,
      });
      if (!searchRes.ok) return cached?.entries ?? [];

      const searchJson = (await searchRes.json()) as {
        results?: { record?: MangaUpdatesSearchRecord }[];
      };
      const candidates = (searchJson.results ?? [])
        .map((r) => r.record)
        .filter((r): r is MangaUpdatesSearchRecord => Boolean(r?.series_id && r?.title));

      if (!candidates.length) {
        muCache.set(cacheKey, { entries: [], expiresAt: Date.now() + MU_CACHE_TTL_MS });
        return [];
      }

      const referenceTitles = [cleanTitle, ...(options?.alternativeTitles ?? [])].filter(Boolean);
      let best: { record: MangaUpdatesSearchRecord; score: number } | null = null;
      for (const rec of candidates) {
        let score = 0;
        for (const ref of referenceTitles) {
          score = Math.max(score, diceSimilarity(rec.title!, ref));
        }
        if (options?.year && rec.year && Math.abs(Number(rec.year) - options.year) <= 1) {
          score += 0.08;
        }
        if (!best || score > best.score) best = { record: rec, score };
      }

      if (!best || best.score < 0.72 || !best.record.series_id) {
        muCache.set(cacheKey, { entries: [], expiresAt: Date.now() + MU_CACHE_TTL_MS });
        return [];
      }

      const detailRes = await fetch(
        `https://api.mangaupdates.com/v1/series/${best.record.series_id}`,
        {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        }
      );
      if (!detailRes.ok) return cached?.entries ?? [];

      const detail = (await detailRes.json()) as MangaUpdatesSeriesDetail;
      const entries = parseMangaUpdatesAnimeEnd(detail.anime?.end);
      muCache.set(cacheKey, { entries, expiresAt: Date.now() + MU_CACHE_TTL_MS });
      return entries;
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
