import { describe, expect, it } from 'vitest';
import { compartmentSpan, planShelfLayout, shelfColumns } from './ShelfBookcase';
import type { ShelfEntry } from '@/types/story';

const entry: ShelfEntry = {
  storyId: 'one', title: 'One', mediaType: 'manga', coverImage: null,
  unitLabel: 'ch', totalUnits: null, progress: 0, status: 'plan_to',
  rating: null, note: '', customListIds: [], updatedAt: '2026-01-01',
};

describe('bookcase composition', () => {
  it('uses a consistent responsive column grid', () => {
    expect([360, 579, 580, 850, 1100, 1600].map(shelfColumns)).toEqual([1, 1, 2, 3, 4, 4]);
  });

  it('gives larger collections more width and stacks on narrow screens', () => {
    const small = [entry];
    const large = Array.from({ length: 20 }, (_, i) => ({ ...entry, storyId: String(i) }));
    expect(compartmentSpan(small, 1200, true)).toBe(1);
    expect(compartmentSpan(large, 1200, true)).toBe(3);
    expect(compartmentSpan(small, 700, true)).toBe(1);
    expect(compartmentSpan(large, 700, true)).toBe(1);
    expect(compartmentSpan(large, 700)).toBe(2);
    expect(compartmentSpan(small, 360)).toBe(1);
    expect(compartmentSpan(large, 360, true)).toBe(1);
  });
  it('fills balanced rows for small and large collections without trailing columns', () => {
    for (const counts of [[1, 1, 2, 1, 1], [4, 3, 18, 9, 7]]) {
      const groups = counts.map((count, id) => ({
        id, entries: Array.from({ length: count }, () => entry),
      }));
      const layout = planShelfLayout(groups, 1200);
      expect(layout).toHaveLength(5);
      expect(layout[0].group.entries.length).toBe(Math.max(...counts));
      if (Math.max(...counts) < 4) {
        expect(layout.slice(0, 3).reduce((sum, bay) => sum + bay.span, 0)).toBe(4);
        expect(layout.slice(3).reduce((sum, bay) => sum + bay.span, 0)).toBe(4);
      } else {
        expect(layout.filter(bay => bay.group.entries.length >= 4).every(bay => bay.span === 2)).toBe(true);
      }
      expect(planShelfLayout(groups, 390).every(bay => bay.span === 1)).toBe(true);
    }
  });
});
