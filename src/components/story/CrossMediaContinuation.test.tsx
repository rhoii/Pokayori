import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CURATED_STORIES, CURATED_BRIDGES } from '@/data/curatedCatalog';
import { buildCrossMediaEntries, getEpisodeContinuation, WatchContinuation } from './CrossMediaContinuation';
import { findAnimeSources } from '@/lib/catalog/animeSources';
import type { StoryRelation } from '@/types/story';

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
});