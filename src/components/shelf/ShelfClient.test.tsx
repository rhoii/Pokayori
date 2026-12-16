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

  it('switches between Shelf and List views and persists preference', () => {
    renderShelf();

    expect(screen.getByRole('button', { name: /Shelf/i })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /List/i }));
    expect(screen.getByRole('button', { name: /List/i })).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('pokayori:shelf:view')).toBe('ledger');
  });

  it('filters by status ribbon, syncs favorites, and supports inline progress jump', () => {
    renderShelf();

    // Favorite Solo Leveling and filter by Favorites
    fireEvent.click(screen.getByRole('button', { name: /Favorite Solo Leveling/i }));
    expect(getFavoriteIds().has('solo-leveling-manhwa')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /^Favorites\s+1$/i }));
    expect(screen.getAllByRole('link', { name: 'Solo Leveling' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: "Frieren: Beyond Journey's End" })).toBeNull();

    // Switch to List and jump progress inline with Enter
    fireEvent.click(screen.getByRole('button', { name: /List/i }));
    fireEvent.click(screen.getByRole('button', { name: /Jump progress for Solo Leveling/i }));
    const input = screen.getByLabelText('Set progress for Solo Leveling');
    fireEvent.change(input, { target: { value: '45' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(screen.getByText('45 / 201 ch')).toBeTruthy();
  });

  it("reveals Tonight's Pick shuffle and supports remove with Undo", () => {
    renderShelf();

    fireEvent.click(screen.getByRole('button', { name: /Tonight's Pick/i }));
    expect(screen.getByRole('region', { name: /Tonight's pick/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Dismiss tonight's pick/i }));
    expect(screen.queryByRole('region', { name: /Tonight's pick/i })).toBeNull();

    // Edit Solo Leveling, remove it, and restore via Undo
    fireEvent.click(screen.getByRole('button', { name: /Edit Solo Leveling/i }));
    fireEvent.click(screen.getByRole('button', { name: /Remove Solo Leveling from shelf/i }));
    expect(screen.queryByText('Solo Leveling')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Undo/i }));
    expect(screen.getAllByRole('link', { name: 'Solo Leveling' }).length).toBeGreaterThan(0);
  });
});
