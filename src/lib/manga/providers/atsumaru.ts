import { parseChapterNumber, sortAndFormatChapters } from '../chapters';
import { selectBestSeriesMatch } from '../matcher';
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

const ATSUMARU_API_BASE = 'https://atsu.moe/api';
const ATSUMARU_CDN_BASE = 'https://cdn.atsu.moe';
const ATSUMARU_USER_AGENT = 'Pokayori/1.0 (+https://atsu.moe)';
const REQUEST_TIMEOUT_MS = 9000;
const METADATA_CACHE_TTL_MS = 10 * 60 * 1000;
const METADATA_CACHE_MAX = 200;

const SAFE_ID_PART = /^[A-Za-z0-9_-]{1,64}$/;

export const TAMA_PROVIDER_INFO: MangaProviderInfo = {
  id: 'atsumaru',
  displayName: 'Tama',
  sourceName: 'Atsumaru',
  attributionUrl: 'https://atsu.moe',
  enabled: process.env.ATSUMARU_ENABLED === 'true',
  priority: 10,
  ...(process.env.ATSUMARU_ENABLED === 'true'
    ? {}
    : { unavailableReason: 'cdn.atsu.moe blocks cross-site browser image requests (HTTP 403)' }),
};

interface AtsumaruSearchDoc {
  id?: string;
  title?: string | null;
  englishTitle?: string | null;
  otherNames?: string[] | null;
  synopsis?: string | null;
  poster?: string | null;
  posterMedium?: string | null;
  medium?: string | null;
  type?: string | null;
  status?: string | null;
  authors?: string[] | null;
  year?: number | null;
  releaseYear?: number | null;
}

interface AtsumaruMangaPage {
  id?: string;
  title?: string | null;
  englishTitle?: string | null;
  otherNames?: string[] | null;
  synopsis?: string | null;
  status?: string | null;
  type?: string | null;
  authors?: Array<{ name?: string | null }> | null;
  scanlators?: Array<{ id?: string; name?: string | null }> | null;
}

interface AtsumaruChapterRaw {
  id?: string;
  number?: number | string | null;
  title?: string | null;
  pageCount?: number | null;
  createdAt?: number | null;
  scanlationMangaId?: string | null;
}

interface AtsumaruReadPageRaw {
  image?: string | null;
  number?: number | null;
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
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  clear(): void {
    this.store.clear();
  }
}

function mapOriginLanguage(type: string | null | undefined): string | null {
  const lower = (type ?? '').trim().toLowerCase();
  if (lower === 'manhwa' || lower === 'manwha') return 'ko';
  if (lower === 'manga') return 'ja';
  if (lower === 'manhua') return 'zh';
  return null;
}

function buildCdnUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('/')) return `${ATSUMARU_CDN_BASE}${trimmed}`;
  return `${ATSUMARU_CDN_BASE}/${trimmed}`;
}

export class AtsumaruProvider implements MangaChapterProvider {
  readonly info = TAMA_PROVIDER_INFO;

  private readonly seriesCache = new BoundedCache<NormalizedMangaSeries | null>(METADATA_CACHE_MAX);
  private readonly feedCache = new BoundedCache<NormalizedChapterFeed>(METADATA_CACHE_MAX);
  private readonly scanlatorCache = new BoundedCache<Map<string, string>>(METADATA_CACHE_MAX);
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private rateLimitedUntil = 0;

  clearCaches(): void {
    this.seriesCache.clear();
    this.feedCache.clear();
    this.scanlatorCache.clear();
    this.inFlight.clear();
    this.rateLimitedUntil = 0;
  }

  private async fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
    const now = Date.now();
    if (this.rateLimitedUntil > now) {
      const waitSec = Math.max(1, Math.ceil((this.rateLimitedUntil - now) / 1000));
      throw new MangaProviderError(
        'RATE_LIMITED',
        `Atsumaru rate limit active. Please retry in ${waitSec}s.`,
        429,
        waitSec
      );
    }

    const existing = this.inFlight.get(path) as Promise<T> | undefined;
    if (existing) return existing;

