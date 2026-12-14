import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ShelfProvider, useShelf } from '@/lib/store/shelfStore';
import { ThemeProvider } from '@/components/layout/ThemeProvider';
import { AppShell } from '@/components/layout/AppShell';
import NotFound from '@/app/not-found';
import GlobalError from '@/app/error';
import { CURATED_STORIES } from '@/data/curatedCatalog';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

function EndToEndShelfHarness() {
  const shelf = useShelf();
  const lookBackManga = CURATED_STORIES.find((s) => s.id === 'look-back-manga')!; // totalUnits: 1

  return (
    <div>
      <button onClick={() => shelf.upsertFromStory(lookBackManga, 'in_progress')}>
        Track Look Back
      </button>
      <button onClick={() => shelf.incrementProgress('look-back-manga')}>
        Complete Look Back
      </button>
      <button
        onClick={() => {
          const exported = shelf.exportShelfJson();
          // First test rejecting malformed JSON (must NOT wipe shelf)
          const bad = shelf.importShelfJson('{broken');
          if (bad.ok) throw new Error('Should have rejected invalid JSON');
          // Now restore valid exported JSON
          const ok = shelf.importShelfJson(exported);
          if (!ok.ok) throw new Error('Should have imported valid JSON');
        }}
      >
        Roundtrip Backup
      </button>
      <span data-testid="status">{shelf.getEntry('look-back-manga')?.status ?? 'none'}</span>
      <span data-testid="count">{shelf.entries.length}</span>
    </div>
  );
}

describe('Phase 06 — Polish, Accessibility & Final E2E Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('auto-completes when reaching totalUnits and safely round-trips JSON export/import', () => {
    render(
      <ShelfProvider>
        <EndToEndShelfHarness />
      </ShelfProvider>
    );

    fireEvent.click(screen.getByText('Track Look Back'));
    expect(screen.getByTestId('status').textContent).toBe('in_progress');

    fireEvent.click(screen.getByText('Complete Look Back'));
    expect(screen.getByTestId('status').textContent).toBe('completed');

    fireEvent.click(screen.getByText('Roundtrip Backup'));
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('status').textContent).toBe('completed');
  });

  it('includes a Skip to main content link for keyboard accessibility', () => {
    render(
      <ThemeProvider>
        <ShelfProvider>
          <AppShell>
            <div>Main Content</div>
          </AppShell>
        </ShelfProvider>
      </ThemeProvider>
    );

    const skipLink = screen.getByRole('link', { name: /Skip to main content/i });
    expect(skipLink).toHaveAttribute('href', '#main-content');
  });

  it('renders cozy NotFound and GlobalError recovery UI cleanly', () => {
    const reset = vi.fn();
    const { rerender } = render(<NotFound />);
    expect(screen.getByText(/This shelf is quiet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Return Home/i })).toHaveAttribute('href', '/');

    rerender(<GlobalError error={new Error('Demo network hiccup')} reset={reset} />);
    expect(screen.getByText(/Demo network hiccup/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
