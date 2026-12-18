import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ShelfProvider, SHELF_STORAGE_KEY } from '@/lib/store/shelfStore';
import { ShelfClient } from './ShelfClient';
import { getFavoriteIds } from '@/lib/store/personalization';

const SEED_SHELF = {
  version: 1,
  entries: [
    {
      storyId: 'solo-leveling-manhwa',
      title: 'Solo Leveling',
      mediaType: 'manhwa',
      coverImage: null,
      unitLabel: 'ch',
      totalUnits: 201,
      finalTotal: true,
      progress: 12,
      status: 'in_progress',
      rating: null,
      note: '',
      customListIds: [],
      updatedAt: '2026-12-16T00:00:00.000Z',
    },
    {
      storyId: 'frieren-anime',
      title: "Frieren: Beyond Journey's End",
      mediaType: 'anime',
      coverImage: null,
      unitLabel: 'eps',
      totalUnits: 28,
      finalTotal: true,
      progress: 0,
      status: 'plan_to',
      rating: 5,
      note: 'Cozy watch',
      customListIds: [],
      updatedAt: '2026-12-16T00:00:00.000Z',
    },
  ],
  customLists: [],
};

function renderShelf() {
  localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify(SEED_SHELF));
  return render(
    <ShelfProvider>
      <ShelfClient />
    </ShelfProvider>
  );
}

describe('ShelfClient', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders physical bookshelf and filters by Watch and Read tabs', () => {
    renderShelf();

    expect(screen.getByRole('region', { name: 'Personal bookshelf' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Solo Leveling/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Frieren: Beyond Journey's End/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Watch' }));
    expect(screen.queryByRole('button', { name: /Solo Leveling/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Frieren: Beyond Journey's End/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Read' }));
    expect(screen.getByRole('button', { name: /Solo Leveling/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Frieren: Beyond Journey's End/i })).toBeNull();
  });

  it('supports live search and restores books when cleared', () => {
    renderShelf();

    const search = screen.getByLabelText('Search your shelf');
    fireEvent.change(search, { target: { value: 'Frieren' } });

    expect(screen.getByRole('button', { name: /Frieren: Beyond Journey's End/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Solo Leveling/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Clear shelf search' }));
    expect(screen.getByRole('button', { name: /Solo Leveling/i })).toBeTruthy();
  });

  it("opens book preview modal, toggles favorite, reveals Tonight's Pick, and supports remove with Undo", () => {
    renderShelf();

    // Click Solo Leveling book on the shelf to open Story Preview modal
    fireEvent.click(screen.getByRole('button', { name: /Solo Leveling/i }));
    expect(screen.getByRole('dialog', { name: 'Story preview for Solo Leveling' })).toBeTruthy();

    // Toggle favorite from preview modal
    fireEvent.click(screen.getByRole('button', { name: 'Add Solo Leveling to favorites' }));
    expect(getFavoriteIds().has('solo-leveling-manhwa')).toBe(true);

    // Open management menu in preview modal and remove Solo Leveling
    fireEvent.click(screen.getByRole('button', { name: 'Manage Solo Leveling' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Solo Leveling from shelf' }));
    expect(screen.queryByRole('button', { name: /Solo Leveling/i })).toBeNull();

    // Restore via Undo toast
    fireEvent.click(screen.getAllByRole('button', { name: /Undo/i })[0]);
    expect(screen.getByRole('button', { name: /Solo Leveling/i })).toBeTruthy();

    // Tonight's Pick open and dismiss
    fireEvent.click(screen.getByRole('button', { name: /Tonight's Pick/i }));
    expect(screen.getByRole('region', { name: /Tonight's pick/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Dismiss tonight's pick/i }));
    expect(screen.queryByRole('region', { name: /Tonight's pick/i })).toBeNull();
  });
});
