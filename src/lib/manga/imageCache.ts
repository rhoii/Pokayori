export const READER_IMAGE_TIMEOUT_MS = 25_000;

export interface NetworkProfile {
  tier: 'fast' | 'medium' | 'slow';
  saveData: boolean;
  maxConcurrent: number;
  mangaAhead: number;
  mangaBehind: number;
  manhwaAhead: number;
  manhwaBehind: number;
  allowNextChapterPrefetch: boolean;
  preloadMarginPx: number;
}

interface NavigatorConnectionLike {
  effectiveType?: string;
  saveData?: boolean;
  downlink?: number;
}

export function getNetworkProfile(): NetworkProfile {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { connection?: NavigatorConnectionLike })
      : null;
  const conn = nav?.connection;
  const saveData = Boolean(conn?.saveData);
  const effectiveType = conn?.effectiveType;

  if (saveData || effectiveType === 'slow-2g' || effectiveType === '2g') {
    return {
      tier: 'slow',
      saveData,
      maxConcurrent: 2,
      mangaAhead: 2,
      mangaBehind: 1,
      manhwaAhead: 2,
      manhwaBehind: 1,
      allowNextChapterPrefetch: false,
      preloadMarginPx: 600,
    };
  }

  if (effectiveType === '3g' || (typeof conn?.downlink === 'number' && conn.downlink < 2.5)) {
    return {
      tier: 'medium',
      saveData: false,
      maxConcurrent: 4,
      mangaAhead: 4,
      mangaBehind: 2,
      manhwaAhead: 5,
      manhwaBehind: 2,
      allowNextChapterPrefetch: true,
      preloadMarginPx: 1200,
    };
  }

  return {
    tier: 'fast',
    saveData: false,
    maxConcurrent: typeof conn?.downlink === 'number' && conn.downlink >= 8 ? 6 : 4,
    mangaAhead: 5,
    mangaBehind: 2,
    manhwaAhead: 7,
    manhwaBehind: 2,
    allowNextChapterPrefetch: true,
    preloadMarginPx: 1600,
  };
}

export interface ReaderPerfMetrics {
  manifestResolutionMs: number | null;
  queueWaitMs: number | null;
  networkResponseMs: number | null;
  firstImageLoadMs: number | null;
  firstImageDecodeMs: number | null;
  cacheHits: number;
  cacheMisses: number;
  duplicatesPrevented: number;
  activeRequests: number;
  failedCount: number;
  cancelledCount: number;
  retryCount: number;
}

const perfMetrics: ReaderPerfMetrics = {
  manifestResolutionMs: null,
  queueWaitMs: null,
  networkResponseMs: null,
  firstImageLoadMs: null,
  firstImageDecodeMs: null,
  cacheHits: 0,
  cacheMisses: 0,
  duplicatesPrevented: 0,
  activeRequests: 0,
  failedCount: 0,
  cancelledCount: 0,
  retryCount: 0,
};

const IS_DEV = process.env.NODE_ENV === 'development';

export function recordPerfMetric(
  key: keyof Omit<
    ReaderPerfMetrics,
    | 'manifestResolutionMs'
    | 'queueWaitMs'
    | 'networkResponseMs'
    | 'firstImageLoadMs'
    | 'firstImageDecodeMs'
  >,
  delta = 1
): void {
  if (!IS_DEV) return;
  perfMetrics[key] = Math.max(0, perfMetrics[key] + delta);
}

export function setPerfTiming(
  key:
    | 'manifestResolutionMs'
    | 'queueWaitMs'
    | 'networkResponseMs'
    | 'firstImageLoadMs'
    | 'firstImageDecodeMs',
  ms: number
): void {
  if (!IS_DEV) return;
  perfMetrics[key] = Math.round(ms);
}

export function getReaderPerfSnapshot(): ReaderPerfMetrics {
  return { ...perfMetrics };
}

export interface ImageCacheKeyParts {
  provider: string;
  series: string;
  chapter: string;
  edition: string;
  page: number;
  quality: string;
}

export function buildImageCacheKey(parts: ImageCacheKeyParts): string {
  return `${parts.provider}::${parts.series}::${parts.chapter}::${parts.edition}::${parts.page}::${parts.quality}`;
}

interface CachedImageEntry {
  key: string;
  url: string;
  status: 'loading' | 'ready' | 'failed';
  width?: number;
  height?: number;
  expiresAt?: number;
  promise?: Promise<CachedImageResult>;
}

export interface CachedImageResult {
  ok: boolean;
  url: string;
  width?: number;
  height?: number;
  fromCache: boolean;
}

/**
 * Bounded LRU cache for preloaded & decoded reader page images.
 * Deduplicates concurrent requests, supports cancellation, and avoids
 * keeping unlimited decoded images in memory.
 */
export class ReaderImageCache {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, CachedImageEntry>();

  constructor(maxEntries = 48) {
    this.maxEntries = maxEntries;
  }

  private touch(key: string, entry: CachedImageEntry): void {
    this.entries.delete(key);
    this.entries.set(key, entry);
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }

  isExpired(entry: CachedImageEntry): boolean {
    return typeof entry.expiresAt === 'number' && Date.now() >= entry.expiresAt - 15_000;
  }

