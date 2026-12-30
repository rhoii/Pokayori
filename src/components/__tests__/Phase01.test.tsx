import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { ThemeProvider, THEME_STORAGE_KEY, useTheme } from '../layout/ThemeProvider';
import { SafeCoverImage } from '../ui/SafeCoverImage';
import { AppShell } from '../layout/AppShell';

vi.mock('next/navigation', () => ({
  usePathname: () => '/explore',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe('Phase 01 — Cozy Foundation & Design System', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('toggles between all 3 cozy themes and persists to localStorage', () => {
    function ThemeProbe() {
      const { setTheme } = useTheme();
      return (
        <>
          <button type="button" onClick={() => setTheme('warm-sepia')}>Switch to Warm Sepia theme</button>
          <button type="button" onClick={() => setTheme('sunlit-paper')}>Switch to Sunlit Paper theme</button>
        </>
      );
    }

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    const sepiaBtn = screen.getByRole('button', { name: /Switch to Warm Sepia theme/i });
    fireEvent.click(sepiaBtn);

    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('warm-sepia');
    expect(document.documentElement.getAttribute('data-theme')).toBe('warm-sepia');

    const paperBtn = screen.getByRole('button', { name: /Switch to Sunlit Paper theme/i });
    fireEvent.click(paperBtn);

    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('sunlit-paper');
    expect(document.documentElement.getAttribute('data-theme')).toBe('sunlit-paper');
  });

  it('renders cozy fallback when SafeCoverImage src is missing or errors', () => {
    const { rerender } = render(
      <SafeCoverImage src={null} alt="Spirited Away" mediaType="movie" />
    );
    expect(screen.getByRole('img', { name: 'Spirited Away' })).toBeInTheDocument();

    rerender(
      <SafeCoverImage
        src="https://example.com/broken.jpg"
        alt="Frieren"
        mediaType="anime"
      />
    );
    const img = screen.getByAltText('Frieren');
    fireEvent.error(img);
    expect(screen.getByRole('img', { name: 'Frieren' })).toBeInTheDocument();
  });

  it('renders AppShell navigation links with active state', () => {
    render(
      <ThemeProvider>
        <AppShell>
          <div>Page Content</div>
        </AppShell>
      </ThemeProvider>
    );

    const exploreLinks = screen.getAllByRole('link', { name: /Explore/i });
    expect(exploreLinks.length).toBeGreaterThan(0);
    expect(exploreLinks[0]).toHaveAttribute('href', '/explore');
    expect(exploreLinks[0]).toHaveAttribute('aria-current', 'page');
  });

  it('opens the sidebar theme selector and saves the selected theme', () => {
    render(<ThemeProvider><AppShell><div>Page Content</div></AppShell></ThemeProvider>);
    const sidebar = within(screen.getByRole('complementary', { name: 'Pokayori sidebar' }));
    expect(sidebar.getByRole('button', { name: 'Search Pokayori' })).toBeInTheDocument();
    fireEvent.click(sidebar.getByRole('button', { name: 'Choose theme' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Sunlit Paper' }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('sunlit-paper');
    expect(screen.queryByRole('menu', { name: 'Choose theme' })).not.toBeInTheDocument();
  });
});
