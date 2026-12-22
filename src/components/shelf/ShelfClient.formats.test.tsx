import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ShelfClient } from './ShelfClient';
import { ShelfProvider, SHELF_STORAGE_KEY } from '@/lib/store/shelfStore';
import { ToastProvider } from '@/components/ui/Toast';
import type { ShelfEntry } from '@/types/story';
import { toggleFavoriteStory } from '@/lib/store/personalization';

function entries(count: number, type: ShelfEntry['mediaType']): ShelfEntry[] {
  return Array.from({ length: count }, (_, index) => ({
    storyId: type + '-' + index, title: 'Shared ' + type + ' ' + index,
    mediaType: type, displayCategory: type, coverImage: null,
    unitLabel: type === 'manga' || type === 'manhwa' ? 'ch' : 'eps',
    totalUnits: null, progress: index % 3 === 0 ? 1 : 0,
    status: index % 3 === 0 ? 'in_progress' : index % 3 === 1 ? 'plan_to' : 'completed',
    rating: null, note: '', customListIds: [], updatedAt: '2026-01-01',
  }));
}

function mountShelf() {
  return render(<ToastProvider><ShelfProvider><ShelfClient /></ShelfProvider></ToastProvider>);
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify({
    version: 1, entries: [...entries(30, 'anime'), ...entries(1, 'tv'), ...entries(5, 'movie'), ...entries(1, 'manga')],
    customLists: [],
  }));
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('shelf format navigation', () => {
  it('shows one nonempty format, remembers the choice and expands large collections', () => {
    const view = mountShelf();
    const tabs = screen.getByRole('group', { name: 'Shelf formats' });
    expect(within(tabs).queryByRole('button', { name: /Manhwa|Donghua/ })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Anime' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Movies' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View all 30 stories' }));
    expect(screen.getByRole('region', { name: 'Anime' }).querySelectorAll('.shelf-book')).toHaveLength(30);
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    fireEvent.click(within(tabs).getByRole('button', { name: /Movies/ }));
    expect(screen.getByRole('region', { name: 'Movies' })).toBeInTheDocument();
    view.unmount();
    mountShelf();
    expect(screen.getByRole('region', { name: 'Movies' })).toBeInTheDocument();
  });

  it('searches across formats and respects status filters', () => {
    mountShelf();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your shelf' }), { target: { value: 'Shared' } });
    expect(screen.getByRole('region', { name: 'Anime' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'TV' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Manga' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Anime' }).querySelectorAll('.shelf-book')).toHaveLength(30);
    fireEvent.click(screen.getByRole('button', { name: 'Clear shelf search' }));
    for (const status of ['In Progress', 'Saved', 'Completed', 'All']) {
      fireEvent.click(screen.getByRole('button', { name: status }));
      expect(screen.getByRole('group', { name: 'Shelf formats' })).toBeInTheDocument();
    }
  });

  it('combines status, format, search, sorting and favorites without a second format filter', () => {
    toggleFavoriteStory('anime-0');
    toggleFavoriteStory('movie-0');
    mountShelf();
    expect(screen.queryByRole('button', { name: 'Filter shelf by format' })).not.toBeInTheDocument();
    const tabs = screen.getByRole('group', { name: 'Shelf formats' });
    fireEvent.click(within(tabs).getByRole('button', { name: /Movies/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Filter favorites' }));
    expect(screen.getByRole('region', { name: 'Movies' }).querySelectorAll('.shelf-book')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'In Progress' }));
    expect(screen.getByRole('region', { name: 'Movies' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sort shelf' }));
    fireEvent.click(screen.getByRole('option', { name: 'Title' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your shelf' }), { target: { value: 'Shared anime' } });
    expect(screen.getByRole('region', { name: 'Anime' }).querySelectorAll('.shelf-book')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    expect(screen.getByText('No stories match this view')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('group', { name: 'Shelf formats' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter favorites' })).toHaveAttribute('aria-pressed', 'false');
  });
});