  getReady(key: string, expectedUrl: string): CachedImageEntry | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.url !== expectedUrl || this.isExpired(entry)) {
      this.entries.delete(key);
      return null;
    }
    if (entry.status !== 'ready') return null;
    this.touch(key, entry);
    return entry;
  }

  preload(params: {
    key: string;
    url: string;
    expiresAt?: number;
    decode?: boolean;
    priority?: 'high' | 'low';
    signal?: AbortSignal;
    onFirstDecodeMs?: (ms: number) => void;
  }): Promise<CachedImageResult> {
    const { key, url, expiresAt, decode = true, priority = 'low', signal, onFirstDecodeMs } = params;

    if (signal?.aborted) {
      return Promise.resolve({ ok: false, url, fromCache: false });
    }

    const existing = this.entries.get(key);
    if (existing && existing.url === url && !this.isExpired(existing)) {
      if (existing.status === 'ready') {
        this.touch(key, existing);
        recordPerfMetric('cacheHits', 1);
        return Promise.resolve({
          ok: true,
          url,
          width: existing.width,
          height: existing.height,
          fromCache: true,
        });
      }
      if (existing.status === 'loading' && existing.promise) {
        recordPerfMetric('duplicatesPrevented', 1);
        return existing.promise;
      }
    }

    if (typeof Image === 'undefined') {
      return Promise.resolve({ ok: false, url, fromCache: false });
    }

    recordPerfMetric('cacheMisses', 1);
    recordPerfMetric('activeRequests', 1);

    const entry: CachedImageEntry = {
      key,
      url,
      status: 'loading',
      expiresAt,
    };

    const promise = new Promise<CachedImageResult>((resolve) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      if ('fetchPriority' in img) {
        (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = priority;
      }
      img.decoding = 'async';

      let settled = false;
      const timeout = setTimeout(() => {
        img.onload = null;
        img.onerror = null;
        img.src = '';
        finish(false);
      }, READER_IMAGE_TIMEOUT_MS);
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        signal?.removeEventListener('abort', onAbort);
        recordPerfMetric('activeRequests', -1);

        if (ok) {
          entry.status = 'ready';
          entry.width = img.naturalWidth || undefined;
          entry.height = img.naturalHeight || undefined;
          entry.promise = undefined;
          this.touch(key, entry);
          resolve({
            ok: true,
            url,
            width: entry.width,
            height: entry.height,
            fromCache: false,
          });
        } else {
          if (this.entries.get(key) === entry) this.entries.delete(key);
          resolve({ ok: false, url, fromCache: false });
        }
      };

      const onAbort = () => {
        img.onload = null;
        img.onerror = null;
        img.src = '';
        recordPerfMetric('cancelledCount', 1);
        finish(false);
      };

      signal?.addEventListener('abort', onAbort, { once: true });

      img.onload = () => {
        if (signal?.aborted || img.naturalWidth === 0 || img.naturalHeight === 0) {
          finish(false);
          return;
        }
        if (decode && typeof img.decode === 'function') {
          const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
          img
            .decode()
            .then(() => {
              if (onFirstDecodeMs && typeof performance !== 'undefined') {
                onFirstDecodeMs(performance.now() - t0);
              }
              finish(true);
            })
            .catch(() => {
              // decode() can reject on some valid animated/exotic images even after onload; still usable
              finish(true);
            });
        } else {
          finish(true);
        }
      };

      img.onerror = () => {
        finish(false);
      };

      img.src = url;
    });

    entry.promise = promise;
    this.touch(key, entry);
    return promise;
  }

  pruneOutsideWindow(keepPrefixes: string[]): void {
    for (const [k, v] of this.entries.entries()) {
      if (v.status === 'loading') continue;
      if (!keepPrefixes.some((prefix) => k.startsWith(prefix))) {
        this.entries.delete(k);
      }
    }
  }

  invalidateUrl(url: string): void {
    for (const [k, v] of this.entries.entries()) {
      if (v.url === url) {
        this.entries.delete(k);
      }
    }
  }

  clear(): void {
    this.entries.clear();
  }
}

export const sharedReaderImageCache = new ReaderImageCache(48);

export interface PrefetchedChapterManifest {
  pages: string[];
  dataSaverPages?: string[];
  expiresAt?: number;
  fetchedAt: number;
}

class ChapterPrefetchCache {
  private readonly maxEntries = 6;
  private readonly cache = new Map<string, PrefetchedChapterManifest>();
  private readonly inFlight = new Map<string, Promise<PrefetchedChapterManifest | null>>();

  makeKey(providerId: string, chapterId: string): string {
    return `${providerId}::${chapterId}`;
  }

  get(providerId: string, chapterId: string): PrefetchedChapterManifest | null {
    const key = this.makeKey(providerId, chapterId);
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (typeof entry.expiresAt === 'number' && Date.now() >= entry.expiresAt - 15_000) {
      this.cache.delete(key);
      return null;
    }
    // Refresh LRU order
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry;
  }

  set(providerId: string, chapterId: string, manifest: PrefetchedChapterManifest): void {
    const key = this.makeKey(providerId, chapterId);
    this.cache.delete(key);
    this.cache.set(key, manifest);
    while (this.cache.size > this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
  }

  getInFlight(providerId: string, chapterId: string): Promise<PrefetchedChapterManifest | null> | null {
    return this.inFlight.get(this.makeKey(providerId, chapterId)) ?? null;
  }

  setInFlight(
    providerId: string,
    chapterId: string,
    promise: Promise<PrefetchedChapterManifest | null>
  ): void {
    const key = this.makeKey(providerId, chapterId);
    this.inFlight.set(key, promise);
    void promise.finally(() => {
      if (this.inFlight.get(key) === promise) {
        this.inFlight.delete(key);
      }
    });
  }
}

export const sharedChapterPrefetchCache = new ChapterPrefetchCache();
