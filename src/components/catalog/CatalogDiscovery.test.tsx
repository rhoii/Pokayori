import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { FormatShelf, RecentlyReleased, TopStories } from './CatalogDiscovery';
import { ExploreClient } from './ExploreClient';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { ShelfProvider } from '@/lib/store/shelfStore';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

it('shows one row of ten distinct titles per Home format', () => {
  const formats = ['movie', 'tv', 'anime', 'manga', 'manhwa'] as const;
  const stories = formats.flatMap(mediaType => Array.from({ length: 12 }, (_, i) => ({
    ...CURATED_STORIES[0], mediaType, id: mediaType + i, title: mediaType + Math.max(0, i - 1),
  })));
  render(<ShelfProvider><FormatShelf stories={stories} /></ShelfProvider>);
  ['Movies', 'TV Series', 'Anime', 'Manga', 'Manhwa'].forEach((name, index) => {
    fireEvent.click(screen.getByRole('tab', { name }));
    const panel = screen.getByRole('tabpanel', { name });
    const titles = within(panel).getAllByRole('heading').map(h => h.textContent);
    expect(titles).toEqual(Array.from({ length: 10 }, (_, i) => formats[index] + i));
    expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href',
      '/explore?media=' + formats[index] + '&tab=' + (['manga', 'manhwa'].includes(formats[index]) ? 'read' : 'watch'));
  });
});

it('keeps future releases out of the Home release row even when marked completed', () => {
  const story = { ...CURATED_STORIES[0], status: 'completed' as const, year: 2020 };
  render(<ShelfProvider><RecentlyReleased stories={[
    { ...story, title: 'Released', releaseDate: '2020-01-01' },
    { ...story, id: 'future', title: 'Future', releaseDate: '2999-12-31' },
  ]} /></ShelfProvider>);
  expect(screen.getByRole('heading', { name: 'Released' })).toBeInTheDocument();
  expect(screen.queryByText('Future')).toBeNull();
});

it('ranks each title once, retaining the highest rating', () => {
  const story = CURATED_STORIES[0];
  render(<TopStories stories={[{ ...story, rating: 8 }, { ...story, id: 'duplicate', rating: 9 }]} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
  expect(screen.getByText('9.0')).toBeInTheDocument();
});

it('offers format filtering on the unified Explore page', async () => {
  window.history.replaceState(null, '', '/explore');
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ items: [], hasMore: false }),
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<ShelfProvider><ExploreClient initialStories={CURATED_STORIES} /></ShelfProvider>);
  expect(screen.getByRole('heading', { name: 'Explore' })).toBeInTheDocument();
  expect(screen.queryByRole('tablist', { name: 'Media format' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Format' }));
  expect(screen.getByRole('option', { name: 'Donghua' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('option', { name: 'Manga' }));
  await screen.findByText('No results found.');
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('media=manga'), expect.anything());
  vi.unstubAllGlobals();
});

