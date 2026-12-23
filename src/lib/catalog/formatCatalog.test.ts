import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import type { StoryItem } from '@/types/story';
import { classifyDisplayCategory } from './classification';
import { clearCatalogCache, queryCatalogPage } from './catalog';
import { AniListCatalogError } from '@/lib/api/aniListCatalogFetch';

const sources = vi.hoisted(() => ({ anime: vi.fn(), tmdb: vi.fn() }));
vi.mock('@/lib/api/anilist', async (original) => ({
  ...await original<typeof import('@/lib/api/anilist')>(),
  discoverAniListPage: sources.anime,
}));
vi.mock('@/lib/api/tmdb', async (original) => ({
  ...await original<typeof import('@/lib/api/tmdb')>(),
  discoverTmdbPage: sources.tmdb,
}));
vi.mock('./coverEnricher', async (original) => ({
  ...await original<typeof import('./coverEnricher')>(),
  getEnrichedCuratedStories: async () => [],
}));

function story(id: string, origin: string): StoryItem {
  return {
    ...CURATED_STORIES[0], id, title: id, mediaType: 'anime', source: 'anilist',
    originalLanguage: origin, rating: null, status: 'ongoing',
    coverImage: 'https://example.com/cover.jpg',
  };
}

describe('format catalog pages', () => {
  it('reuses an expired matching page only for transient AniList failures', async () => {
    const now = vi.spyOn(Date, 'now');
    const start = Date.now();
    try {
      sources.anime.mockResolvedValueOnce({ items: [story('cached-anime', 'JP')], hasNextPage: false, total: 1 })
        .mockRejectedValueOnce(new AniListCatalogError('AniList catalog HTTP 429', true))
        .mockRejectedValueOnce(new AniListCatalogError('AniList catalog HTTP 400', false));
      const options = { media: 'anime' as const, q: 'cached-anime' };
      await queryCatalogPage(options);
      now.mockReturnValue(start + 6 * 60_000);
      expect(await queryCatalogPage(options)).toMatchObject({ stale: true, items: [{ id: 'cached-anime' }] });
      await expect(queryCatalogPage(options)).rejects.toThrow('HTTP 400');
    } finally { now.mockRestore(); }
  });

  beforeEach(() => {
    clearCatalogCache();
    sources.anime.mockReset();
    sources.tmdb.mockReset();
  });

  it('keeps unrated Chinese animation in Donghua and paginates by origin', async () => {
    sources.anime.mockResolvedValueOnce({
      items: [story('cn-1', 'CN'), story('cn-1', 'CN'), story('jp-1', 'JP')],
      hasNextPage: true, total: 5000,
    }).mockResolvedValueOnce({
      items: [story('cn-2', 'CN')], hasNextPage: false, total: 2,
    });
    const first = await queryCatalogPage({ media: 'donghua', page: 1 });
    expect(sources.anime).toHaveBeenCalledWith(expect.objectContaining({
      countryOfOrigin: 'CN', page: 1,
    }));
    expect(first.items.map((s) => s.id)).toEqual(['cn-1']);
    expect(first.items.every((s) => classifyDisplayCategory(s) === 'donghua')).toBe(true);
    expect(first.hasMore).toBe(true);
    expect(first.total).toBeNull();
    expect((await queryCatalogPage({ media: 'donghua', page: 2 })).items[0].id).toBe('cn-2');
  });

  it('keeps source failures distinct from empty results', async () => {
    sources.anime.mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce({ items: [], hasNextPage: false, total: 0 });
    const options = { media: 'anime' as const, q: 'no-matching-test-title-783' };
    await expect(queryCatalogPage(options)).rejects.toThrow('Unavailable');
    expect((await queryCatalogPage(options)).items).toEqual([]);
  });

  it('interleaves all formats in unified discovery, including Donghua', async () => {
    sources.anime.mockImplementation(async ({ mediaType, countryOfOrigin }) => ({
      items: [{ ...story(`${mediaType}-${countryOfOrigin ?? 'default'}`, countryOfOrigin ?? 'JP'),
        mediaType, rating: 8 }],
      hasNextPage: false, total: 1,
    }));
    sources.tmdb.mockImplementation(async ({ mediaType }) => ({
      items: [{ ...story(mediaType, 'US'), mediaType, source: 'tmdb', rating: 8, voteCount: 500 }],
      hasNextPage: false, total: 1,
    }));
    const result = await queryCatalogPage({ media: 'all' });
    expect(new Set(result.items.map(classifyDisplayCategory)))
      .toEqual(new Set(['movie', 'tv', 'anime', 'donghua', 'manga', 'manhwa']));
  });

  it('keeps other formats available when one discovery source fails', async () => {
    sources.anime.mockRejectedValue(new Error('AniList unavailable'));
    sources.tmdb.mockResolvedValue({
      items: [{ ...story('movie-1', 'US'), mediaType: 'movie', source: 'tmdb', rating: 8, voteCount: 500 }],
      hasNextPage: false, total: 1,
    });
    const result = await queryCatalogPage({ media: 'all' });
    expect(result.partial).toBe(true);
    expect(result.items[0].id).toBe('movie-1');
  });

  it('paginates mixed results without dropping titles from fixed-size TMDB pages', async () => {
    sources.anime.mockResolvedValue({ items: [], hasNextPage: false, total: 0 });
    sources.tmdb.mockImplementation(async ({ mediaType, page }) => ({
      items: Array.from({ length: 20 }, (_, i) => ({
        ...story(`${mediaType}-${(page - 1) * 20 + i}`, 'US'),
        mediaType, source: 'tmdb', rating: 8, voteCount: 500,
      })),
      hasNextPage: page < 2, total: 40,
    }));
    const pages = await Promise.all([1, 2, 3, 4, 5].map((page) => queryCatalogPage({ page })));
    const movies = pages.flatMap((page) => page.items.filter((item) => item.mediaType === 'movie'));
    expect(movies.map((item) => item.id)).toEqual(Array.from({ length: 25 }, (_, i) => `movie-${i}`));
  });

  it.each(['movie', 'tv', 'anime', 'donghua', 'manga', 'manhwa'] as const)(
    'requests the correct source for %s', async (media) => {
      sources.anime.mockResolvedValue({ items: [], hasNextPage: false, total: 0 });
      sources.tmdb.mockResolvedValue({ items: [], hasNextPage: false, total: 0 });
      await queryCatalogPage({ media, page: 2, q: 'test' });
      const source = media === 'movie' || media === 'tv' ? sources.tmdb : sources.anime;
      expect(source).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
      if (media === 'donghua') {
        expect(source).toHaveBeenCalledWith(expect.objectContaining({ mediaType: 'anime', countryOfOrigin: 'CN' }));
      }
    }
  );
});
