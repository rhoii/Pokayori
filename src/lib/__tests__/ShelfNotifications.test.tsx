import React, { StrictMode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/Toast';
import { StoryCard } from '@/components/catalog/StoryCard';
import { ShelfProvider, SHELF_STORAGE_KEY, useShelf } from '@/lib/store/shelfStore';
import { CURATED_STORIES } from '@/data/curatedCatalog';

const story = CURATED_STORIES[0];

function ProgressControls() {
  const { setProgress, setNote, setRating, upsertFromStory, removeEntry } = useShelf();
  return <><button onClick={() => {
    setProgress(story.id, 3);
    setNote(story.id, 'Keep this note');
    setRating(story.id, 4);
  }}>Set progress</button>
    <button onClick={() => { upsertFromStory(story); upsertFromStory(story); }}>Repeat save</button>
    <button onClick={() => { removeEntry(story.id); removeEntry(story.id); }}>Repeat remove</button>
  </>;
}

function renderShelf() {
  return render(<StrictMode><ToastProvider><ShelfProvider>
    <div data-testid="home"><StoryCard story={story} /></div>
    <div data-testid="explore"><StoryCard story={story} /></div>
    <ProgressControls />
  </ShelfProvider></ToastProvider></StrictMode>);
}

function savedEntry() {
  return JSON.parse(localStorage.getItem(SHELF_STORAGE_KEY) || '{"entries":[]}').entries
    .find((entry: { storyId: string }) => entry.storyId === story.id);
}

describe('My Shelf notifications', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('adds once and synchronizes buttons across surfaces, including rapid repeated saves', () => {
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    renderShelf();
    const home = within(screen.getByTestId('home'));
    const explore = within(screen.getByTestId('explore'));
    const save = home.getByRole('button', { name: `Save ${story.title} to My Shelf` });
    fireEvent.click(save);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent(`Added to My Shelf: ${story.title}`);
    expect(explore.getByRole('button', { name: `Remove ${story.title} from My Shelf` })).toHaveAttribute('aria-pressed', 'true');
    expect(writes).toHaveBeenCalledTimes(1);
    expect(savedEntry()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(savedEntry()).toBeUndefined();
    expect(home.getByRole('button', { name: `Save ${story.title} to My Shelf` })).toBeInTheDocument();
  });

  it('removes once and Undo restores the full previous entry and progress', () => {
    renderShelf();
    const home = within(screen.getByTestId('home'));
    fireEvent.click(home.getByRole('button', { name: `Save ${story.title} to My Shelf` }));
    fireEvent.click(screen.getByText('Set progress'));
    const before = savedEntry();
    fireEvent.click(home.getByRole('button', { name: `Remove ${story.title} from My Shelf` }));
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent(`Removed from My Shelf: ${story.title}`);
    expect(savedEntry()).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(savedEntry()).toEqual(before);
    expect(screen.getByRole('status')).toHaveTextContent(`Restored to My Shelf: ${story.title}`);
    expect(within(screen.getByTestId('explore')).getByRole('button', { name: `Remove ${story.title} from My Shelf` })).toBeInTheDocument();
  });

  it('shows an error and keeps the previous state when storage fails', () => {
    renderShelf();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    const home = within(screen.getByTestId('home'));
    fireEvent.click(home.getByRole('button', { name: `Save ${story.title} to My Shelf` }));
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save My Shelf');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(home.getByRole('button', { name: `Save ${story.title} to My Shelf` })).toBeInTheDocument();
  });

  it('ignores repeated mutations before React renders again', () => {
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    renderShelf();
    fireEvent.click(screen.getByText('Repeat save'));
    expect(writes).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    fireEvent.click(screen.getByText('Repeat remove'));
    expect(writes).toHaveBeenCalledTimes(2);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(savedEntry()).toBeTruthy();
  });
});
