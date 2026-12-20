import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShelfProvider } from '@/lib/store/shelfStore';
import { ToastProvider } from '@/components/ui/Toast';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { StoryGallery } from './StoryGallery';

const story = { ...CURATED_STORIES[0], id: 'quick-story', title: 'Quick Story',
  bannerImage: 'https://example.com/banner.jpg', coverImage: 'https://example.com/cover.jpg',
  synopsis: 'A story synopsis.', genres: ['Adventure'] };
const second = { ...story, id: 'second-story', title: 'Second Story' };

function renderGallery() {
  return render(<ToastProvider><ShelfProvider><StoryGallery stories={[story, second]} /></ShelfProvider></ToastProvider>);
}

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('featured quick details', () => {
  it('opens on request, saves, navigates and restores focus without changing the gallery', async () => {
    renderGallery();
    const gallery = screen.getByRole('region', { name: 'Featured story gallery' });
    const trigger = within(gallery).getByRole('button', { name: 'Details' });
    fireEvent.mouseEnter(trigger);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Quick details' });
    expect(within(dialog).getByRole('heading', { name: 'Quick Story' })).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'View Story' })).toHaveAttribute('href', '/story/quick-story');
    expect(within(dialog).getByRole('link', { name: /Watch|Read/ })).toHaveAttribute('href', '/story/quick-story?open=1');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Saved' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(within(gallery).getByRole('button', { name: 'Details' })).toBe(trigger);
  });

  it('keeps keyboard focus inside the dialog', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
    renderGallery();
    fireEvent.click(within(screen.getByRole('region', { name: 'Featured story gallery' }))
      .getByRole('button', { name: 'Details' }));
    const dialog = screen.getByRole('dialog', { name: 'Quick details' });
    const first = within(dialog).getByRole('button', { name: 'Close quick details' });
    const last = within(dialog).getByRole('link', { name: 'View Story' });
    await waitFor(() => expect(document.activeElement).toBe(first));
    last.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('opens from mobile artwork and closes on the backdrop', () => {
    const { container } = renderGallery();
    const mobile = container.querySelector('.no-scrollbar') as HTMLElement;
    fireEvent.click(within(mobile).getByRole('button', { name: 'Details for Second Story' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Second Story' })).toBeTruthy();
    fireEvent.click(dialog);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps available data visible when fetching details fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<ToastProvider><ShelfProvider><StoryGallery stories={[{ ...story, bannerImage: null }]} /></ShelfProvider></ToastProvider>);
    const gallery = screen.getByRole('region', { name: 'Featured story gallery' });
    fireEvent.click(within(gallery).getByRole('button', { name: 'Details' }));
    expect(await screen.findByText('Additional details are unavailable right now.')).toBeTruthy();
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Quick Story' })).toBeTruthy();
  });
});
