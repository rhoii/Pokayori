import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRecentMangaDexChapters } from './mangadex';

afterEach(() => vi.unstubAllGlobals());

describe('recent manga cover metadata', () => {
  it('prefers the cover of the explicitly linked AniList work', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const data = url.includes('/chapter?')
        ? [{ attributes: { pages: 10, chapter: '1', readableAt: '2025-01-01' },
          relationships: [{ id: 'series-id', type: 'manga', attributes: { originalLanguage: 'ko' } }] }]
        : url.includes('/manga?')
          ? [{ id: 'series-id', attributes: { title: { en: 'Example' }, links: { al: '123' } },
            relationships: [{ type: 'cover_art', attributes: { fileName: 'cover.jpg' } }] }]
          : null;
      return { ok: true, json: async () => data
        ? { data }
        : { data: { Page: { media: [{ id: 123, type: 'MANGA',
          coverImage: { extraLarge: 'https://s4.anilist.co/verified.jpg' } }] } } } };
    });
    vi.stubGlobal('fetch', fetchMock);
    const { items } = await fetchRecentMangaDexChapters('ko', 1);
    expect(items[0].coverImage).toBe('https://s4.anilist.co/verified.jpg');
    expect(items[0].id).toBe('anilist-manhwa-123');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
