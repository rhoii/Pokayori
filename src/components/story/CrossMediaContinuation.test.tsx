import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CURATED_STORIES, CURATED_BRIDGES } from '@/data/curatedCatalog';
import { buildCrossMediaEntries, getEpisodeContinuation, WatchContinuation } from './CrossMediaContinuation';
import { findAnimeSources } from '@/lib/catalog/animeSources';
import { parseMangaUpdatesAnimeEnd } from '@/lib/api/mangaUpdates';
import type { AnimeSeasonEntry, StoryItem, StoryRelation } from '@/types/story';

function getStoryDetail(id: string) {
  const story = CURATED_STORIES.find(item => item.id === id)!;
  const bridges = CURATED_BRIDGES.filter(bridge => bridge.fromStoryId === id).map(bridge => ({
    ...bridge, targetStory: CURATED_STORIES.find(item => item.id === bridge.toStoryId)!,
  }));
  return { story, bridges, siblings: [] };
}

describe('watch continuation', () => {
  it('renders the verified Solo Leveling bridge and links to chapter 46', () => {
    const detail = getStoryDetail('solo-leveling-anime')!;
    const entries = buildCrossMediaEntries({ ...detail, relations: [] });
    const { rerender } = render(<WatchContinuation entries={entries} season={1} episode={12} />);
    expect(screen.getByRole('heading', { name: 'From Screen to Page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read chapter 46' }))
      .toHaveAttribute('href', '/story/solo-leveling-manhwa?open=1&chapter=46');
    expect(screen.getByText('Season 1 · Episode 12 → Chapter 46')).toBeInTheDocument();
    rerender(<WatchContinuation entries={entries} season={1} episode={1} />);
    expect(screen.getByRole('link', { name: 'Read original manhwa' }))
      .toHaveAttribute('href', '/story/solo-leveling-manhwa?open=1');
  });

  it('hides the section without a verified source', () => {
    render(<WatchContinuation entries={[]} season={1} episode={1} />);
    expect(screen.queryByRole('heading', { name: 'From Screen to Page' })).not.toBeInTheDocument();
    expect(getEpisodeContinuation([], 1, 1).source).toBeUndefined();
  });

  it('follows confirmed prequels to the source without inventing chapter mappings', async () => {
    const detail = getStoryDetail('solo-leveling-anime')!;
    const source = getStoryDetail('solo-leveling-manhwa')!.story;
    const prequel: StoryRelation = {
      id: 'anilist-anime-151807', title: 'Earlier season', relationType: 'PREQUEL',
      relationLabel: 'Prequel', mediaType: 'anime', year: null, coverImage: null,
      totalUnits: null, unitLabel: 'eps',
    };
    const sourceRelation: StoryRelation = {
      id: source.id, title: source.title, relationType: 'SOURCE', relationLabel: 'Source',
      mediaType: 'manhwa', year: null, coverImage: source.coverImage, totalUnits: null, unitLabel: 'ch',
    };
    const fetchRelations = vi.fn().mockResolvedValue({ media: detail.story, relatedItems: [source], relations: [sourceRelation] });
    const result = await findAnimeSources(999, { media: detail.story, relatedItems: [], relations: [prequel] }, fetchRelations);
    expect(fetchRelations).toHaveBeenCalledWith(151807);
    expect(result.relations[0].id).toBe(source.id);
    const entries = buildCrossMediaEntries({ story: detail.story, bridges: [], siblings: [], relations: result.relations });
    expect(getEpisodeContinuation(entries, 2, 1).chapter).toBeNull();
  });

  it('resolves Black Clover Season 2 to Ch. 333 / 334 instead of Season 1', () => {
    const bcSeason2: StoryItem = {
      ...CURATED_STORIES[0],
      id: 'anilist-anime-195000',
      slug: 'black-clover-season-2',
      title: 'Black Clover Season 2',
      nativeTitle: 'ブラッククローバー 第2期',
      mediaType: 'anime',
      totalUnits: 13,
      unitLabel: 'eps',
      animeSeasonNumber: 2,
    };
    const bcMangaRel: StoryRelation = {
      id: 'anilist-manga-86123',
      title: 'Black Clover',
      relationType: 'SOURCE',
      relationLabel: 'Source',
      mediaType: 'manga',
      year: 2015,
      coverImage: null,
      totalUnits: null,
      unitLabel: 'ch',
    };
    const animeSeasons: AnimeSeasonEntry[] = [
      { id: 'anilist-anime-97940', title: 'Black Clover', coverImage: null, format: 'TV', season: 1, part: null, group: 'season' },
      { id: 'anilist-anime-195000', title: 'Black Clover Season 2', coverImage: null, format: 'TV', season: 2, part: null, group: 'season' },
    ];
    const liveCheckpoints = parseMangaUpdatesAnimeEnd('Vol 27, Chap 270 (S1) / Vol 33, Chap 333 (S2)');
    const entries = buildCrossMediaEntries({
      story: bcSeason2,
      bridges: [],
      siblings: [],
      relations: [bcMangaRel],
      animeSeasons,
      liveCheckpoints,
    });
    expect(entries[0].seasonLabel).toBe('Season 2');
    expect(entries[0].fromCheckpoint).toBe('Anime Season 2 (Ep 13) · Ends at Ch. 333');
    expect(entries[0].toCheckpoint).toBe('Continue at Manga Chapter 334');
    expect(entries[0].verifiedChapter).toBe(334);
  });

  it('uses live MangaUpdates checkpoints for uncurated shows and never falls back to S1 for unmapped S3', () => {
    const uncuratedS2: StoryItem = {
      ...CURATED_STORIES[0],
      id: 'anilist-anime-888802',
      slug: 'some-uncurated-anime-s2',
      title: 'Some Uncurated Anime Season 2',
      nativeTitle: null,
      mediaType: 'anime',
      totalUnits: 12,
      unitLabel: 'eps',
      animeSeasonNumber: 2,
    };
    const uncuratedS3: StoryItem = {
      ...uncuratedS2,
      id: 'anilist-anime-888803',
      slug: 'some-uncurated-anime-s3',
      title: 'Some Uncurated Anime Season 3',
      animeSeasonNumber: 3,
    };
    const mangaRel: StoryRelation = {
      id: 'anilist-manga-888800',
      title: 'Some Uncurated Anime',
      relationType: 'SOURCE',
      relationLabel: 'Source',
      mediaType: 'manga',
      year: 2020,
      coverImage: null,
      totalUnits: null,
      unitLabel: 'ch',
    };
    const animeSeasons: AnimeSeasonEntry[] = [
      { id: 'anilist-anime-888801', title: 'Some Uncurated Anime', coverImage: null, format: 'TV', season: 1, part: null, group: 'season' },
      { id: 'anilist-anime-888802', title: 'Some Uncurated Anime Season 2', coverImage: null, format: 'TV', season: 2, part: null, group: 'season' },
      { id: 'anilist-anime-888803', title: 'Some Uncurated Anime Season 3', coverImage: null, format: 'TV', season: 3, part: null, group: 'season' },
    ];
    const liveCheckpoints = parseMangaUpdatesAnimeEnd('Vol 5, Chap 42 (S1) / Vol 11, Chap 98 (S2)');

    const s2Entries = buildCrossMediaEntries({
      story: uncuratedS2,
      bridges: [],
      siblings: [],
      relations: [mangaRel],
      animeSeasons,
      liveCheckpoints,
    });
    expect(s2Entries[0].fromCheckpoint).toBe('Anime Season 2 (Ep 12) · Ends at Ch. 98');
    expect(s2Entries[0].verifiedChapter).toBe(99);

    const s3Entries = buildCrossMediaEntries({
      story: uncuratedS3,
      bridges: [],
      siblings: [],
      relations: [mangaRel],
      animeSeasons,
      liveCheckpoints,
    });
    expect(s3Entries).toHaveLength(1);
    expect(s3Entries[0].verifiedChapter).toBeUndefined();
    expect(s3Entries[0].fromCheckpoint).toBe('Anime');
  });
});