import { describe, expect, it } from 'vitest';
import { compartmentSpan, compartmentWidth } from './ShelfBookcase';
import type { ShelfEntry } from '@/types/story';

const entry: ShelfEntry = {
  storyId: 'one', title: 'One', mediaType: 'manga', coverImage: null,
  unitLabel: 'ch', totalUnits: null, progress: 0, status: 'plan_to',
  rating: null, note: '', customListIds: [], updatedAt: '2026-01-01',
};

describe('bookcase composition', () => {
  it('sizes small compartments to their contents and caps growing ones', () => {
    expect(compartmentWidth([entry])).toBe(270);
    expect(compartmentWidth(Array.from({ length: 20 }, (_, i) => ({ ...entry, storyId: String(i) })))).toBe(560);
  });

  it('gives larger collections more width and stacks on narrow screens', () => {
    const small = [entry];
    const large = Array.from({ length: 20 }, (_, i) => ({ ...entry, storyId: String(i) }));
    expect(compartmentSpan(small, 1000, true)).toBe(4);
    expect(compartmentSpan(large, 1000, true)).toBe(8);
    expect(compartmentSpan(small, 700, true)).toBe(5);
    expect(compartmentSpan(large, 700, true)).toBe(7);
    expect(compartmentSpan(small, 700)).toBe(6);
    expect(compartmentSpan(small, 360)).toBe(12);
    expect(compartmentSpan(large, 360, true)).toBe(12);
  });
});
