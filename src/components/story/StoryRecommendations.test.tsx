import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { StoryRecommendations } from './StoryRecommendations';

const shelf = vi.hoisted(() => ({
  getEntry: vi.fn(),
  upsertFromStory: vi.fn(),
  removeEntry: vi.fn(),
  mounted: true,
}));
vi.mock('@/lib/store/shelfStore', () => ({ useShelf: () => shelf }));

describe('StoryRecommendations', () => {
  it('links covers and saves or removes the corresponding story', () => {
    const story = CURATED_STORIES[0];
    shelf.getEntry.mockReturnValue(undefined);
    const { rerender } = render(<StoryRecommendations title="More like this" items={[story]} />);
    expect(screen.getAllByRole('link').every(link => link.getAttribute('href') === `/story/${story.id}`)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: `Save ${story.title} to My Shelf` }));
    expect(shelf.upsertFromStory).toHaveBeenCalledWith(story, 'plan_to');
    shelf.getEntry.mockReturnValue({ storyId: story.id });
    rerender(<StoryRecommendations title="More like this" items={[story]} />);
    fireEvent.click(screen.getByRole('button', { name: `Remove ${story.title} from My Shelf` }));
    expect(shelf.removeEntry).toHaveBeenCalledWith(story.id);
  });
});
