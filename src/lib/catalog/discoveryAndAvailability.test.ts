import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAvailabilityCache,
  evaluateDiscoveryAvailability,
  getCachedAvailability,
  isDiscoveryEligible,
  reportPlaybackAvailability,
  verifyItemAvailabilityWithProvider,
} from './availability';
import {
  dedupeCrossProviderStories,
  isDonghua,
  isJapaneseAnime,
  matchesDisplayCategory,
} from './classification';
import type { StoryItem } from '@/types/story';

function makeStory(overrides: Partial<StoryItem> = {}): StoryItem {
  return {
    id: 'story-1',
    slug: 'story-1',
    title: 'Sample Story',
    nativeTitle: null,
    mediaType: 'anime',
    year: 2024,
    releaseDate: '2024-04-01',
    status: 'completed',
    rating: 8.4,
    voteCount: 240,
    popularity: 45,
    coverImage: 'https://example.com/cover.jpg',
    bannerImage: 'https://example.com/banner.jpg',
    synopsis: 'A well-documented story with complete metadata and valid artwork.',
    genres: ['Drama', 'Fantasy'],
    moods: ['rainy-comfort'],
    totalUnits: 12,
    unitLabel: 'eps',
    franchiseId: null,
    externalLinks: [],
    source: 'anilist',
    originalLanguage: 'JP',
    ...overrides,
  };
}

describe('Classification & Availability Service', () => {
  beforeEach(() => {
    clearAvailabilityCache();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('distinguishes Japanese anime (JP) from Chinese donghua (CN) and TMDB TV', () => {
    const jpAnime = makeStory({ id: 'jp-1', title: 'Frieren', originalLanguage: 'JP', source: 'anilist' });
    const cnDonghua = makeStory({ id: 'cn-1', title: 'Xue Zhong Han Dao Xing', originalLanguage: 'CN', source: 'anilist' });
    const tmdbAnimation = makeStory({ id: 'tmdb-1', title: 'Arcane', mediaType: 'anime', source: 'tmdb', originalLanguage: 'en' });

    expect(isJapaneseAnime(jpAnime)).toBe(true);
    expect(isDonghua(jpAnime)).toBe(false);

    expect(isJapaneseAnime(cnDonghua)).toBe(false);
    expect(isDonghua(cnDonghua)).toBe(true);
    expect(matchesDisplayCategory(cnDonghua, 'anime')).toBe(false);
    expect(matchesDisplayCategory(cnDonghua, 'donghua')).toBe(true);

    expect(isJapaneseAnime(tmdbAnimation)).toBe(false);
  });

  it('deduplicates cross-provider anime and TMDB TV records in favor of anime', () => {
    const tvDup = makeStory({ id: 'tmdb-tv-99', title: 'Solo Leveling', mediaType: 'tv', source: 'tmdb', originalLanguage: 'ja' });
    const animeRec = makeStory({ id: 'anilist-anime-99', title: 'Solo Leveling', mediaType: 'anime', source: 'anilist', originalLanguage: 'JP' });

    const deduped = dedupeCrossProviderStories([tvDup, animeRec]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].id).toBe('anilist-anime-99');
  });

  it('returns unique story IDs even when providers supply different titles', () => {
    const first = makeStory({ id: 'tmdb-tv-337372', title: 'First title', mediaType: 'tv' });
    const alias = makeStory({ id: first.id, title: 'Different localized title', mediaType: 'tv' });
    const other = makeStory({ id: 'tmdb-tv-2', title: 'Another series', mediaType: 'tv' });
    expect(dedupeCrossProviderStories([first, alias, other]).map((story) => story.id))
      .toEqual([first.id, other.id]);
  });

  it('excludes unavailable, upcoming, and obscure unknown TMDB titles from discovery', () => {
    const obscureTmdb = makeStory({
      id: 'tmdb-movie-999',
      title: 'Kim Schuddeboom: Doe Maar Rustig',
      mediaType: 'movie',
      source: 'tmdb',
      rating: null,
      voteCount: 4,
      popularity: 1.2,
    });
    expect(evaluateDiscoveryAvailability(obscureTmdb).status).toBe('unknown');
    expect(isDiscoveryEligible(obscureTmdb)).toBe(false);

    const upcoming = makeStory({ id: 'up-1', status: 'upcoming', releaseDate: '2027-05-01' });
    expect(evaluateDiscoveryAvailability(upcoming).status).toBe('upcoming');
    expect(isDiscoveryEligible(upcoming)).toBe(false);

    const playableMovie = makeStory({ id: 'tmdb-movie-1', mediaType: 'movie', source: 'tmdb', rating: 7.9, voteCount: 1500 });
    reportPlaybackAvailability({ mediaId: playableMovie.id, mediaType: 'movie', provider: 'bingebang' }, 'unavailable', 'No streams');
    expect(evaluateDiscoveryAvailability(playableMovie).status).toBe('unavailable');
    expect(isDiscoveryEligible(playableMovie)).toBe(false);
  });

  it('verifies exact episode/chapter availability and expires temporary failures after 3 minutes', async () => {
    const anime = makeStory({ id: 'anilist-anime-55', mediaType: 'anime' });
    const ep12 = await verifyItemAvailabilityWithProvider(anime, {
      episode: 12,
      checkAnime: async (_s, ep) => ep === 12,
    });
    expect(ep12.status).toBe('available');

    const manga = makeStory({ id: 'anilist-manga-77', mediaType: 'manga', unitLabel: 'ch' });
    const ch156 = await verifyItemAvailabilityWithProvider(manga, {
      chapter: 156,
      checkManga: async () => false,
    });
    expect(ch156.status).toBe('unavailable');

    reportPlaybackAvailability({ mediaId: 'tmp-1', mediaType: 'anime', episode: 3 }, 'temporarily_unavailable', 'Timeout');
    expect(getCachedAvailability({ mediaId: 'tmp-1', mediaType: 'anime', episode: 3 })?.status).toBe('temporarily_unavailable');

    vi.advanceTimersByTime(3 * 60_000 + 1);
    expect(getCachedAvailability({ mediaId: 'tmp-1', mediaType: 'anime', episode: 3 })).toBeNull();
  });
});
