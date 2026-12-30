import * as cheerio from 'cheerio';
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

const BASE_URL = 'https://mangakatana.com';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const REQUEST_TIMEOUT_MS = 9000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 150;
const SAFE_SLUG = /^[A-Za-z0-9._-]{1,140}$/;

function isEnabled(): boolean {
  return process.env.MANGAKATANA_ENABLED !== 'false';
}

function toAbsoluteUrl(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/\\\//g, '/')
    .replace(/&amp;/gi, '&');
  if (!trimmed || /^data:/i.test(trimmed) || /^javascript:/i.test(trimmed)) return null;
  if (/(?:^|\/)(?:loading|blank|placeholder|spacer)\.(?:gif|png|jpe?g|webp)(?:$|\?)/i.test(trimmed)) {
    return null;
  }
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('http://')) return trimmed.replace(/^http:\/\//, 'https://');
  if (trimmed.startsWith('/')) return `${BASE_URL}${trimmed}`;
  return `${BASE_URL}/${trimmed}`;
}

function extractSeriesId(rawUrl: string): string | null {
  const clean = rawUrl.split('?')[0].split('#')[0].replace(/\/+$/, '');
  const idx = clean.indexOf('/manga/');
  if (idx === -1) return null;
  const slug = clean.slice(idx + '/manga/'.length).split('/')[0];
  return SAFE_SLUG.test(slug) ? slug : null;
}

