import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  SHELF_STORAGE_KEY,
  ShelfProvider,
  useShelf,
  validateShelfPayload,
} from '@/lib/store/shelfStore';
import { ShelfClient } from '../shelf/ShelfClient';
import { CURATED_STORIES } from '@/data/curatedCatalog';

function StoreHarness() {
  const shelf = useShelf();
  const frieren = CURATED_STORIES.find((s) => s.id === 'frieren-anime')!;
  const orv = CURATED_STORIES.find((s) => s.id === 'omniscient-reader-manhwa')!;

  return (
    <div>
      <button onClick={() => shelf.upsertFromStory(frieren, 'in_progress')}>Add Frieren</button>
      <button onClick={() => shelf.upsertFromStory(orv, 'in_progress')}>Add ORV</button>
      <button onClick={() => shelf.incrementProgress('frieren-anime')}>Inc Frieren</button>
      <button onClick={() => shelf.decrementProgress('frieren-anime')}>Dec Frieren</button>
      <button onClick={() => shelf.incrementProgress('omniscient-reader-manhwa')}>Inc ORV</button>
      <div data-testid="count">{shelf.entries.length}</div>
      <div data-testid="frieren-prog">{shelf.getEntry('frieren-anime')?.progress ?? -1}</div>
      <div data-testid="orv-prog">{shelf.getEntry('omniscient-reader-manhwa')?.progress ?? -1}</div>
    </div>
  );
}

describe('Phase 05 — Personal Shelf & Progress Tracker', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('prevents duplicates, enforces 0 floor, and supports null totalUnits (ongoing manhwa)', () => {
    render(
      <ShelfProvider>
        <StoreHarness />
      </ShelfProvider>
    );

    fireEvent.click(screen.getByText('Add Frieren'));
    fireEvent.click(screen.getByText('Add Frieren'));
    expect(screen.getByTestId('count').textContent).toBe('1');

    fireEvent.click(screen.getByText('Dec Frieren'));
    expect(screen.getByTestId('frieren-prog').textContent).toBe('0');

    fireEvent.click(screen.getByText('Add ORV'));
    fireEvent.click(screen.getByText('Inc ORV'));
    fireEvent.click(screen.getByText('Inc ORV'));
    expect(screen.getByTestId('orv-prog').textContent).toBe('2');
  });

  it('recovers safely from corrupted localStorage without crashing', () => {
    window.localStorage.setItem(SHELF_STORAGE_KEY, '{corrupted-json!!!');
    render(
      <ShelfProvider>
        <ShelfClient />
      </ShelfProvider>
    );
    expect(screen.getByText(/Your cozy shelf is empty/i)).toBeInTheDocument();
  });

  it('validates shelf JSON backup schema strictly', () => {
    expect(validateShelfPayload({ entries: 'not-an-array' })).toBeNull();
    expect(validateShelfPayload({ entries: [{ storyId: '', title: 'Bad' }] })).toBeNull();

    const valid = validateShelfPayload({
      version: 1,
      entries: [
        {
          storyId: 'parasite-movie',
          title: 'Parasite',
          mediaType: 'movie',
          coverImage: null,
          unitLabel: 'min',
          totalUnits: 132,
          progress: 999, // should clamp to 132
          status: 'completed',
          rating: 5,
          note: 'Masterpiece',
          customListIds: [],
          updatedAt: '2026-12-04T00:00:00.000Z',
        },
      ],
      customLists: [{ id: 'l1', name: 'Favorites', createdAt: '2026-12-04T00:00:00.000Z' }],
    });

    expect(valid).not.toBeNull();
    expect(valid?.entries[0].progress).toBe(132);
    expect(valid?.customLists[0].name).toBe('Favorites');
  });

  it('creates custom lists and filters tracked entries on ShelfClient', () => {
    window.localStorage.setItem(
      SHELF_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        entries: [
          {
            storyId: 'frieren-anime',
            title: "Frieren: Beyond Journey's End",
            mediaType: 'anime',
            coverImage: null,
            unitLabel: 'eps',
            totalUnits: 28,
            progress: 10,
            status: 'in_progress',
            rating: 5,
            note: '',
            customListIds: [],
            updatedAt: '2026-12-04T00:00:00.000Z',
          },
        ],
        customLists: [],
      })
    );

    render(
      <ShelfProvider>
        <ShelfClient />
      </ShelfProvider>
    );

    expect(
      screen.getByRole('link', { name: "Frieren: Beyond Journey's End" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Read' }));
    expect(screen.queryByText(/Frieren/)).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Watch' }));
    fireEvent.click(screen.getByRole('button', { name: /Increase progress/ }));
    expect(screen.getByText('11 / 28 eps')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Manage' }));
    const listInput = screen.getByLabelText(/New custom list name/i);
    fireEvent.change(listInput, { target: { value: 'Rainy Sunday' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(screen.getByRole('button', { name: 'Rainy Sunday' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rainy Sunday' }));
    expect(screen.getByText('No titles match these filters.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    fireEvent.click(screen.getByRole('button', { name: /Edit Frieren/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Rainy Sunday' }));
    fireEvent.change(screen.getByLabelText(/Personal note/), { target: { value: 'Next episode' } });
    fireEvent.click(screen.getByRole('button', { name: /Done editing/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByLabelText('Custom list'), { target: { value: screen.getByRole('option', { name: 'Rainy Sunday' }).getAttribute('value') } });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Next episode' } });
    expect(screen.getByRole('link', { name: /Frieren/ })).toBeInTheDocument();
  });
});
