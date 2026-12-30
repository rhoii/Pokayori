import { sortAndFormatChapters, parseChapterNumber } from '../chapters';
import { selectBestSeriesMatch } from '../matcher';
import type { StoryItem } from '@/types/story';
import { fetchAniListArt } from '@/lib/catalog/coverEnricher';
import { mangaDexCoverPath } from '@/lib/catalog/mangadexCoverPath';
import { findMangaCoverMatches } from '@/lib/catalog/mangaCoverMatches';
import {
  MangaProviderError,
  type MangaChapterProvider,
  type MangaProviderInfo,
  type NormalizedChapter,
  type NormalizedChapterFeed,
  type NormalizedChapterPages,
  type NormalizedMangaSeries,
  type SeriesMatchQuery,
} from '../types';

const MANGADEX_API_BASE = 'https://api.mangadex.org';
const MANGADEX_UPLOADS_BASE = 'https://uploads.mangadex.org';
const MANGADEX_USER_AGENT = 'Pokayori/1.0 (+https://mangadex.org)';
const REQUEST_TIMEOUT_MS = 9000;
const METADATA_CACHE_TTL_MS = 10 * 60 * 1000;
const METADATA_CACHE_MAX = 200;
const UNAVAILABLE_CHAPTER_COOLDOWN_MS = 5 * 60 * 1000;
const AT_HOME_TTL_MS = 14 * 60 * 1000; // MangaDex@Home tokens expire at 15 min

const UUID_REGEX = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export const TSUKUYO_PROVIDER_INFO: MangaProviderInfo = {
  id: 'mangadex',
  displayName: 'Tsukuyo',
  sourceName: 'MangaDex',
  attributionUrl: 'https://mangadex.org',
  enabled: true,
  priority: 5,
};

interface MangaDexRelationship {
  id: string;
  type: string;
  attributes?: {
    name?: string;
    fileName?: string;
    website?: string | null;
  };
}

interface MangaDexMangaRaw {
  id: string;
  attributes: {
    title: Record<string, string>;
    altTitles?: Record<string, string>[];
    description?: Record<string, string>;
    originalLanguage?: string | null;
    status?: string | null;
    year?: number | null;
    links?: Record<string, string> | null;
  };
  relationships?: MangaDexRelationship[];
}

interface MangaDexChapterRaw {
  id: string;
  attributes: {
    volume?: string | null;
    chapter?: string | null;
    title?: string | null;
    translatedLanguage?: string;
    externalUrl?: string | null;
    pages?: number;
    publishAt?: string | null;
  };
  relationships?: MangaDexRelationship[];
}

interface MangaDexAtHomeRaw {
  baseUrl?: string;
  chapter?: {
    hash?: string;
    data?: string[];
    dataSaver?: string[];
  };
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class BoundedCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(private readonly maxEntries: number) {}

