import { describe, expect, it } from 'vitest';
import { compartmentSpan, compartmentWidth } from './ShelfBookcase';
import { hasResumeProgress, shelfPlaybackDetail, shelfProgress } from './shelfView';
import type { ShelfEntry } from '@/types/story';

const entry: ShelfEntry = {
  storyId: 'example', title: 'Example', mediaType: 'tv', coverImage: null,
  unitLabel: 'eps', totalUnits: 12, progress: 0, status: 'plan_to', rating: null,
  note: '', customListIds: [], updatedAt: '2026-01-01',
};

describe('shelf layout and playback details', () => {
  it('gives larger collections more space and stacks narrow shelves', () => {
    const books = Array.from({ length: 8 }, (_, i) => ({ ...entry, storyId: 'book-' + i }));
    expect(compartmentWidth(books)).toBeGreaterThan(compartmentWidth(books.slice(0, 1)));
    expect(compartmentSpan(books, 1000, true)).toBeGreaterThan(compartmentSpan(books.slice(0, 1), 1000, true));
    expect(compartmentSpan(books, 400, true)).toBe(12);
  });

  it('shows the selected episode time and real percentage without mixing seasons', () => {
    localStorage.clear();
    localStorage.setItem('pokayori:play:example:season', '2');
    localStorage.setItem('pokayori:play:example:episode', '3');
    localStorage.setItem('pokayori:watch-progress:example', JSON.stringify({
      '1:1': { status: 'in_progress', seconds: 60, duration: 600 },
      '2:3': { status: 'in_progress', seconds: 182, duration: 1000 },
    }));
    expect(shelfProgress(entry, true)).toEqual({ label: 'Season 2 \u00b7 Episode 3', percent: 18 });
    expect(shelfPlaybackDetail(entry)).toBe('3:02 / 16:40');
  });

  it('uses stored movie seconds even without a legacy position and handles unknown duration', () => {
    localStorage.clear();
    const movie = { ...entry, mediaType: 'movie' as const, unitLabel: 'min' as const };
    localStorage.setItem('pokayori:watch-progress:example', JSON.stringify({
      '1:1': { status: 'in_progress', seconds: 182 },
    }));
    expect(hasResumeProgress(movie)).toBe(true);
    expect(shelfProgress(movie, true)).toEqual({ label: '3:02', percent: null });
  });
});
