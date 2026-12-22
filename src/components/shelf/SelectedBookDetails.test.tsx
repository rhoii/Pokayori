import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { SelectedBookDetails } from './SelectedBookDetails';
import type { ShelfEntry } from '@/types/story';

const entry: ShelfEntry = {
  storyId: 'test-manga', title: 'Test manga', mediaType: 'manga', coverImage: null,
  unitLabel: 'ch', totalUnits: 20, progress: 4, status: 'in_progress', rating: 3,
  note: '', customListIds: [], updatedAt: '2026-01-01',
};

afterEach(cleanup);

describe('shelf story preview', () => {
  it('exposes story actions, ratings, status and confirmed management', () => {
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    const actions = { onClose: vi.fn(), onToggleFavorite: vi.fn(), onUpdateStatus: vi.fn(),
      onSetRating: vi.fn(), onResetProgress: vi.fn(), onRemove: vi.fn() };
    const props = { anchor, keyboardSelection: true, entry, coverUrl: null, year: 2024,
      synopsis: 'A short synopsis.', isFavorite: false, mounted: false, ...actions };
    const view = render(<SelectedBookDetails {...props} />);
    const dialog = screen.getByRole('dialog', { name: 'Story selection for Test manga' });
    expect(within(dialog).getByText('A short synopsis.')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Read' })).toHaveAttribute('href', '/story/test-manga?open=1');
    expect(within(dialog).getByRole('link', { name: 'View story' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Test manga to favorites' }));
    expect(actions.onToggleFavorite).toHaveBeenCalledOnce();
    fireEvent.click(within(dialog).getByRole('button', { name: /Rate Test manga 4/ }));
    expect(actions.onSetRating).toHaveBeenCalledWith(4);
    fireEvent.click(within(dialog).getByRole('button', { name: /Rate Test manga 3/ }));
    expect(actions.onSetRating).toHaveBeenCalledWith(null);
    const manage = within(dialog).getByRole('button', { name: 'Manage Test manga' });
    fireEvent.click(manage);
    expect(manage).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(manage);
    expect(manage).toHaveAttribute('aria-expanded', 'false');
    expect(within(dialog).queryByRole('button', { name: 'Reading' })).not.toBeInTheDocument();
    fireEvent.click(manage);
    expect(within(dialog).getByRole('button', { name: 'Reading' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(dialog).getByRole('button', { name: 'On hold' }));
    expect(actions.onUpdateStatus).toHaveBeenCalledWith('paused');
    fireEvent.click(manage);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset progress' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm reset progress?' }));
    expect(actions.onResetProgress).toHaveBeenCalledOnce();
    fireEvent.click(manage);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove Test manga from shelf' }));
    expect(actions.onRemove).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove Test manga from shelf' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm removal' }));
    expect(actions.onRemove).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(actions.onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(actions.onClose).toHaveBeenCalledOnce();
    view.unmount();
    anchor.remove();
  });
});