function extractChapterVolumeFromSlug(slug: string): string | null {
  const m = slug.match(/-v(\d+(?:\.\d+)?)$/i);
  return m?.[1] ?? null;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function parseMangaKatanaDate(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const monDayYear = /^([A-Za-z]{3})-(\d{1,2})-(\d{4})$/.exec(text);
  if (monDayYear) {
    const month = MONTHS[monDayYear[1].toLowerCase()];
    const day = Number(monDayYear[2]);
    const year = Number(monDayYear[3]);
    if (month !== undefined && day >= 1 && day <= 31 && year >= 1970) {
      return new Date(Date.UTC(year, month, day, 12, 0, 0)).toISOString();
    }
  }
  const lower = text.toLowerCase();
  const now = Date.now();
  if (lower === 'today' || lower === 'just now') return new Date(now).toISOString();
  if (lower === 'yesterday') return new Date(now - 86_400_000).toISOString();
  const rel = /^(\d+)\s+(min|minute|hour|day|week|month|year)s?\s+ago$/i.exec(lower);
  if (rel) {
    const amount = Number(rel[1]);
    const unit = rel[2];
    const mult =
      unit.startsWith('min') ? 60_000
      : unit === 'hour' ? 3_600_000
      : unit === 'day' ? 86_400_000
      : unit === 'week' ? 7 * 86_400_000
      : unit === 'month' ? 30 * 86_400_000
      : 365 * 86_400_000;
    return new Date(now - amount * mult).toISOString();
  }
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function extractChapterNumberFromText(slug: string, titleText: string): string | null {
  const fromSlug = slug.match(/^c(\d+(?:\.\d+)?)/i)?.[1];
  if (fromSlug) return fromSlug;
  const fromTitle = titleText.match(/(?:chapter|ch\.?)\s*(\d+(?:\.\d+)?)/i)?.[1];
  return fromTitle ?? null;
}

/**
 * Extracts MangaKatana chapter image mirror arrays in priority order
 * (`thzq` -> `ytaw` -> `htnc`), preserving a distinct secondary mirror
 * when available for automatic per-page failover.
 */
export function extractMangaKatanaPageMirrors(html: string): {
  primary: string[];
  mirror: string[];
} {
  const varNames = ['thzq', 'ytaw', 'htnc'] as const;
  const extracted: string[][] = [];

  for (const name of varNames) {
    const match = html.match(new RegExp(`(?:var|let|const)\\s+${name}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*;?`, 'm'));
    if (!match?.[1]) continue;
    const urls: string[] = [];
    const urlRegex = /['"]([^'"]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = urlRegex.exec(match[1])) !== null) {
      const abs = toAbsoluteUrl(m[1]);
      if (abs && /^https:\/\//i.test(abs)) {
        urls.push(abs);
      }
    }
    if (urls.length > 0) extracted.push(urls);
  }

  if (extracted.length > 0) {
    const primary = extracted[0];
    const mirror =
      extracted
        .slice(1)
        .find(
          (candidate) =>
            candidate.length === primary.length &&
            candidate.some((u, idx) => u !== primary[idx])
        ) ?? primary;
    return { primary, mirror };
  }

  const $ = cheerio.load(html);
  const imgs: string[] = [];
  $('#imgs img').each((_, el) => {
    const src = $(el).attr('data-src') || $(el).attr('src') || '';
    const abs = toAbsoluteUrl(src);
    if (abs) imgs.push(abs);
  });
  return { primary: imgs, mirror: imgs };
}

export function extractMangaKatanaPageUrls(html: string): string[] {
  return extractMangaKatanaPageMirrors(html).primary;
}

export class MangaKatanaProvider implements MangaChapterProvider {
  private readonly seriesCache = new Map<string, { value: NormalizedMangaSeries | null; exp: number }>();
  private readonly feedCache = new Map<string, { value: NormalizedChapterFeed; exp: number }>();
  private readonly inFlight = new Map<string, Promise<string>>();
  private searchQueue: Promise<void> = Promise.resolve();
  private lastSearchAt = 0;

  private async waitForSearchSlot(): Promise<void> {
    const prev = this.searchQueue;
    let release!: () => void;
    this.searchQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      const waitMs = Math.max(0, 1200 - (Date.now() - this.lastSearchAt));
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      this.lastSearchAt = Date.now();
    } finally {
      release();
    }
  }

  get info(): MangaProviderInfo {
    const enabled = isEnabled();
    return {
      id: 'mangakatana',
      displayName: 'Kagura',
      sourceName: 'MangaKatana',
      attributionUrl: BASE_URL,
      enabled,
      priority: 1,
      ...(enabled ? {} : { unavailableReason: 'Disabled via MANGAKATANA_ENABLED=false' }),
    };
  }

  private async fetchHtml(url: string, signal?: AbortSignal): Promise<string> {
    const existing = this.inFlight.get(url);
    if (existing) return existing;

    const task = (async () => {
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const combined = signal ? AbortSignal.any([timeout, signal]) : timeout;

      let res: Response;
      try {
        res = await fetch(url, {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
          },
          signal: combined,
          cache: 'no-store',
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          if (signal?.aborted) throw err;
          throw new MangaProviderError('TIMEOUT', 'MangaKatana request timed out.', 504);
        }
        throw new MangaProviderError('UPSTREAM_ERROR', 'Could not reach MangaKatana.', 502);
      }

      if (res.status === 404) {
        throw new MangaProviderError('NOT_FOUND', 'MangaKatana page not found.', 404);
      }
      if (res.status === 429) {
        const seconds = Math.max(1, Number(res.headers.get('Retry-After')) || 5);
        throw new MangaProviderError('RATE_LIMITED', 'MangaKatana is rate limiting requests.', 429, seconds);
      }
      if (!res.ok) {
        throw new MangaProviderError('UPSTREAM_ERROR', `MangaKatana returned HTTP ${res.status}.`, 502);
      }
      return await res.text();
    })();

    this.inFlight.set(url, task);
    try {
      return await task;
    } finally {
      this.inFlight.delete(url);
    }
  }

  async matchSeries(
    query: SeriesMatchQuery,
    signal?: AbortSignal
  ): Promise<NormalizedMangaSeries | null> {
    const cacheKey = `${query.title.toLowerCase()}::${query.mediaType ?? ''}`;
    const hit = this.seriesCache.get(cacheKey);
    if (hit && hit.exp > Date.now()) return hit.value;

    const colonPrefix = query.title.split(/[:–—]/)[0]?.trim() || '';
    const terms = [
      ...new Set(
        [
          query.title,
          colonPrefix.length >= 4 && colonPrefix !== query.title ? colonPrefix : '',
          ...(query.alternativeTitles ?? []),
        ]
          .map((t) => t.trim())
          .filter((t) => t.length > 0 && /[A-Za-z0-9]/.test(t))
      ),
    ].slice(0, 3);
    const candidates = new Map<string, NormalizedMangaSeries>();
    let sawNonEmptyHtml = false;

    for (const term of terms) {
      let html = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        await this.waitForSearchSlot();
        html = await this.fetchHtml(
          `${BASE_URL}/?search=${encodeURIComponent(term)}&search_by=book_name`,
          signal
        );
        if (html.trim().length > 0) break;
        if (attempt === 0) await new Promise((r) => setTimeout(r, 1300));
      }
      if (!html.trim()) continue;
      sawNonEmptyHtml = true;

      const $ = cheerio.load(html);

      // Direct redirect to single series page
      const canonical = $('link[rel="canonical"]').attr('href') || $('meta[property="og:url"]').attr('content') || '';
      const directId = extractSeriesId(canonical);
      const headingTitle = $('h1.heading').text().trim();
      if (directId && headingTitle) {
        const altNames = $('.alt_name')
          .text()
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean);
        candidates.set(directId, {
          providerId: 'mangakatana',
          seriesId: directId,
          title: headingTitle,
          alternativeTitles: altNames,
          originalLanguage: null,
          coverImage: toAbsoluteUrl($('meta[property="og:image"]').attr('content') || ''),
          description: $('.summary > p').text().trim() || null,
          status: $('.value.status').text().trim().toLowerCase() || null,
          year: null,
          authors: $('.author').text().trim() ? [$('.author').text().trim()] : [],
          artists: [],
          externalIds: {},
        });
      } else {
        $('#book_list .item, .item').each((_, el) => {
          const $el = $(el);
          const linkEl = $el.find('.title a').first();
          const title = linkEl.text().trim();
          const href = linkEl.attr('href') || '';
          const sid = extractSeriesId(href);
          if (!sid || !title || candidates.has(sid)) return;
          const thumb = $el.find('.wrap_img img').attr('data-src') || $el.find('.wrap_img img').attr('src') || '';
          candidates.set(sid, {
            providerId: 'mangakatana',
            seriesId: sid,
            title,
            alternativeTitles: [],
            originalLanguage: null,
            coverImage: toAbsoluteUrl(thumb),
            description: null,
            status: null,
            year: null,
            authors: [],
            artists: [],
            externalIds: {},
          });
        });
      }

      // Only stop early if we already have an exact, non-spinoff title match
      const earlyExact = selectBestSeriesMatch([...candidates.values()], query, 130);
      if (earlyExact) {
        this.seriesCache.set(cacheKey, { value: earlyExact, exp: Date.now() + CACHE_TTL_MS });
        return earlyExact;
      }
    }

    // If no exact match yet (e.g. MangaKatana lists romaji title like "Sousou no Frieren" while
    // search card omits .alt_name), enrich up to 3 token-overlapping candidates from their detail page
    let best = selectBestSeriesMatch([...candidates.values()], query);
    if (!best) {
      const queryTokens = query.title
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4);
      const tokenHits = [...candidates.values()]
        .filter((c) => {
          const lower = c.title.toLowerCase();
          return (
            c.alternativeTitles.length === 0 &&
            queryTokens.some((tok) => lower.includes(tok))
          );
        })
        .slice(0, 3);

      for (const cand of tokenHits) {
        try {
          const detailHtml = await this.fetchHtml(`${BASE_URL}/manga/${cand.seriesId}`, signal);
          const $d = cheerio.load(detailHtml);
          const altNames = $d('.alt_name')
            .text()
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean);
          const authorText = $d('.author').text().trim();
          candidates.set(cand.seriesId, {
            ...cand,
            alternativeTitles: altNames,
            authors: authorText ? [authorText] : cand.authors,
            description: $d('.summary > p').text().trim() || cand.description,
            status: $d('.value.status').text().trim().toLowerCase() || cand.status,
          });
        } catch {
          // Ignore enrichment failure for individual candidate
        }
      }
      best = selectBestSeriesMatch([...candidates.values()], query);
    }

    if (sawNonEmptyHtml) {
      if (this.seriesCache.size >= CACHE_MAX) {
        const oldest = this.seriesCache.keys().next().value;
        if (oldest) this.seriesCache.delete(oldest);
      }
      this.seriesCache.set(cacheKey, { value: best, exp: Date.now() + CACHE_TTL_MS });
    }
    return best;
  }

  async getChapters(
    series: NormalizedMangaSeries,
    options: { language?: string; offset?: number; limit?: number } = {},
    signal?: AbortSignal
  ): Promise<NormalizedChapterFeed> {
    if (!SAFE_SLUG.test(series.seriesId)) {
      throw new MangaProviderError('INVALID_REQUEST', 'Invalid MangaKatana series ID.', 400);
    }

    const limit = Math.min(100, Math.max(1, options.limit ?? 100));
    const offset = Math.max(0, options.offset ?? 0);
    const cacheKey = series.seriesId;
    const pageOf = (feed: NormalizedChapterFeed): NormalizedChapterFeed => ({
      ...feed, chapters: feed.chapters.slice(offset, offset + limit), offset,
      more: offset + limit < feed.total,
    });
    const hit = this.feedCache.get(cacheKey);
    if (hit && hit.exp > Date.now()) return pageOf(hit.value);

    const html = await this.fetchHtml(`${BASE_URL}/manga/${series.seriesId}`, signal);
    const $ = cheerio.load(html);
    const rawChapters: NormalizedChapter[] = [];

    $('tr .chapter a, .chapters table tr td.chapter a').each((_, el) => {
      const $a = $(el);
      const href = ($a.attr('href') || '').trim();
      const rawTitle = $a.text().trim();
      const cleanHref = href.split('?')[0].split('#')[0].replace(/\/+$/, '');
      const slug = cleanHref.split('/').pop() || '';
      if (!slug || !SAFE_SLUG.test(slug) || !rawTitle) return;

      const chStr = extractChapterNumberFromText(slug, rawTitle);
      const volStr = extractChapterVolumeFromSlug(slug);
      const cleanTitle = rawTitle.replace(/^(?:chapter|ch\.?)\s*\d+(?:\.\d+)?\s*[:\-–—]?\s*/i, '').trim() || null;
      const dateText = $a.closest('tr').find('.update_time').first().text().trim();
      const publishAt = parseMangaKatanaDate(dateText);

      rawChapters.push({
        id: `${series.seriesId}:${slug}`,
        providerId: 'mangakatana',
        seriesId: series.seriesId,
        chapter: chStr,
        chapterNumber: parseChapterNumber(chStr),
        title: cleanTitle,
        volume: volStr,
        language: 'en',
        scanlationGroup: 'MangaKatana',
        scanlationGroupUrl: null,
        pageCount: 0,
        publishAt,
        externalUrl: null,
        label: '',
      });
    });

    const sortedAll = sortAndFormatChapters(rawChapters);
    const feed: NormalizedChapterFeed = {
      provider: this.info,
      series,
      chapters: sortedAll,
      total: sortedAll.length,
      offset: 0,
      more: false,
    };

    if (this.feedCache.size >= CACHE_MAX) {
      const oldest = this.feedCache.keys().next().value;
      if (oldest) this.feedCache.delete(oldest);
    }
    if (sortedAll.length) this.feedCache.set(cacheKey, { value: feed, exp: Date.now() + CACHE_TTL_MS });
    return pageOf(feed);
  }

  async getChapterPages(chapterId: string, signal?: AbortSignal): Promise<NormalizedChapterPages> {
    const sep = chapterId.indexOf(':');
    if (sep <= 0 || sep === chapterId.length - 1) {
      throw new MangaProviderError('INVALID_REQUEST', 'Invalid MangaKatana chapter ID.', 400);
    }
    const seriesId = chapterId.slice(0, sep);
    const chapterSlug = chapterId.slice(sep + 1);
    if (!SAFE_SLUG.test(seriesId) || !SAFE_SLUG.test(chapterSlug)) {
      throw new MangaProviderError('INVALID_REQUEST', 'Invalid MangaKatana chapter ID.', 400);
    }

    const html = await this.fetchHtml(`${BASE_URL}/manga/${seriesId}/${chapterSlug}`, signal);
    const { primary: pages, mirror: mirrorPages } = extractMangaKatanaPageMirrors(html);
    if (!pages.length) {
      throw new MangaProviderError('NO_PAGES', 'No pages found for this MangaKatana chapter.', 404);
    }

    return {
      provider: this.info,
      chapterId,
      pages,
      dataSaverPages: mirrorPages,
      pageCount: pages.length,
      expiresAt: Date.now() + 30 * 60 * 1000,
    };
  }
}
