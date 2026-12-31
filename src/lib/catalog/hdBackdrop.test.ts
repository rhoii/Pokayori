import { describe, expect, it } from 'vitest';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { isCompatibleBackdropCandidate } from './hdBackdrop';
import type { StoryItem } from '@/types/story';

const base: StoryItem = {
  ...CURATED_STORIES[0],
  bannerImage: 'https://image.tmdb.org/t/p/original/backdrop.jpg',
};

describe('hdBackdrop candidate compatibility', () => {
  it('rejects unrelated English live-action movies for manhwa/manga/anime', () => {
    const pickMeUpManhwa: StoryItem = {
      ...base,
      title: 'Pick Me Up',
      mediaType: 'manhwa',
      year: 2022,
      originalLanguage: 'KR',
      bannerImage: null,
    };
    const westernThriller: StoryItem = {
      ...base,
      title: 'Pick Me Up',
      mediaType: 'movie',
      year: 2005,
      originalLanguage: 'en',
      genres: ['Horror', 'Thriller'],
    };
    expect(isCompatibleBackdropCandidate(pickMeUpManhwa, westernThriller)).toBe(false);
  });

  it('accepts animated adaptations and sequel seasons matched to Season 1 TMDB premiere year', () => {
    const blueBoxS2: StoryItem = {
      ...base,
      title: 'Blue Box Season 2',
      mediaType: 'anime',
      year: 2026,
      originalLanguage: 'JP',
      bannerImage: null,
    };
    const blueBoxTmdb: StoryItem = {
      ...base,
      title: 'Blue Box',
      mediaType: 'tv',
      year: 2024,
      originalLanguage: 'ja',
      genres: ['Animation', 'Drama'],
    };
    expect(isCompatibleBackdropCandidate(blueBoxS2, blueBoxTmdb)).toBe(true);
  });
});