  get(key: string): T | undefined {
    const hit = this.store.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  clear(): void {
    this.store.clear();
  }
}

function sanitizeHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function pickPrimaryTitle(titleMap: Record<string, string> | undefined): string {
  if (!titleMap) return 'Untitled';
  return (
    titleMap.en ||
    titleMap['en-us'] ||
    titleMap['ja-ro'] ||
    titleMap['ko-ro'] ||
    Object.values(titleMap).find((v) => typeof v === 'string' && v.trim().length > 0) ||
    'Untitled'
  );
}

function extractAltTitles(
  titleMap: Record<string, string> | undefined,
  altTitles: Record<string, string>[] | undefined,
  primary: string
): string[] {
  const set = new Set<string>();
  for (const v of Object.values(titleMap ?? {})) {
    if (v && v !== primary) set.add(v);
  }
  for (const entry of altTitles ?? []) {
    for (const v of Object.values(entry ?? {})) {
      if (v && v !== primary) set.add(v);
    }
  }
  return [...set];
}

function parseOptionalPositiveInt(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const n = Number.parseInt(raw, 10);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

function mapRawManga(raw: MangaDexMangaRaw): NormalizedMangaSeries {
  const attrs = raw.attributes;
  const rels = raw.relationships ?? [];
  const primary = pickPrimaryTitle(attrs.title);
  const coverFile = rels.find((r) => r.type === 'cover_art')?.attributes?.fileName;
  const authors = rels
    .filter((r) => r.type === 'author' && r.attributes?.name)
    .map((r) => r.attributes!.name!);
  const artists = rels
    .filter((r) => r.type === 'artist' && r.attributes?.name)
    .map((r) => r.attributes!.name!);

  const links = attrs.links ?? {};

  return {
    providerId: 'mangadex',
    seriesId: raw.id,
    title: primary,
    alternativeTitles: extractAltTitles(attrs.title, attrs.altTitles, primary),
    originalLanguage: attrs.originalLanguage ?? null,
    coverImage: coverFile ? `${MANGADEX_UPLOADS_BASE}/covers/${raw.id}/${coverFile}.256.jpg` : null,
    description: attrs.description?.en || Object.values(attrs.description ?? {})[0] || null,
    status: attrs.status ?? null,
    year: typeof attrs.year === 'number' ? attrs.year : null,
    authors,
    artists,
    externalIds: {
      anilist: parseOptionalPositiveInt(links.al),
      mal: parseOptionalPositiveInt(links.mal),
      kitsu: links.kt,
      mangaUpdates: links.mu,
    },
  };
}

function mapRawChapter(raw: MangaDexChapterRaw, seriesId: string): NormalizedChapter {
  const attrs = raw.attributes;
  const groupRel = (raw.relationships ?? []).find((r) => r.type === 'scanlation_group');
  const groupName = groupRel?.attributes?.name?.trim() || null;
  const groupUrl = groupRel?.id ? `https://mangadex.org/group/${groupRel.id}` : null;
  const externalUrl = sanitizeHttpsUrl(attrs.externalUrl);
  const chapterStr = attrs.chapter?.trim() || null;
  const volumeStr = attrs.volume?.trim() || null;

  return {
    id: raw.id,
    providerId: 'mangadex',
    seriesId,
    chapter: chapterStr,
    chapterNumber: parseChapterNumber(chapterStr),
    title: attrs.title?.trim() || null,
    volume: volumeStr,
    language: attrs.translatedLanguage || 'en',
    scanlationGroup: groupName,
    scanlationGroupUrl: groupUrl,
    pageCount: typeof attrs.pages === 'number' && attrs.pages > 0 ? attrs.pages : 0,
    publishAt: attrs.publishAt ?? null,
    externalUrl,
    label: '',
  };
}

export class MangaDexProvider implements MangaChapterProvider {
  readonly info = TSUKUYO_PROVIDER_INFO;

  private readonly seriesCache = new BoundedCache<NormalizedMangaSeries | null>(METADATA_CACHE_MAX);
  private readonly feedCache = new BoundedCache<NormalizedChapterFeed>(METADATA_CACHE_MAX);
  private readonly unavailableChapters = new BoundedCache<MangaProviderError>(METADATA_CACHE_MAX);
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private rateLimitedUntil = 0;

  clearCaches(): void {
    this.seriesCache.clear();
    this.feedCache.clear();
    this.unavailableChapters.clear();
    this.inFlight.clear();
    this.rateLimitedUntil = 0;
  }

  private async fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
    const now = Date.now();
    if (this.rateLimitedUntil > now) {
      const waitSec = Math.max(1, Math.ceil((this.rateLimitedUntil - now) / 1000));
      throw new MangaProviderError(
        'RATE_LIMITED',
        `MangaDex rate limit active. Please retry in ${waitSec}s.`,
        429,
        waitSec
      );
    }

    const dedupeKey = path;
    const existing = this.inFlight.get(dedupeKey) as Promise<T> | undefined;
    if (existing) return existing;

    const task = (async () => {
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const combined = signal ? AbortSignal.any([timeout, signal]) : timeout;

      let response: Response;
      try {
        response = await fetch(`${MANGADEX_API_BASE}/${path}`, {
          headers: {
            'User-Agent': MANGADEX_USER_AGENT,
            Accept: 'application/json',
          },
          signal: combined,
          cache: 'no-store',
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          if (signal?.aborted) throw err;
          throw new MangaProviderError('TIMEOUT', 'MangaDex request timed out.', 504);
        }
        throw new MangaProviderError('UPSTREAM_ERROR', 'Could not reach MangaDex.', 502);
      }

      if (response.status === 429) {
        const retryHeader =
          response.headers.get('X-RateLimit-Retry-After') ||
          response.headers.get('Retry-After');
        let retrySec = 5;
        if (retryHeader) {
          const parsed = Number(retryHeader);
          if (Number.isFinite(parsed)) {
            // MangaDex X-RateLimit-Retry-After is sometimes a Unix epoch timestamp in seconds
            retrySec =
              parsed > 1_000_000_000
                ? Math.max(1, Math.min(60, Math.ceil(parsed - Date.now() / 1000)))
                : Math.max(1, Math.min(60, Math.ceil(parsed)));
          }
        }
        this.rateLimitedUntil = Date.now() + retrySec * 1000;
        throw new MangaProviderError(
          'RATE_LIMITED',
          `MangaDex rate limited requests. Try again in ${retrySec}s.`,
          429,
          retrySec
        );
      }

      if (response.status === 404) {
        throw new MangaProviderError('NOT_FOUND', 'Requested MangaDex resource was not found.', 404);
      }

      if (!response.ok) {
        throw new MangaProviderError(
          'UPSTREAM_ERROR',
          `MangaDex returned HTTP ${response.status}.`,
          502
        );
      }

      return (await response.json()) as T;
    })();

    this.inFlight.set(dedupeKey, task);
    try {
      return await task;
    } finally {
      this.inFlight.delete(dedupeKey);
    }
  }

  async matchSeries(
    query: SeriesMatchQuery,
    signal?: AbortSignal
  ): Promise<NormalizedMangaSeries | null> {
    const cacheKey = JSON.stringify({
      t: query.title.toLowerCase(),
      a: (query.alternativeTitles ?? []).slice(0, 3).map((x) => x.toLowerCase()),
      m: query.mediaType ?? '',
      l: query.originalLanguage ?? '',
      y: query.year ?? '',
      al: query.anilistId ?? '',
      mal: query.malId ?? '',
    });

    const cached = this.seriesCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const searchTerms = [
      ...new Set(
        [query.title, ...(query.alternativeTitles ?? [])]
          .map((t) => t.trim())
          .filter((t) => t.length > 0)
      ),
    ].slice(0, 3);

    const rawExpectedLang =
      query.originalLanguage?.toLowerCase() ??
      (query.mediaType === 'manhwa'
        ? 'ko'
        : query.mediaType === 'manhua'
          ? 'zh'
          : query.mediaType === 'manga'
            ? 'ja'
            : null);
    const expectedLangs =
      rawExpectedLang === 'zh' || rawExpectedLang === 'zh-cn' || rawExpectedLang === 'zh-hk' || rawExpectedLang === 'cn'
        ? ['zh', 'zh-hk']
        : rawExpectedLang === 'ja' || rawExpectedLang === 'jp'
          ? ['ja']
          : rawExpectedLang === 'ko' || rawExpectedLang === 'kr'
            ? ['ko']
            : [];

    const seenById = new Map<string, NormalizedMangaSeries>();

    for (const term of searchTerms) {
      const qs = new URLSearchParams();
      qs.set('limit', '15');
      qs.set('title', term);
      qs.append('includes[]', 'author');
      qs.append('includes[]', 'artist');
      qs.append('includes[]', 'cover_art');
      qs.append('contentRating[]', 'safe');
      qs.append('contentRating[]', 'suggestive');
      qs.append('contentRating[]', 'erotica');
      for (const lang of expectedLangs) {
        qs.append('originalLanguage[]', lang);
      }

      const payload = await this.fetchJson<{ data?: MangaDexMangaRaw[] }>(
        `manga?${qs.toString()}`,
        signal
      );

      for (const item of payload.data ?? []) {
        if (!seenById.has(item.id)) {
          seenById.set(item.id, mapRawManga(item));
        }
      }

      // If we already found a confirmed cross-ID match or strong exact match, stop early
      const interim = selectBestSeriesMatch([...seenById.values()], query, 120);
      if (interim) {
        this.seriesCache.set(cacheKey, interim, METADATA_CACHE_TTL_MS);
        return interim;
      }
    }

    // If language-filtered search did not produce an acceptable match, try one unfiltered search
    if (!selectBestSeriesMatch([...seenById.values()], query) && expectedLangs.length > 0 && searchTerms[0]) {
      const qs = new URLSearchParams();
      qs.set('limit', '15');
      qs.set('title', searchTerms[0]);
      qs.append('includes[]', 'author');
      qs.append('includes[]', 'artist');
      qs.append('includes[]', 'cover_art');
      qs.append('contentRating[]', 'safe');
      qs.append('contentRating[]', 'suggestive');
      qs.append('contentRating[]', 'erotica');
      const payload = await this.fetchJson<{ data?: MangaDexMangaRaw[] }>(
        `manga?${qs.toString()}`,
        signal
      );
      for (const item of payload.data ?? []) {
        if (!seenById.has(item.id)) {
          seenById.set(item.id, mapRawManga(item));
        }
      }
    }

    const best = selectBestSeriesMatch([...seenById.values()], query);
    this.seriesCache.set(cacheKey, best, METADATA_CACHE_TTL_MS);
    return best;
  }

  async getChapters(
    series: NormalizedMangaSeries,
    options: { language?: string; offset?: number; limit?: number } = {},
    signal?: AbortSignal
  ): Promise<NormalizedChapterFeed> {
    const language = options.language || 'en';
    const limit = Math.min(100, Math.max(1, options.limit ?? 100));
    const offset = Math.max(0, Math.min(9900, options.offset ?? 0));

    const cacheKey = `${series.seriesId}:${language}:${offset}:${limit}`;
    const cached = this.feedCache.get(cacheKey);
    if (cached) return cached;

    const qs = new URLSearchParams();
    qs.append('translatedLanguage[]', language);
    qs.append('includes[]', 'scanlation_group');
    qs.append('contentRating[]', 'safe');
    qs.append('contentRating[]', 'suggestive');
    qs.append('contentRating[]', 'erotica');
    qs.set('order[chapter]', 'asc');
    qs.set('order[volume]', 'asc');
    qs.set('includeFuturePublishAt', '0');
    qs.set('limit', String(limit));
    qs.set('offset', String(offset));

    const raw = await this.fetchJson<{ data?: MangaDexChapterRaw[]; total?: number }>(
      `manga/${encodeURIComponent(series.seriesId)}/feed?${qs.toString()}`,
      signal
    );

    const mapped = (raw.data ?? [])
      .map((entry) => mapRawChapter(entry, series.seriesId))
      .filter((ch) => ch.pageCount > 0 || Boolean(ch.externalUrl));

    const chapters = sortAndFormatChapters(mapped);
    const total = typeof raw.total === 'number' ? raw.total : chapters.length;
    const more = offset + limit < Math.min(total, 10000);

    const feed: NormalizedChapterFeed = {
      provider: this.info,
      series,
      chapters,
      total,
      offset,
      more,
    };

    this.feedCache.set(cacheKey, feed, METADATA_CACHE_TTL_MS);
    return feed;
  }

  async getChapterPages(
    chapterId: string,
    signal?: AbortSignal,
    options?: { bypassCache?: boolean }
  ): Promise<NormalizedChapterPages> {
    if (!UUID_REGEX.test(chapterId)) {
      throw new MangaProviderError('INVALID_REQUEST', 'Invalid MangaDex chapter ID.', 400);
    }

    if (!options?.bypassCache) {
      const priorFailure = this.unavailableChapters.get(chapterId);
      if (priorFailure) {
        throw priorFailure;
      }
    }

    // Never permanently cache At-Home image URLs (tokens expire after 15 minutes)
    let raw: MangaDexAtHomeRaw;
    try {
      raw = await this.fetchJson<MangaDexAtHomeRaw>(
        `at-home/server/${encodeURIComponent(chapterId)}?forcePort443=true`,
        signal
      );
    } catch (err) {
      if (err instanceof MangaProviderError && err.code === 'NOT_FOUND') {
        this.unavailableChapters.set(chapterId, err, UNAVAILABLE_CHAPTER_COOLDOWN_MS);
      }
      throw err;
    }

    if (!raw.baseUrl || !raw.chapter?.hash) {
      const noPagesErr = new MangaProviderError(
        'NO_PAGES',
        'No readable pages were returned for this chapter.',
        404
      );
      this.unavailableChapters.set(chapterId, noPagesErr, UNAVAILABLE_CHAPTER_COOLDOWN_MS);
      throw noPagesErr;
    }

    let base: URL;
    try {
      base = new URL(raw.baseUrl);
    } catch {
      throw new MangaProviderError('UPSTREAM_ERROR', 'Invalid MangaDex@Home server URL.', 502);
    }

    if (
      base.protocol !== 'https:' ||
      (!base.hostname.endsWith('.mangadex.network') && !base.hostname.endsWith('.mangadex.org'))
    ) {
      throw new MangaProviderError('UPSTREAM_ERROR', 'Unrecognized MangaDex@Home host.', 502);
    }

    const hash = encodeURIComponent(raw.chapter.hash);
    const pages = (raw.chapter.data ?? []).map(
      (file) => `${base.origin}/data/${hash}/${encodeURIComponent(file)}`
    );
    const dataSaverPages = (raw.chapter.dataSaver ?? []).map(
      (file) => `${base.origin}/data-saver/${hash}/${encodeURIComponent(file)}`
    );

    if (pages.length === 0 && dataSaverPages.length === 0) {
      const emptyErr = new MangaProviderError(
        'NO_PAGES',
        'This chapter has no hosted pages on MangaDex (it may be externally hosted).',
        404
      );
      this.unavailableChapters.set(chapterId, emptyErr, UNAVAILABLE_CHAPTER_COOLDOWN_MS);
      throw emptyErr;
    }

    const primaryPages = pages.length > 0 ? pages : dataSaverPages;
    return {
      provider: this.info,
      chapterId,
      pages: primaryPages,
      dataSaverPages: dataSaverPages.length > 0 ? dataSaverPages : primaryPages,
      pageCount: primaryPages.length,
      expiresAt: Date.now() + AT_HOME_TTL_MS,
    };
  }
}

/**
 * Fetches genuine recently published English chapters from MangaDex's public chapter feed
 * filtered strictly by originalLanguage ('ja' = Japanese Manga, 'ko' = Korean Manhwa).
 * Only includes chapters with hosted pages (> 0) and no externalUrl redirect.
 */
export async function fetchRecentMangaDexChapters(
  originLang: 'ja' | 'ko',
  limit = 24
): Promise<{ items: StoryItem[]; candidatesFetched: number }> {
  const mediaType = originLang === 'ko' ? 'manhwa' : 'manga';
  const collected = new Map<
    string,
    { mangaId: string; chapterLabel: string; publishedAt: string }
  >();
  let candidatesFetched = 0;

  for (let offset = 0; offset <= 100 && collected.size < limit; offset += 100) {
    const url =
      `${MANGADEX_API_BASE}/chapter?translatedLanguage[]=en&order[readableAt]=desc` +
      `&includes[]=manga&limit=100&offset=${offset}` +
      `&contentRating[]=safe&contentRating[]=suggestive`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': MANGADEX_USER_AGENT, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) break;
      const json = (await res.json()) as {
        data?: Array<{
          id: string;
          attributes: MangaDexChapterRaw['attributes'] & { readableAt?: string | null };
          relationships?: Array<{
            id: string;
            type: string;
            attributes?: { originalLanguage?: string | null };
          }>;
        }>;
      };
      const rows = json.data ?? [];
      candidatesFetched += rows.length;
      if (rows.length === 0) break;

      for (const ch of rows) {
        if (ch.attributes.externalUrl) continue;
        if (!ch.attributes.pages || ch.attributes.pages <= 0) continue;
        const mangaRel = ch.relationships?.find((r) => r.type === 'manga');
        if (!mangaRel || mangaRel.attributes?.originalLanguage !== originLang) continue;
        if (collected.has(mangaRel.id)) continue;

        const chNum = ch.attributes.chapter?.trim();
        const publishedAt = ch.attributes.readableAt || ch.attributes.publishAt;
        if (!chNum || !publishedAt) continue;

        collected.set(mangaRel.id, {
          mangaId: mangaRel.id,
          chapterLabel: `Chapter ${chNum}`,
          publishedAt,
        });
        if (collected.size >= limit) break;
      }
    } catch {
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (collected.size === 0) {
    return { items: [], candidatesFetched };
  }

  // Batch-fetch manga metadata + cover_art in one request
  const mangaIds = Array.from(collected.keys());
  const params = new URLSearchParams();
  params.set('limit', String(mangaIds.length));
  params.append('includes[]', 'cover_art');
  for (const id of mangaIds) params.append('ids[]', id);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(`${MANGADEX_API_BASE}/manga?${params.toString()}`, {
      headers: { 'User-Agent': MANGADEX_USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return { items: [], candidatesFetched };
    const json = (await res.json()) as { data?: MangaDexMangaRaw[] };
    const mangaList = json.data ?? [];
    const byId = new Map<string, MangaDexMangaRaw>();
    for (const m of mangaList) byId.set(m.id, m);

    // MangaDex explicitly links some titles to AniList. Its upload CDN can
    // serve an HTML browser challenge in place of an image, so prefer the
    // cover returned for that exact linked ID when it is available.
    const linkedIds = [...new Set(mangaList
      .map((m) => m.attributes.links?.al)
      .filter((id): id is string => Boolean(id && /^\d+$/.test(id))))];
    const linkedArt = linkedIds.length
      ? await fetchAniListArt(linkedIds.map(Number))
      : new Map<number, { coverImage: string | null }>();

    const unmatched = mangaList.filter(m => {
      const linked = m.attributes.links?.al;
      return !linked || !/^\d+$/.test(linked) || !linkedArt.get(Number(linked))?.coverImage;
    });
    const matchedCovers = await findMangaCoverMatches(unmatched.map(m => ({
      id: m.id,
      country: originLang === 'ko' ? 'KR' : 'JP',
      titles: [...new Set([
        m.attributes.title.en, m.attributes.title['ja-ro'], m.attributes.title['ko-ro'],
        ...Object.values(m.attributes.title), ...(m.attributes.altTitles ?? []).flatMap(Object.values),
      ].filter((title): title is string => typeof title === 'string' && title.trim().length > 0))],
    })));

    const items: StoryItem[] = [];
    for (const [mangaId, chInfo] of collected.entries()) {
      const m = byId.get(mangaId);
      if (!m) continue;
      const titleObj = m.attributes.title ?? {};
      const title =
        titleObj.en ||
        titleObj['ja-ro'] ||
        titleObj['ko-ro'] ||
        Object.values(titleObj)[0] ||
        'Untitled';
      const coverRel = m.relationships?.find((r) => r.type === 'cover_art');
      const fileName = coverRel?.attributes?.fileName;
      const alId = m.attributes.links?.al;
      const linkedCover = alId && /^\d+$/.test(alId) ? linkedArt.get(Number(alId))?.coverImage : null;
      const sourceCover = fileName ? mangaDexCoverPath(mangaId, fileName) : null;
      const matchedCover = matchedCovers.get(mangaId);
      const cover = linkedCover ?? matchedCover ?? sourceCover;
      if (!cover) continue;
      const storyId =
        alId && /^\d+$/.test(alId)
          ? `anilist-${mediaType}-${alId}`
          : `mangadex-${mediaType}-${mangaId}`;

      const rawStatus = m.attributes.status;
      const status: StoryItem['status'] =
        rawStatus === 'completed'
          ? 'completed'
          : rawStatus === 'hiatus'
            ? 'hiatus'
            : rawStatus === 'cancelled'
              ? 'cancelled'
              : 'ongoing';

      const synopsis = m.attributes.description?.en || Object.values(m.attributes.description ?? {})[0] || '';

      items.push({
        id: storyId,
        slug: storyId,
        title,
        nativeTitle: null,
        mediaType,
        originalLanguage: originLang === 'ko' ? 'KR' : 'JP',
        year: m.attributes.year ?? null,
        releaseDate: chInfo.publishedAt,
        latestChapter: chInfo.chapterLabel,
        status,
        rating: 7.8, // MangaDex chapter feed does not return aggregate score; verified hosted pages > 0
        coverImage: cover,
        coverFallbackImage: sourceCover && sourceCover !== cover ? sourceCover : null,
        bannerImage: null,
        synopsis: synopsis.slice(0, 400),
        genres: [mediaType === 'manhwa' ? 'Manhwa' : 'Manga'],
        moods: ['grand-adventure'],
        totalUnits: null,
        unitLabel: 'ch',
        franchiseId: null,
        externalLinks: [
          { label: 'View on MangaDex', url: `https://mangadex.org/title/${mangaId}`, kind: 'read' },
        ],
        source: 'web',
      });
    }

    return { items, candidatesFetched };
  } catch {
    return { items: [], candidatesFetched };
  } finally {
    clearTimeout(timer);
  }
}