    const task = (async () => {
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const combined = signal ? AbortSignal.any([timeout, signal]) : timeout;

      let res: Response;
      try {
        res = await fetch(`${ATSUMARU_API_BASE}/${path}`, {
          headers: {
            'User-Agent': ATSUMARU_USER_AGENT,
            Accept: 'application/json',
          },
          signal: combined,
          cache: 'no-store',
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          if (signal?.aborted) throw err;
          throw new MangaProviderError('TIMEOUT', 'Atsumaru request timed out.', 504);
        }
        throw new MangaProviderError('UPSTREAM_ERROR', 'Could not reach Atsumaru.', 502);
      }

      if (res.status === 429) {
        const retrySec = 5;
        this.rateLimitedUntil = Date.now() + retrySec * 1000;
        throw new MangaProviderError(
          'RATE_LIMITED',
          `Atsumaru rate limited requests. Try again in ${retrySec}s.`,
          429,
          retrySec
        );
      }

      if (res.status === 404) {
        throw new MangaProviderError('NOT_FOUND', 'Requested Atsumaru resource was not found.', 404);
      }

      if (!res.ok) {
        throw new MangaProviderError(
          'UPSTREAM_ERROR',
          `Atsumaru returned HTTP ${res.status}.`,
          502
        );
      }

      return (await res.json()) as T;
    })();

    this.inFlight.set(path, task);
    try {
      return await task;
    } finally {
      this.inFlight.delete(path);
    }
  }

