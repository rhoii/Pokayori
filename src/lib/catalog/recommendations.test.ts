import { describe, expect, it } from 'vitest';
import type { StoryItem, StoryRelation } from '@/types/story';
import { getContextualRecommendationHeading, rankRecommendations } from './recommendations';
import { buildCrossMediaEntries } from '@/components/story/CrossMediaContinuation';

function makeStory(overrides: Partial<StoryItem>): StoryItem {
  return {
    id: 's1',
    slug: 's1',
    title: 'Story One',
    nativeTitle: null,
    mediaType: 'manhwa',
    year: 2020,
    status: 'ongoing',
    rating: 8.5,
    coverImage: null,
    bannerImage: null,
    synopsis: 'Synopsis',
    genres: ['Action', 'Fantasy'],
    moods: ['grand-adventure'],
    totalUnits: 100,
    unitLabel: 'ch',
    franchiseId: null,
    externalLinks: [],
    source: 'curated',
    ...overrides,
  };
}

describe('story recommendations ranking', () => {
  it('prioritizes same mediaType and shared genres while excluding self, duplicates, and relations', () => {
    const source = makeStory({ id: 'src', title: 'Tower of God', mediaType: 'manhwa' });
    const sameFormatMatch = makeStory({
      id: 'm1',
      title: 'Solo Leveling',
      mediaType: 'manhwa',
      genres: ['Action', 'Fantasy'],
    });
    const duplicateTitle = makeStory({
      id: 'm1-dup',
      title: 'Solo Leveling!',
      mediaType: 'manhwa',
      genres: ['Action', 'Fantasy'],
    });
    const excludedRelation = makeStory({
      id: 'rel-1',
      title: 'Tower of God Anime',
      mediaType: 'anime',
      genres: ['Action', 'Fantasy'],
    });
    const differentFormat = makeStory({
      id: 'mov-1',
      title: 'Random Film',
      mediaType: 'movie',
      genres: ['Action'],
    });

    const ranked = rankRecommendations({
      story: source,
      candidates: [source, differentFormat, excludedRelation, sameFormatMatch, duplicateTitle],
      excludeIds: new Set(['rel-1']),
    });

    expect(ranked.map((r) => r.id)).toEqual(['m1', 'mov-1']);
  });

  it('builds concise contextual headings', () => {
    expect(getContextualRecommendationHeading(makeStory({ title: 'Frieren' }))).toBe(
      'More like Frieren'
    );
    expect(
      getContextualRecommendationHeading(
        makeStory({
          title: 'A Very Long Story Title That Would Otherwise Wrap Awkwardly Across Lines',
          mediaType: 'manhwa',
        })
      )
    ).toBe('More manhwa to explore');
  });

  it('builds bidirectional cross-media entries from AniList ADAPTATION/SOURCE relations without exact chapter mapping', () => {
    const manga = makeStory({ id: 'anilist-manga-30013', title: 'One Piece', mediaType: 'manga' });
    const animeRel: StoryRelation = {
      id: 'anilist-anime-21',
      title: 'One Piece',
      relationType: 'ADAPTATION',
      relationLabel: 'Adaptation',
      mediaType: 'anime',
      year: 1999,
      coverImage: 'https://example.org/anime.jpg',
      totalUnits: 1100,
      unitLabel: 'eps',
    };
    const sameMediaRel: StoryRelation = {
      id: 'anilist-manga-99',
      title: 'One Piece Side Story',
      relationType: 'SIDE_STORY',
      relationLabel: 'Side Story',
      mediaType: 'manga',
      year: 2010,
      coverImage: null,
      totalUnits: 10,
      unitLabel: 'ch',
    };

    const entries = buildCrossMediaEntries({
      story: manga,
      bridges: [],
      siblings: [],
      relations: [sameMediaRel, animeRel],
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]?.targetId).toBe('anilist-anime-21');
    expect(entries[0]?.targetMediaType).toBe('anime');
  });
});
