/**
 * Anime title, season, prequel-offset, and episode matching utilities.
 *
 * Attribution:
 * - Season extraction adapted from Yorumi (MIT License — see src/lib/scraper/Yorumi-LICENSE.txt).
 * - Dice-coefficient similarity, movie/TV penalties, and prequel episode-offset traversal
 *   adapted from Kuhi API v3.0 `src/providers/_match.py` (MIT License, github.com/aryaniiil/anime-api).
 */

export interface AnimeRelationNode {
  id: number;
  episodes?: number | null;
  type?: string;
  prequelId?: number | null;
}

export interface MatchableEpisode {
  number: number;
  absoluteNumber?: number;
  isSpecial?: boolean;
  title?: string;
}

export interface ConfirmedAnimeIds {
  anilistId?: number;
  malId?: number;
}

export function extractExplicitSeasonNumber(title: string): number {
  const value = String(title || '').trim();
  const match =
    value.match(/\bseason\s*(\d+)\b/i) ||
    value.match(/\b(\d+)(?:st|nd|rd|th)\s*season\b/i) ||
    value.match(/\b(?:series)\s*(\d+)\b/i) ||
    value.match(/第\s*(\d+)\s*(?:期|シリーズ)/u) ||
    value.match(/\s([2-9])\s*$/);
  const parsed = Number(match?.[1] || 0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function extractCourOrPartNumber(title: string): number {
  const value = String(title || '').trim();
  const match =
    value.match(/\b(?:part|cour)\s*(\d+)\b/i) ||
    value.match(/\b(\d+)(?:st|nd|rd|th)\s*cour\b/i);
  const parsed = Number(match?.[1] || 0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function isMovieTitle(title: string): boolean {
  return /\b(?:movie|film|the\s+movie|gekijouban)\b/i.test(String(title || ''));
}

export function isSpecialOrOvaTitle(title: string): boolean {
  return /\b(?:ova|ona|special|recap|oad|sp)\b/i.test(String(title || ''));
}

export function normalizeAnimeTitle(title: string): string {
  const explicitSeason = extractExplicitSeasonNumber(title);
  return String(title || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/&amp;/gi, '&')
    .replace(/&#0*39;|&apos;|&#x27;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\bseason\s*\d+\b/gi, ' ')
    .replace(/\b\d+(?:st|nd|rd|th)\s*season\b/gi, ' ')
    .replace(/\b(?:series|part|cour)\s*\d+\b/gi, ' ')
    .replace(/\b\d+(?:st|nd|rd|th)\s*cour\b/gi, ' ')
    .replace(explicitSeason > 1 ? /\s+\d+\s*$/ : /$^/, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactAlnum(value: string): string {
  return normalizeAnimeTitle(value).replace(/\s+/g, '');
}

/**
 * Bigram Dice coefficient (0..1) for normalized title comparison.
 * Adapted from Kuhi API v3.0 `_match.py` (MIT).
 */
export function diceCoefficient(a: string, b: string): number {
  const na = compactAlnum(a);
  const nb = compactAlnum(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length < 2 || nb.length < 2) return 0;

  const bigrams = new Map<string, number>();
  for (let i = 0; i < na.length - 1; i += 1) {
    const bg = na.slice(i, i + 2);
    bigrams.set(bg, (bigrams.get(bg) ?? 0) + 1);
  }

  let hits = 0;
  for (let i = 0; i < nb.length - 1; i += 1) {
    const bg = nb.slice(i, i + 2);
    const count = bigrams.get(bg) ?? 0;
    if (count > 0) {
      hits += 1;
      bigrams.set(bg, count - 1);
    }
  }
  return (2 * hits) / (na.length + nb.length - 2);
}

/**
 * Scores a candidate title against a query using Dice similarity plus
 * season, split-cour, movie-vs-TV, and special/OVA penalties.
 */
export function scoreAnimeTitleMatch(
  query: string,
  candidateTitle: string,
  candidateSlug = ''
): number {
  const slugReadable = candidateSlug.replace(/[-_]+/g, ' ');
  let score = Math.max(
    diceCoefficient(query, candidateTitle),
    slugReadable ? diceCoefficient(query, slugReadable) : 0
  );
  if (score <= 0) return 0;

  const qSeason = extractExplicitSeasonNumber(query) || 1;
  const cSeason = extractExplicitSeasonNumber(candidateTitle) || 1;
  if (qSeason !== cSeason) {
    score *= 0.45;
  }

  const qCour = extractCourOrPartNumber(query);
  const cCour = extractCourOrPartNumber(candidateTitle);
  if (qCour !== cCour && (qCour > 0 || cCour > 0)) {
    score *= 0.65;
  }

  const qMovie = isMovieTitle(query);
  const cMovie = isMovieTitle(candidateTitle) || isMovieTitle(slugReadable);
  if (qMovie !== cMovie) {
    score *= 0.4;
  }

  const qSpecial = isSpecialOrOvaTitle(query);
  const cSpecial = isSpecialOrOvaTitle(candidateTitle) || isSpecialOrOvaTitle(slugReadable);
  if (qSpecial !== cSpecial) {
    score *= 0.5;
  }

  const qLen = compactAlnum(query).length;
  const cLen = compactAlnum(candidateTitle).length;
  if (qLen > 0 && cLen > qLen * 1.6 + 4) {
    score *= 0.8;
  }

  return Number(score.toFixed(4));
}

/**
 * Confirmed ID check: never allows fuzzy title matching to override a confirmed
 * AniList or MAL identifier mismatch.
 */
export function matchesConfirmedAnimeIds(
  expected: ConfirmedAnimeIds | undefined,
  candidate: ConfirmedAnimeIds | undefined
): boolean | null {
  if (!expected || !candidate) return null;
  if (expected.anilistId && candidate.anilistId) {
    return expected.anilistId === candidate.anilistId;
  }
  if (expected.malId && candidate.malId) {
    return expected.malId === candidate.malId;
  }
  return null;
}

/**
 * Prevents sequel/prequel/OVA/movie mismatches by checking confirmed IDs first,
 * then requiring matching explicit season & cour numbers and high similarity.
 */
export function isSafeAnimeTitleMatch(
  query: string,
  candidateTitle: string,
  alternativeTitles: string[] = [],
  ids?: { expected?: ConfirmedAnimeIds; candidate?: ConfirmedAnimeIds }
): boolean {
  const idMatch = matchesConfirmedAnimeIds(ids?.expected, ids?.candidate);
  if (idMatch !== null) return idMatch;

  const queries = [query, ...alternativeTitles].filter((q) => Boolean(q?.trim()));
  for (const q of queries) {
    const expectedSeason = extractExplicitSeasonNumber(q) || 1;
    const actualSeason = extractExplicitSeasonNumber(candidateTitle) || 1;
    if (expectedSeason !== actualSeason) continue;

    const expectedCour = extractCourOrPartNumber(q);
    const actualCour = extractCourOrPartNumber(candidateTitle);
    if (expectedCour !== actualCour && (expectedCour > 0 || actualCour > 0)) continue;

    if (isMovieTitle(q) !== isMovieTitle(candidateTitle)) continue;
    if (isSpecialOrOvaTitle(q) !== isSpecialOrOvaTitle(candidateTitle)) continue;

    const expected = normalizeAnimeTitle(q);
    const actual = normalizeAnimeTitle(candidateTitle);
    if (!expected || !actual) continue;
    if (expected === actual) return true;
    if (actual.startsWith(`${expected} `) || expected.startsWith(`${actual} `)) return true;

    const expectedTokens = expected.split(' ').filter((t) => t.length > 1);
    const actualTokens = new Set(actual.split(' ').filter((t) => t.length > 1));
    if (expectedTokens.length >= 2) {
      const matched = expectedTokens.filter((t) => actualTokens.has(t)).length;
      if (matched / expectedTokens.length >= 0.82) return true;
    }

    if (scoreAnimeTitleMatch(q, candidateTitle) >= 0.86) return true;
  }
  return false;
}

/**
 * Traverses AniList PREQUEL relations to calculate the cumulative episode offset
 * for multi-season and split-cour anime (e.g. Gintama', Bleach TYBW Part 2, AoT S2).
 * Cycle-guarded so malformed relation graphs never infinite-loop.
 */
export function calculatePrequelEpisodeOffset(
  nodesById: ReadonlyMap<number, AnimeRelationNode>,
  targetId: number
): number {
  let offset = 0;
  const visited = new Set<number>([targetId]);
  let current = nodesById.get(targetId);

  while (current?.prequelId) {
    const prevId = current.prequelId;
    if (visited.has(prevId)) break;
    visited.add(prevId);

    const prevNode = nodesById.get(prevId);
    if (!prevNode) break;
    if (prevNode.type && prevNode.type !== 'ANIME') break;

    const eps = Number(prevNode.episodes ?? 0);
    if (Number.isFinite(eps) && eps > 0) {
      offset += Math.trunc(eps);
    }
    current = prevNode;
  }

  return offset;
}

/**
 * Resolves a requested episode strictly against available episodes, supporting:
 * - Seasonal episode matching
 * - Absolute episode offset matching for long-running / split-cour providers
 * - Special episode separation (never returns a special when a regular episode is requested)
 */
export function matchEpisodeEntry<T extends MatchableEpisode>(
  episodes: readonly T[],
  targetEpisode: number,
  options?: { prequelOffset?: number; special?: boolean }
): T | null {
  const wantSpecial = Boolean(options?.special);
  const filtered = episodes.filter((ep) => Boolean(ep.isSpecial) === wantSpecial);

  const direct = filtered.find((ep) => ep.number === targetEpisode);
  if (direct) return direct;

  if (!wantSpecial && options?.prequelOffset && options.prequelOffset > 0) {
    const absoluteTarget = options.prequelOffset + targetEpisode;
    const byAbsoluteField = filtered.find((ep) => ep.absoluteNumber === absoluteTarget);
    if (byAbsoluteField) return byAbsoluteField;
    const byAbsoluteNumber = filtered.find((ep) => ep.number === absoluteTarget);
    if (byAbsoluteNumber) return byAbsoluteNumber;
  }

  return null;
}