  private async getScanlators(mangaId: string, signal?: AbortSignal): Promise<Map<string, string>> {
    const cached = this.scanlatorCache.get(mangaId);
    if (cached) return cached;

    try {
      const data = await this.fetchJson<{ mangaPage?: AtsumaruMangaPage | null }>(
        `manga/page?id=${encodeURIComponent(mangaId)}`,
        signal
      );
      const map = new Map<string, string>();
      for (const s of data.mangaPage?.scanlators ?? []) {
        if (s.id && s.name) map.set(s.id, s.name.trim());
      }
      this.scanlatorCache.set(mangaId, map, METADATA_CACHE_TTL_MS);
      return map;
    } catch {
      return new Map();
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
      y: query.year ?? '',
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

    const seen = new Map<string, NormalizedMangaSeries>();

    for (const term of searchTerms) {
      const qs = new URLSearchParams({
        q: term,
        query_by: 'title,englishTitle,otherNames',
        per_page: '12',
        filter_by: 'medium:=Comic',
      });

      const payload = await this.fetchJson<{ hits?: Array<{ document?: AtsumaruSearchDoc }> }>(
        `search/manga?${qs.toString()}`,
        signal
      );

      for (const hit of payload.hits ?? []) {
        const doc = hit.document;
        if (!doc?.id || !doc.title || seen.has(doc.id)) continue;
        const altTitles = [
          ...(Array.isArray(doc.otherNames) ? doc.otherNames : []),
          ...(doc.englishTitle && doc.englishTitle !== doc.title ? [doc.englishTitle] : []),
        ].filter((t): t is string => typeof t === 'string' && t.trim().length > 0);

        seen.set(doc.id, {
          providerId: 'atsumaru',
          seriesId: doc.id,
          title: doc.title,
          alternativeTitles: [...new Set(altTitles)],
          originalLanguage: mapOriginLanguage(doc.type),
          coverImage: buildCdnUrl(doc.posterMedium || doc.poster),
          description: doc.synopsis ?? null,
          status: doc.status?.toLowerCase() ?? null,
          year: doc.releaseYear ?? doc.year ?? null,
          authors: (doc.authors ?? []).filter((a): a is string => Boolean(a)),
          artists: [],
          externalIds: {},
        });
      }

      const interim = selectBestSeriesMatch([...seen.values()], query, 120);
      if (interim) {
        this.seriesCache.set(cacheKey, interim, METADATA_CACHE_TTL_MS);
        return interim;
      }
    }

    const best = selectBestSeriesMatch([...seen.values()], query);
    this.seriesCache.set(cacheKey, best, METADATA_CACHE_TTL_MS);
    return best;
  }

  async getChapters(
    series: NormalizedMangaSeries,
    options: { language?: string; offset?: number; limit?: number } = {},
    signal?: AbortSignal
  ): Promise<NormalizedChapterFeed> {
    if (!SAFE_ID_PART.test(series.seriesId)) {
      throw new MangaProviderError('INVALID_REQUEST', 'Invalid Atsumaru series ID.', 400);
    }

    const limit = Math.min(100, Math.max(1, options.limit ?? 100));
    const offset = Math.max(0, options.offset ?? 0);
    const cacheKey = series.seriesId;
    const pageOf = (feed: NormalizedChapterFeed): NormalizedChapterFeed => ({
      ...feed, chapters: feed.chapters.slice(offset, offset + limit), offset,
      more: offset + limit < feed.total,
    });
    const cached = this.feedCache.get(cacheKey);
    if (cached) return pageOf(cached);

    const [rawFeed, scanlators] = await Promise.all([
      this.fetchJson<{ chapters?: AtsumaruChapterRaw[] }>(
        `manga/allChapters?mangaId=${encodeURIComponent(series.seriesId)}`,
        signal
      ),
      this.getScanlators(series.seriesId, signal),
    ]);

    const mapped: NormalizedChapter[] = (rawFeed.chapters ?? [])
      .filter((ch) => ch.id && SAFE_ID_PART.test(ch.id))
      .map((ch) => {
        const chStr =
          ch.number !== null && ch.number !== undefined && String(ch.number).trim() !== ''
            ? String(ch.number).trim()
            : null;
        const groupName =
          (ch.scanlationMangaId ? scanlators.get(ch.scanlationMangaId) : null) ??
          (scanlators.size === 1 ? [...scanlators.values()][0] : null);
        const rawTitle = ch.title?.trim() || null;
        // Avoid redundant "# 95" or "Chapter 95" titles when they duplicate the chapter number
        const cleanTitle =
          rawTitle && chStr && new RegExp(`^(?:#|ch\\.?|chapter)\\s*${chStr}$`, 'i').test(rawTitle)
            ? null
            : rawTitle;

        return {
          id: `${series.seriesId}:${ch.id}`,
          providerId: 'atsumaru',
          seriesId: series.seriesId,
          chapter: chStr,
          chapterNumber: parseChapterNumber(chStr),
          title: cleanTitle,
          volume: null,
          language: 'en',
          scanlationGroup: groupName,
          scanlationGroupUrl: null,
          pageCount: typeof ch.pageCount === 'number' && ch.pageCount > 0 ? ch.pageCount : 0,
          publishAt: ch.createdAt ? new Date(ch.createdAt).toISOString() : null,
          externalUrl: null,
          label: '',
        };
      });

    const sortedAll = sortAndFormatChapters(mapped);
    const total = sortedAll.length;

    const feed: NormalizedChapterFeed = {
      provider: this.info,
      series,
      chapters: sortedAll,
      total,
      offset: 0,
      more: false,
    };

    if (total) this.feedCache.set(cacheKey, feed, METADATA_CACHE_TTL_MS);
    return pageOf(feed);
  }

  async getChapterPages(chapterId: string, signal?: AbortSignal): Promise<NormalizedChapterPages> {
    const sep = chapterId.indexOf(':');
    if (sep <= 0 || sep === chapterId.length - 1) {
      throw new MangaProviderError('INVALID_REQUEST', 'Invalid Atsumaru chapter ID.', 400);
    }
    const mangaId = chapterId.slice(0, sep);
    const chId = chapterId.slice(sep + 1);
    if (!SAFE_ID_PART.test(mangaId) || !SAFE_ID_PART.test(chId)) {
      throw new MangaProviderError('INVALID_REQUEST', 'Invalid Atsumaru chapter ID.', 400);
    }

    const data = await this.fetchJson<{
      readChapter?: { pages?: AtsumaruReadPageRaw[] } | null;
    }>(
      `read/chapter?mangaId=${encodeURIComponent(mangaId)}&chapterId=${encodeURIComponent(chId)}`,
      signal
    );

    const pages = (data.readChapter?.pages ?? [])
      .filter((p) => typeof p.image === 'string' && p.image.trim().length > 0)
      .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
      .map((p) => buildCdnUrl(p.image))
      .filter((u): u is string => Boolean(u));

    if (!pages.length) {
      throw new MangaProviderError('NO_PAGES', 'No pages were returned for this Atsumaru chapter.', 404);
    }

    return {
      provider: this.info,
      chapterId,
      pages,
      dataSaverPages: pages,
      pageCount: pages.length,
      expiresAt: Date.now() + 60 * 60 * 1000,
    };
  }
}
