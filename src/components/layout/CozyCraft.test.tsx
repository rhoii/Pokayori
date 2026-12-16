import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QuickSearchModal } from './QuickSearchModal';
import { CatalogTabs } from '@/components/catalog/CatalogTabs';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { formatLanguageName } from '@/components/story/StoryHubClient';
import { ShelfProvider, SHELF_STORAGE_KEY } from '@/lib/store/shelfStore';

const pushMock = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

describe('Cozy Craft & Interactive Motion Upgrade', () => {
  beforeEach(() => {
    localStorage.clear();
    pushMock.mockReset();
  });

  it('QuickSearchModal shows shelf matches, navigates with keyboard Enter, and closes on Escape', () => {
    localStorage.setItem(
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
            finalTotal: true,
            progress: 4,
            status: 'in_progress',
            rating: null,
            note: '',
            customListIds: [],
            updatedAt: '2026-12-16T00:00:00.000Z',
          },
        ],
        customLists: [],
      })
    );

    const onClose = vi.fn();
    render(
      <ShelfProvider>
        <QuickSearchModal open onClose={onClose} />
      </ShelfProvider>
    );

    expect(screen.getByRole('dialog', { name: /Quick search Pokayori/i })).toBeTruthy();
    expect(screen.getByText("Frieren: Beyond Journey's End")).toBeTruthy();

    const input = screen.getByLabelText('Quick search query');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(pushMock).toHaveBeenCalledWith('/story/frieren-anime');
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('CatalogTabs switches tabs via click and ArrowRight keyboard navigation', () => {
    const onSelect = vi.fn();
    const tabs = [
      { id: 'all', label: 'All Stories' },
      { id: 'watch', label: 'Watch' },
      { id: 'read', label: 'Read' },
    ];
    render(<CatalogTabs label="Browse" panelId="test-panel" tabs={tabs} active={0} onSelect={onSelect} />);

    const first = screen.getByRole('tab', { name: 'All Stories' });
    expect(first).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('SafeCoverImage shows shimmer while loading and reveals smoothly on load', () => {
    const { container } = render(
      <SafeCoverImage src="https://example.com/poster.jpg" alt="Test Poster" mediaType="movie" />
    );

    const img = screen.getByAltText('Test Poster');
    expect(img.className).toContain('opacity-0');
    expect(container.querySelector('.pk-shimmer')).toBeTruthy();

    fireEvent.load(img);
    expect(img.className).toContain('opacity-100');
    expect(container.querySelector('.pk-shimmer')).toBeNull();
  });

  it('formatLanguageName converts ISO language codes to readable names', () => {
    expect(formatLanguageName('en')).toBe('English');
    expect(formatLanguageName('ja')).toBe('Japanese');
    expect(formatLanguageName('es')).toBe('Spanish');
    expect(formatLanguageName('ko')).toBe('Korean');
  });
});
