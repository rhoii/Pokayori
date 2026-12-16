import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { HomeClient } from '../catalog/HomeClient';
import { ExploreClient } from '../catalog/ExploreClient';
import { ShelfProvider } from '@/lib/store/shelfStore';
import { CURATED_STORIES } from '@/data/curatedCatalog';

const replaceMock = vi.fn();
const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: pushMock }),
  useSearchParams: () => new URLSearchParams(),
}));

describe('Phase 03 — Cozy Home & Mood Discovery', () => {
  beforeEach(() => {
    window.localStorage.clear();
    replaceMock.mockReset();
    pushMock.mockReset();
    vi.restoreAllMocks();
  });

  it('renders HomeClient mood tabs and switches displayed stories', () => {
    const featured = CURATED_STORIES.slice(0, 4);
    render(
      <ShelfProvider>
        <HomeClient stories={CURATED_STORIES} featuredStories={featured} bridges={[]} />
      </ShelfProvider>
    );

    expect(screen.getByRole('tab', { name: 'Movies' })).toHaveAttribute('aria-selected', 'true');

    const thrillerTab = screen.getByRole('tab', { name: /2 AM Plot Twists/i });
    fireEvent.click(thrillerTab);
    expect(thrillerTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('heading', { name: 'Parasite' }).length).toBeGreaterThan(0);
  });

  it('filters ExploreClient by medium and shows empty state when no results match', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.includes('q=zzzznotfound')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ items: [] }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            items: CURATED_STORIES.filter((s) => s.mediaType === 'manhwa'),
          }),
        });
      })
    );

    render(
      <ShelfProvider>
        <ExploreClient initialStories={CURATED_STORIES} />
      </ShelfProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Format' }), { target: { value: 'manhwa' } });

    await waitFor(() => {
      expect(screen.getByText("Omniscient Reader's Viewpoint")).toBeInTheDocument();
    });

    const searchInput = screen.getByRole('searchbox', { name: /Search Pokayori catalog/i });
    fireEvent.change(searchInput, { target: { value: 'zzzznotfound' } });

    await waitFor(
      () => {
        expect(screen.getByText(/No stories matched that exact vibe/i)).toBeInTheDocument();
      },
      { timeout: 1500 }
    );
  });
});
