import { afterEach, expect, it, vi } from 'vitest';
import { fetchAniListCatalog } from './aniListCatalogFetch';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('retries a transient catalog failure once', async () => {
  vi.useFakeTimers();
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: false, status: 503, headers: new Headers() })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { Page: {} } }) });
  vi.stubGlobal('fetch', fetchMock);
  const result = fetchAniListCatalog('{"query":"test"}');
  await vi.runAllTimersAsync();
  await expect(result).resolves.toEqual({ data: { Page: {} } });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('does not retry permanent errors or long rate limits', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: false, status: 400, headers: new Headers() })
    .mockResolvedValueOnce({ ok: false, status: 429, headers: new Headers({ 'retry-after': '60' }) });
  vi.stubGlobal('fetch', fetchMock);
  await expect(fetchAniListCatalog('test')).rejects.toThrow('HTTP 400');
  await expect(fetchAniListCatalog('test')).rejects.toThrow('HTTP 429');
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
