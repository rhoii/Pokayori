import { expect, it, vi } from 'vitest';
import { ChapterCatalogCache, isTransientChapterError } from './chapterCatalogCache';
import { getChapterPage, peekChapterPage } from './chapterCatalogClient';

it('shares cold work, reuses warm results, and retains stale data on transient errors', async () => {
  const cache = new ChapterCatalogCache<string[]>(100, 1000);
  const load = vi.fn(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
    return ['chapter'];
  });
  const start = performance.now();
  const [a, b] = await Promise.all([
    cache.get('story/source/en', load, v => !!v.length, isTransientChapterError),
    cache.get('story/source/en', load, v => !!v.length, isTransientChapterError),
  ]);
  const cold = performance.now() - start;
  const warmStart = performance.now();
  expect(await cache.get('story/source/en', load, v => !!v.length, isTransientChapterError)).toEqual(a);
  const warm = performance.now() - warmStart;
  expect(b).toEqual(a);
  expect(load).toHaveBeenCalledTimes(1);
  console.info('Simulated chapter cache cold/warm ms:', cold.toFixed(1), warm.toFixed(1));
  await new Promise(resolve => setTimeout(resolve, 110));
  expect(await cache.get('story/source/en', async () => { throw new TypeError('offline'); }, v => !!v.length, isTransientChapterError)).toEqual(a);
  await expect(cache.get('other', async () => { throw new Error('bad'); }, v => !!v.length, isTransientChapterError)).rejects.toThrow('bad');
});

it('deduplicates client requests and reuses successful pages', async () => {
  const fetchMock = vi.fn(async () => Response.json({ list: [{ id: 'a' }], more: false }));
  vi.stubGlobal('fetch', fetchMock);
  try {
    const signal = new AbortController().signal;
    const [a, b] = await Promise.all([getChapterPage('story=cache-test', signal), getChapterPage('story=cache-test', signal)]);
    expect(a).toEqual(b);
    expect(peekChapterPage('story=cache-test')).toEqual(a);
    await getChapterPage('story=cache-test', signal);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally { vi.unstubAllGlobals(); }
});

it('retries transient failures without caching errors as empty chapters', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ error: 'offline' }, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ list: [{ id: 'recovered' }], more: false }));
  vi.stubGlobal('fetch', fetchMock);
  try {
    const result = await getChapterPage('story=retry-test', new AbortController().signal);
    expect(result.list).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  } finally { vi.unstubAllGlobals(); }
});
