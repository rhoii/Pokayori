import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ShelfProvider, useShelf } from '@/lib/store/shelfStore';
import { ToastProvider } from '@/components/ui/Toast';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';

function ShelfUndoHarness() {
  const { entries, upsertFromStory, removeEntry } = useShelf();
  const story = CURATED_STORIES[0];
  return (
    <div>
      <button type="button" onClick={() => upsertFromStory(story)}>
        Save Story
      </button>
      <button type="button" onClick={() => removeEntry(story.id)}>
        Remove Story
      </button>
      <span data-testid="count">{entries.length}</span>
      <span data-testid="status">{entries[0]?.status ?? 'none'}</span>
    </div>
  );
}

describe('Phase 6 — Release Readiness Regression Checks', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults quick-saved titles to plan_to and supports one-click Undo after removal', () => {
    render(
      <ToastProvider>
        <ShelfProvider>
          <ShelfUndoHarness />
        </ShelfProvider>
      </ToastProvider>
    );

    fireEvent.click(screen.getByText('Save Story'));
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('status').textContent).toBe('plan_to');

    fireEvent.click(screen.getByText('Remove Story'));
    expect(screen.getByTestId('count').textContent).toBe('0');

    const undoBtn = screen.getByRole('button', { name: 'Undo' });
    fireEvent.click(undoBtn);
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('status').textContent).toBe('plan_to');
  });

  it('excludes private routes (/api/, /shelf) in robots.ts and lists public routes in sitemap.ts', () => {
    const r = robots();
    const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rule.disallow).toContain('/api/');
    expect(rule.disallow).toContain('/shelf');

    const urls = sitemap().map((item) => item.url);
    expect(urls.some((u) => u.endsWith('/explore'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/watch'))).toBe(false);
    expect(urls.some((u) => u.includes('/story/frieren-anime'))).toBe(true);
  });
});
