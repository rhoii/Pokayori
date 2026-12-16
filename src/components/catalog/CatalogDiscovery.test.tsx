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

it('opens Watch from a shared URL and switches between video, print and all formats', () => {
  window.history.replaceState(null, '', '/explore?tab=watch');
  render(<ShelfProvider><ExploreClient initialStories={CURATED_STORIES} /></ShelfProvider>);
  const toggle = screen.getByRole('button', { name: 'Filters' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(toggle);
  const formats = within(screen.getByRole('combobox', { name: 'Format' }));
  expect(formats.getByText('Movies')).toBeInTheDocument();
  expect(formats.queryByText('Manga')).toBeNull();
  const count = (read: boolean) => CURATED_STORIES.filter(s => ['manga', 'manhwa'].includes(s.mediaType) === read).length;
  expect(screen.getByText('Showing ' + count(false) + ' stories')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Read' }));
  expect(window.location.search).toBe('?tab=read');
  expect(formats.getByText('Manhwa')).toBeInTheDocument();
  expect(formats.queryByText('Anime')).toBeNull();
  expect(screen.getByText('Showing ' + count(true) + ' stories')).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Read' }), { key: 'Home' });
  expect(window.location.search).toBe('');
  expect(screen.getByText('Showing ' + CURATED_STORIES.length + ' stories')).toBeInTheDocument();
});
