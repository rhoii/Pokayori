import { describe, expect, it } from 'vitest';
import {
  buildImageCacheKey,
  getNetworkProfile,
  ReaderImageCache,
} from './imageCache';
import { selectNextPagesToLoad } from './imageQueue';

describe('imageCache & adaptive queue', () => {
  it('returns sensible fast defaults when navigator.connection is unavailable', () => {
    const profile = getNetworkProfile();
    expect(profile.maxConcurrent).toBeGreaterThanOrEqual(2);
    expect(profile.mangaAhead).toBeGreaterThanOrEqual(2);
    expect(profile.manhwaAhead).toBeGreaterThanOrEqual(2);
  });

  it('builds distinct cache keys for provider, series, chapter, edition, page, and quality', () => {
    const a = buildImageCacheKey({
      provider: 'Kagura',
      series: 's1',
      chapter: 'c1',
      edition: 'GroupA',
      page: 0,
      quality: 'original',
    });
    const b = buildImageCacheKey({
      provider: 'Kagura',
      series: 's1',
      chapter: 'c1',
      edition: 'GroupB',
      page: 0,
      quality: 'original',
    });
    expect(a).not.toBe(b);
  });

  it('evicts expired entries from ReaderImageCache', () => {
    const cache = new ReaderImageCache(4);
    expect(
      cache.isExpired({
        key: 'k1',
        url: 'https://example.org/1.jpg',
        status: 'ready',
        expiresAt: Date.now() - 1000,
      })
    ).toBe(true);
    expect(
      cache.isExpired({
        key: 'k2',
        url: 'https://example.org/2.jpg',
        status: 'ready',
        expiresAt: Date.now() + 600_000,
      })
    ).toBe(false);
  });

  it('cancels preloading immediately when AbortSignal is already aborted', async () => {
    const cache = new ReaderImageCache(4);
    const controller = new AbortController();
    controller.abort();
    const res = await cache.preload({
      key: 'k-abort',
      url: 'https://example.org/page.jpg',
      signal: controller.signal,
    });
    expect(res.ok).toBe(false);
  });

  it('prioritizes current, upcoming, retained previous, and scroll-direction pages', () => {
    const selected = selectNextPagesToLoad({
      totalPages: 20,
      currentPageIndex: 5,
      entries: {},
      requestedIndices: new Set([1, 10, 12]),
      maxConcurrent: 4,
      lookahead: 4,
      lookbehind: 2,
      scrollDirection: 1,
    });
    expect(selected).toEqual([5, 6, 7, 8]);

    const selectedReverse = selectNextPagesToLoad({
      totalPages: 20,
      currentPageIndex: 5,
      entries: {
        5: { status: 'loaded', attempt: 1, src: 'a', errorReason: null, startedAt: 0 },
        6: { status: 'loaded', attempt: 1, src: 'b', errorReason: null, startedAt: 0 },
        7: { status: 'loaded', attempt: 1, src: 'c', errorReason: null, startedAt: 0 },
        8: { status: 'loaded', attempt: 1, src: 'd', errorReason: null, startedAt: 0 },
        9: { status: 'loaded', attempt: 1, src: 'e', errorReason: null, startedAt: 0 },
      },
      requestedIndices: new Set([1, 12]),
      maxConcurrent: 4,
      lookahead: 4,
      lookbehind: 2,
      scrollDirection: -1,
    });
    // Retained behind pages (4, 3), then directional extra (1 before 12 when scrolling up)
    expect(selectedReverse).toEqual([4, 3, 1, 12]);
  });
});
