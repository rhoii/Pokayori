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

const REQUEST_TIMEOUT_MS = 9000;
const SAFE_KOMGA_ID = /^[A-Za-z0-9_-]{1,64}$/;

interface KomgaSeriesRaw {
  id: string;
  name: string;
  metadata?: {
    title?: string;
    summary?: string;
    status?: string;
    language?: string;
    alternateTitles?: { label?: string; title?: string }[];
  };
  booksMetadata?: {
    authors?: { name?: string; role?: string }[];
    releaseDate?: string | null;
  };
}

interface KomgaBookRaw {
  id: string;
  seriesId: string;
  name: string;
  number?: number;
  media?: {
    pagesCount?: number;
    status?: string;
  };
  metadata?: {
    title?: string;
    number?: string;
    releaseDate?: string | null;
  };
}

interface KomgaPageRaw {
  number: number;
  fileName: string;
  mediaType: string;
}

export function getKomgaConfig(): { baseUrl: string; apiKey: string } | null {
  const rawUrl = process.env.KOMGA_URL?.trim();
  const apiKey = process.env.KOMGA_API_KEY?.trim();
  if (!rawUrl || !apiKey) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return { baseUrl: parsed.origin + parsed.pathname.replace(/\/+$/, ''), apiKey };
  } catch {
    return null;
  }
}

export class KomgaProvider implements MangaChapterProvider {
  get info(): MangaProviderInfo {
    const cfg = getKomgaConfig();
    return {
      id: 'komga',
      displayName: 'Otose',
      sourceName: 'Komga',
      attributionUrl: cfg?.baseUrl || 'https://komga.org',
      enabled: Boolean(cfg),
      priority: 15,
      selfHosted: true,
      ...(cfg ? {} : { unavailableReason: 'Requires KOMGA_URL and KOMGA_API_KEY' }),
    };
  }

  private async fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
    const cfg = getKomgaConfig();
    if (!cfg) {
      throw new MangaProviderError(
        'NOT_FOUND',
        'Komga is not configured (set KOMGA_URL and KOMGA_API_KEY).',
        404
      );
    }

    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const combined = signal ? AbortSignal.any([timeout, signal]) : timeout;

    let res: Response;
    try {
      res = await fetch(`${cfg.baseUrl}${path}`, {
        headers: {
          'X-API-Key': cfg.apiKey,
          Accept: 'application/json',
        },
        signal: combined,
        cache: 'no-store',
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        if (signal?.aborted) throw err;
        throw new MangaProviderError('TIMEOUT', 'Komga server request timed out.', 504);
      }
      throw new MangaProviderError('UPSTREAM_ERROR', 'Could not reach Komga server.', 502);
    }

    if (res.status === 404) {
      throw new MangaProviderError('NOT_FOUND', 'Komga resource not found.', 404);
    }
    if (!res.ok) {
      throw new MangaProviderError('UPSTREAM_ERROR', `Komga returned HTTP ${res.status}.`, 502);
    }
    return (await res.json()) as T;
  }

  async matchSeries(
    query: SeriesMatchQuery,
    signal?: AbortSignal
  ): Promise<NormalizedMangaSeries | null> {
    const qs = new URLSearchParams({ search: query.title, size: '15' });
    const payload = await this.fetchJson<{ content?: KomgaSeriesRaw[] }>(
      `/api/v1/series?${qs.toString()}`,
      signal
    );

    const candidates: NormalizedMangaSeries[] = (payload.content ?? []).map((item) => {
      const title = item.metadata?.title?.trim() || item.name;
      const altTitles = (item.metadata?.alternateTitles ?? [])
        .map((a) => a.title?.trim())
        .filter((t): t is string => Boolean(t && t !== title));
      const releaseYear = item.booksMetadata?.releaseDate
        ? Number.parseInt(item.booksMetadata.releaseDate.slice(0, 4), 10)
        : null;
      const authors = (item.booksMetadata?.authors ?? [])
        .map((a) => a.name?.trim())
        .filter((n): n is string => Boolean(n));

      return {
        providerId: 'komga',
        seriesId: item.id,
        title,
        alternativeTitles: altTitles,
        originalLanguage: item.metadata?.language || null,
        coverImage: null,
        description: item.metadata?.summary || null,
        status: item.metadata?.status?.toLowerCase() || null,
        year: Number.isFinite(releaseYear) ? releaseYear : null,
        authors,
        artists: [],
        externalIds: {},
      };
    });

    return selectBestSeriesMatch(candidates, query);
  }

  async getChapters(
    series: NormalizedMangaSeries,
    options: { language?: string; offset?: number; limit?: number } = {},
    signal?: AbortSignal
  ): Promise<NormalizedChapterFeed> {
    if (!SAFE_KOMGA_ID.test(series.seriesId)) {
      throw new MangaProviderError('INVALID_REQUEST', 'Invalid Komga series ID.', 400);
    }
    const limit = Math.min(100, Math.max(1, options.limit ?? 100));
    const offset = Math.max(0, options.offset ?? 0);
    const pageIndex = Math.floor(offset / limit);

    const qs = new URLSearchParams({
      page: String(pageIndex),
      size: String(limit),
      sort: 'metadata.numberSort,asc',
    });

    const payload = await this.fetchJson<{
      content?: KomgaBookRaw[];
      totalElements?: number;
    }>(`/api/v1/series/${encodeURIComponent(series.seriesId)}/books?${qs.toString()}`, signal);

    const mapped: NormalizedChapter[] = (payload.content ?? [])
      .filter((b) => (b.media?.pagesCount ?? 0) > 0)
      .map((book) => {
        const chStr = book.metadata?.number?.trim() || (book.number !== undefined ? String(book.number) : null);
        return {
          id: book.id,
          providerId: 'komga',
          seriesId: series.seriesId,
          chapter: chStr,
          chapterNumber: parseChapterNumber(chStr),
          title: book.metadata?.title?.trim() || book.name || null,
          volume: null,
          language: options.language || 'en',
          scanlationGroup: 'Personal Komga Library',
          scanlationGroupUrl: null,
          pageCount: book.media?.pagesCount ?? 0,
          publishAt: book.metadata?.releaseDate ?? null,
          externalUrl: null,
          label: '',
        };
      });

    const chapters = sortAndFormatChapters(mapped);
    const total = typeof payload.totalElements === 'number' ? payload.totalElements : chapters.length;

    return {
      provider: this.info,
      series,
      chapters,
      total,
      offset,
      more: offset + limit < total,
    };
  }

  async getChapterPages(chapterId: string, signal?: AbortSignal): Promise<NormalizedChapterPages> {
    if (!SAFE_KOMGA_ID.test(chapterId)) {
      throw new MangaProviderError('INVALID_REQUEST', 'Invalid Komga book ID.', 400);
    }

    const pagesRaw = await this.fetchJson<KomgaPageRaw[]>(
      `/api/v1/books/${encodeURIComponent(chapterId)}/pages`,
      signal
    );

    const pages = (Array.isArray(pagesRaw) ? pagesRaw : [])
      .filter((p) => Number.isInteger(p.number) && p.number >= 1)
      .sort((a, b) => a.number - b.number)
      .map(
        (p) =>
          `/api/chapters/komga-page?bookId=${encodeURIComponent(chapterId)}&page=${p.number}`
      );

    if (!pages.length) {
      throw new MangaProviderError('NO_PAGES', 'No pages found for this Komga book.', 404);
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
