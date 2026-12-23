import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { ShelfProvider } from '@/lib/store/shelfStore';
import { ExploreFeature, ExploreMoodFilters, featuredExploreStories } from './ExploreLibrary';

const stories = Array.from({ length: 4 }, (_, i) => ({
  ...CURATED_STORIES[i % CURATED_STORIES.length], id: `test-${i}`, title: `Story ${i}`,
  coverImage: `https://example.com/cover-${i}.jpg`,
}));

it('links covers to details and updates the editorial selection manually', () => {
  render(<ShelfProvider><ExploreFeature stories={stories} /></ShelfProvider>);
  const feature = screen.getByRole('region', { name: 'Featured stories' });
  expect(within(feature).getAllByRole('link')).toHaveLength(3);
  fireEvent.click(within(feature).getByRole('button', { name: 'Feature Story 1' }));
  expect(within(feature).getByRole('heading', { name: 'Story 1' })).toBeTruthy();
  expect(within(within(feature).getByRole('heading', { name: 'Story 1' })).getByRole('link').getAttribute('href')).toBe('/story/test-1');
  fireEvent.click(within(feature).getByRole('button', { name: 'Save Story 1 to My Shelf' }));
  expect(within(feature).getByRole('button', { name: 'Remove Story 1 from My Shelf' })).toBeTruthy();
  fireEvent.click(within(feature).getByRole('button', { name: 'Feature Story 0' }));
  expect(within(feature).getByRole('heading', { name: 'Story 0' })).toBeTruthy();
});

it('deduplicates featured covers and handles missing artwork', () => {
  expect(featuredExploreStories([...stories, stories[0]])).toHaveLength(4);
  expect(featuredExploreStories([{ ...stories[0], coverImage: null, coverFallbackImage: null }])).toEqual([]);
});

it('keeps featured save failures inline and allows retry and removal', () => {
  render(<ShelfProvider><ExploreFeature stories={stories} /></ShelfProvider>);
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('Storage unavailable'); });
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Save Story 0 to My Shelf' }));
    expect(screen.getByText('Could not update My Shelf.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByRole('button', { name: 'Remove Story 0 from My Shelf' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Story 0 from My Shelf' }));
    expect(screen.getByRole('button', { name: 'Save Story 0 to My Shelf' })).toBeTruthy();
  } finally {
    write.mockRestore();
  }
});

it('maps discovery choices to existing mood and genre filters', () => {
  const change = vi.fn();
  render(<ExploreMoodFilters mood="rainy-comfort" genre="all" onChange={change} />);
  expect(screen.getByRole('button', { name: 'Cozy' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Mystery' }));
  expect(change).toHaveBeenCalledWith('all', 'Mystery');
});
