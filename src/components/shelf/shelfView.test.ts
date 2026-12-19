import { beforeEach, describe, expect, it } from 'vitest';
import type { ShelfEntry } from '@/types/story';
import { bookDimensions, groupShelfFormats, hasResumeProgress, matchesShelfCategory, packShelfRows, shelfProgress, shelfResumeUrl } from './shelfView';
import { classifyDisplayCategory } from '@/lib/catalog/classification';
import { validateShelfPayload } from '@/lib/store/shelfStore';

const entry: ShelfEntry = {
  storyId: 'example', title: 'Example', mediaType: 'anime', coverImage: null,
  unitLabel: 'eps', totalUnits: 12, progress: 0, status: 'plan_to', rating: null,
  note: '', customListIds: [], updatedAt: '2026-01-01',
};

beforeEach(() => localStorage.clear());

describe('shelf views', () => {
  it('groups each story once using shared formats and keeps unknown animation separate', () => {
    const cn = { ...entry, storyId: 'cn' };
    const jp = { ...entry, storyId: 'jp', displayCategory: 'anime' as const };
    const unknown = { ...entry, storyId: 'unknown' };
    const category = classifyDisplayCategory({ mediaType: 'anime', originalLanguage: 'CN', source: 'anilist' });
    const groups = groupShelfFormats([cn, jp, cn, unknown], { cn: category });
    expect(groups.map(group => [group.id, group.entries.map(item => item.storyId)]))
      .toEqual([['anime', ['jp']], ['donghua', ['cn']], ['unclassified', ['unknown']]]);
    const saved = validateShelfPayload({ entries: [{ ...cn, displayCategory: 'donghua' }] });
    expect(saved?.entries[0].displayCategory).toBe('donghua');
    expect(validateShelfPayload(saved)?.entries[0].storyId).toBe('cn');
  });

  it('packs real books in order without exceeding the available shelf width', () => {
    const books = Array.from({ length: 18 }, (_, i) => ({ ...entry, storyId: 'book-' + i }));
    const rows = packShelfRows(books, 250);
    expect(rows.flat()).toEqual(books);
    expect(rows.length).toBeGreaterThan(packShelfRows(books, 500).length);
    for (const row of rows) {
      const width = row.reduce((total, book) => total + bookDimensions(book.storyId).width, 0) + (row.length - 1) * 3;
      expect(width).toBeLessThanOrEqual(250);
    }
    expect(bookDimensions('book-1')).toEqual(bookDimensions('book-1'));
    expect(new Set(books.map(book => bookDimensions(book.storyId).height)).size).toBeGreaterThan(1);
    expect(packShelfRows([], 250)).toEqual([]);
  });

  it('filters statuses and formats without changing saved data', () => {
    expect(matchesShelfCategory(entry, 'saved')).toBe(true);
    expect(matchesShelfCategory(entry, 'in_progress')).toBe(false);
    expect(matchesShelfCategory({ ...entry, status: 'in_progress' }, 'in_progress')).toBe(false);
    expect(matchesShelfCategory({ ...entry, status: 'in_progress', progress: 2 }, 'in_progress')).toBe(true);
    expect(matchesShelfCategory({ ...entry, mediaType: 'manga', status: 'in_progress', progress: 2 }, 'in_progress')).toBe(true);
    expect(matchesShelfCategory({ ...entry, status: 'paused' }, 'in_progress')).toBe(false);
    expect(localStorage.length).toBe(0);
    expect(hasResumeProgress({ ...entry, status: 'in_progress' })).toBe(false);
  });

  it('uses the saved episode position and retains the reader and player resume route', () => {
    localStorage.setItem('pokayori:play:example:episode', '4');
    localStorage.setItem('pokayori:watch-progress:example', JSON.stringify({
      '1:4': { status: 'in_progress', progress: 0.4 },
    }));
    expect(hasResumeProgress(entry)).toBe(true);
    expect(shelfProgress(entry, true)).toEqual({ label: 'Episode 4', percent: 40 });
    expect(shelfResumeUrl(entry)).toBe('/story/example?open=1');
    expect(hasResumeProgress({ ...entry, status: 'completed' })).toBe(false);
  });

  it('shows saved chapter identity without inventing a percentage', () => {
    const manga = { ...entry, mediaType: 'manga' as const, unitLabel: 'ch' as const };
    localStorage.setItem('pokayori:chapter:example', 'source-id');
    localStorage.setItem('pokayori:chapter:example:resume-number', '12.5');
    expect(hasResumeProgress(manga)).toBe(true);
    expect(shelfProgress(manga, true)).toEqual({ label: 'Chapter 12.5', percent: null });
  });

  it('shares unfinished progress detection for episodes, movies, chapters and saved entries', () => {
    localStorage.setItem('pokayori:watch-progress:example', JSON.stringify({
      '1:4': { status: 'in_progress', progress: 0.59 },
    }));
    const movie = { ...entry, storyId: 'film', mediaType: 'movie' as const, unitLabel: 'min' as const };
    const manga = { ...entry, storyId: 'book', mediaType: 'manga' as const, unitLabel: 'ch' as const };
    localStorage.setItem('pokayori:play:film:1:1', '120');
    localStorage.setItem('pokayori:chapter:book', 'chapter-id');
    const cases = [entry, movie, manga, { ...manga, mediaType: 'manhwa' as const },
      { ...entry, storyId: 'saved', progress: 2 }];
    for (const item of cases) {
      expect(hasResumeProgress(item)).toBe(true);
      expect(matchesShelfCategory(item, 'in_progress')).toBe(true);
      expect(matchesShelfCategory(item, 'saved')).toBe(false);
      expect(matchesShelfCategory({ ...item, status: 'completed' }, 'completed')).toBe(true);
      expect(matchesShelfCategory({ ...item, status: 'completed' }, 'in_progress')).toBe(false);
      expect(matchesShelfCategory({ ...item, status: 'paused' }, 'in_progress')).toBe(false);
    }
    expect(matchesShelfCategory({ ...entry, storyId: 'zero' }, 'in_progress')).toBe(false);
    expect(matchesShelfCategory({ ...entry, storyId: 'zero' }, 'saved')).toBe(true);
  });
});
