import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ShelfWall, visibleShelfRows } from './ShelfBookcase';
import { displayBookDimensions, groupShelfFormats, matchesShelfCategory, packShelfRows } from './shelfView';
import type { ShelfEntry } from '@/types/story';

function books(count: number, mediaType: ShelfEntry['mediaType']): ShelfEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    storyId: mediaType + '-' + i, title: mediaType + ' ' + i, mediaType, displayCategory: mediaType,
    coverImage: null, unitLabel: mediaType === 'manga' || mediaType === 'manhwa' ? 'ch' : 'eps',
    totalUnits: null, progress: i % 3 === 0 ? 1 : 0,
    status: i % 3 === 0 ? 'in_progress' : i % 3 === 1 ? 'plan_to' : 'completed',
    rating: null, note: '', customListIds: [], updatedAt: '2026-01-01',
  }));
}

function wall(entries: ShelfEntry[], searching = false) {
  return <ShelfWall groups={groupShelfFormats(entries, {})} getCover={() => null}
    onSelect={() => {}} readStorage={false} selectedId={null} searching={searching} />;
}

describe('full-width bookshelf', () => {
  it('keeps 30 anime and one TV show in separate sections and expands on demand', () => {
    const { container } = render(wall([...books(30, 'anime'), ...books(1, 'tv')]));
    expect(screen.getByRole('region', { name: 'Anime' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'TV' })).toBeInTheDocument();
    const anime = screen.getByRole('region', { name: 'Anime' });
    expect(anime.querySelectorAll('.shelf-case-row')).toHaveLength(2);
    expect(within(anime).getAllByRole('button').length).toBeLessThan(31);
    fireEvent.click(screen.getByRole('button', { name: 'View all 30 stories' }));
    expect(anime.querySelectorAll('.shelf-book')).toHaveLength(30);
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    expect(anime.querySelectorAll('.shelf-case-row')).toHaveLength(2);
    expect(container.querySelectorAll('.shelf-compartment')).toHaveLength(2);
  });

  it('keeps small groups compact and expands search results automatically', () => {
    const view = render(wall([...books(5, 'movie'), ...books(1, 'manga')]));
    expect(screen.getByRole('region', { name: 'Manga' }).querySelectorAll('.shelf-case-row')).toHaveLength(1);
    view.rerender(wall(books(100, 'anime'), true));
    expect(view.container.querySelectorAll('.shelf-book')).toHaveLength(100);
    expect(screen.queryByRole('button', { name: /View all/ })).not.toBeInTheDocument();
  });

  it('packs all stories at desktop, tablet and mobile widths before limiting visible rows', () => {
    const entries = books(100, 'anime');
    for (const width of [320, 390, 768, 1024, 1440]) {
      const rows = packShelfRows(entries, width - 44, id => displayBookDimensions(id).width, width <= 600 ? 8 : 18);
      expect(rows.flat()).toEqual(entries);
      expect(visibleShelfRows(rows, false, false)).toHaveLength(2);
      expect(visibleShelfRows(rows, true, false).flat()).toHaveLength(100);
      expect(visibleShelfRows(rows, false, true).flat()).toHaveLength(100);
      if (width >= 768) expect(rows[0].length).toBeGreaterThan(3);
    }
  });

  it('preserves all status and format filtering without empty sections', () => {
    const entries = [...books(24, 'anime'), ...books(3, 'tv'), ...books(3, 'manga')];
    for (const category of ['all', 'in_progress', 'saved', 'completed'] as const) {
      const matching = entries.filter(item => matchesShelfCategory(item, category, false));
      const groups = groupShelfFormats(matching, {});
      expect(groups.flatMap(group => group.entries)).toHaveLength(matching.length);
      expect(groups.every(group => group.entries.length > 0)).toBe(true);
    }
  });
});
