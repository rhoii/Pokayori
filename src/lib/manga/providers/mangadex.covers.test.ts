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
  it('recovers an unlinked cover from an exact matching work without changing the source ID', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (url.includes('/chapter?')) return { ok: true, json: async () => ({ data: [{
        attributes: { pages: 10, chapter: '2', readableAt: '2025-01-01' },
        relationships: [{ id: '12345678-1234-1234-1234-123456789abc', type: 'manga', attributes: { originalLanguage: 'ko' } }],
      }] }) };
      if (url.includes('/manga?')) return { ok: true, json: async () => ({ data: [{
        id: '12345678-1234-1234-1234-123456789abc', attributes: { title: { en: 'Unique Story' } },
        relationships: [{ type: 'cover_art', attributes: { fileName: 'cover.png' } }],
      }] }) };
      const body = JSON.parse(String(options?.body));
      expect(body.variables.q0).toBe('Unique Story');
      return { ok: true, json: async () => ({ data: { m0: { media: [{
        id: 456, type: 'MANGA', countryOfOrigin: 'KR', title: { english: 'Unique Story' },
        coverImage: { extraLarge: 'https://s4.anilist.co/unique.jpg' },
      }] } } }) };
    });
    vi.stubGlobal('fetch', fetchMock);
    const { items } = await fetchRecentMangaDexChapters('ko', 1);
    expect(items[0].id).toBe('mangadex-manhwa-12345678-1234-1234-1234-123456789abc');
    expect(items[0].coverImage).toBe('https://s4.anilist.co/unique.jpg');
    expect(items[0].coverFallbackImage).toBe('/api/covers/mangadex/12345678-1234-1234-1234-123456789abc/cover.png');
  });
});
