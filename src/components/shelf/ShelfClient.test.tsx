import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShelfProvider, SHELF_STORAGE_KEY } from '@/lib/store/shelfStore';
import { ToastProvider } from '@/components/ui/Toast';
import { ShelfClient } from './ShelfClient';
import { getFavoriteIds } from '@/lib/store/personalization';
import { markEpisodeInProgress, markEpisodeWatched } from '@/lib/media/watched';
import { readingProgressKey, saveReadingProgress } from '@/lib/media/readingProgress';
import type { StoryItem } from '@/types/story';

const SEED_SHELF = {
  version: 1,
  entries: [
    {
      storyId: 'solo-leveling-manhwa',
      title: 'Solo Leveling',
      mediaType: 'manhwa',
      coverImage: null,
      unitLabel: 'ch',
      totalUnits: 201,
      finalTotal: true,
      progress: 12,
      status: 'in_progress',
      rating: null,
      note: '',
      customListIds: [],
      updatedAt: '2026-12-16T00:00:00.000Z',
    },
    {
      storyId: 'frieren-anime',
      title: "Frieren: Beyond Journey's End",
      mediaType: 'anime',
      coverImage: null,
      unitLabel: 'eps',
      totalUnits: 28,
      finalTotal: true,
      progress: 0,
      status: 'plan_to',
      rating: 5,
      note: 'Cozy watch',
      customListIds: [],
      updatedAt: '2026-12-16T00:00:00.000Z',
    },
  ],
  customLists: [],
};

function renderShelf() {
  localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify(SEED_SHELF));
  return render(
    <ToastProvider>
      <ShelfProvider>
        <ShelfClient />
      </ShelfProvider>
    </ToastProvider>
  );
}

function selectFormat(name: RegExp) {
  fireEvent.click(within(screen.getByRole('group', { name: 'Shelf formats' })).getByRole('button', { name }));
}

describe('ShelfClient', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders physical bookshelf and filters by saved activity', () => {
    renderShelf();

    expect(screen.getByRole('region', { name: 'Personal bookshelf' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Solo Leveling -/i })).toBeTruthy();
    selectFormat(/Unclassified animation/);
    expect(screen.getByRole('button', { name: /^Frieren: Beyond Journey's End -/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'In Progress' }));
    selectFormat(/Manhwa/);
    expect(screen.getByRole('button', { name: /^Solo Leveling -/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Frieren: Beyond Journey's End -/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    selectFormat(/Unclassified animation/);
    expect(screen.getByRole('button', { name: /^Frieren: Beyond Journey's End -/i })).toBeTruthy();
  });

  it('includes both watching and reading in In Progress and supports arrow navigation', () => {
    localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify({ ...SEED_SHELF, entries: [
      SEED_SHELF.entries[0], { ...SEED_SHELF.entries[1], status: 'in_progress', progress: 1 },
    ] }));
    render(<ShelfProvider><ShelfClient /></ShelfProvider>);
    const all = screen.getByRole('button', { name: 'All', pressed: true });
    all.focus();
    fireEvent.keyDown(all, { key: 'ArrowRight' });
    const progress = screen.getByRole('button', { name: 'In Progress' });
    expect(document.activeElement).toBe(progress);
    fireEvent.click(progress);
    selectFormat(/Manhwa/);
    expect(screen.getByRole('button', { name: /^Solo Leveling -/ })).toBeTruthy();
    selectFormat(/Unclassified animation/);
    expect(screen.getByRole('button', { name: /^Frieren: Beyond Journey's End -/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('button', { name: 'All', pressed: true })).toBeTruthy();
    selectFormat(/Manhwa/);
    expect(screen.getByRole('button', { name: /^Solo Leveling -/ })).toBeTruthy();
  });

  it('filters Continue cards with each existing format tab and keeps the bookshelf in that format', () => {
    const formats = [
      { title: 'Anime story', mediaType: 'anime', displayCategory: 'anime' },
      { title: 'Movie story', mediaType: 'movie', displayCategory: 'movie' },
      { title: 'TV story', mediaType: 'tv', displayCategory: 'tv' },
      { title: 'Donghua story', mediaType: 'anime', displayCategory: 'donghua' },
      { title: 'Manga story', mediaType: 'manga', displayCategory: 'manga' },
      { title: 'Manhwa story', mediaType: 'manhwa', displayCategory: 'manhwa' },
    ] as const;
    const allEntries = formats.map((item, index) => ({
      storyId: 'continue-' + index, title: item.title, mediaType: item.mediaType,
      displayCategory: item.displayCategory, coverImage: null, unitLabel: item.mediaType === 'movie' ? 'min' : item.mediaType === 'manga' || item.mediaType === 'manhwa' ? 'ch' : 'eps',
      totalUnits: 10, progress: 2, status: 'in_progress', rating: null, note: '', customListIds: [], updatedAt: '2026-12-17T00:00:00.000Z',
    }));
    localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify({ version: 1, entries: allEntries, customLists: [] }));
    render(<ToastProvider><ShelfProvider><ShelfClient /></ShelfProvider></ToastProvider>);

    const continueSection = screen.getByRole('region', { name: 'Continue watching and reading' });
    for (const item of formats) {
      selectFormat(new RegExp(item.displayCategory === 'movie' ? 'Movies' : item.displayCategory === 'tv' ? '^TV' : item.displayCategory, 'i'));
      expect(within(continueSection).getByRole('heading', { name: 'Continue (1)' })).toBeTruthy();
      expect(within(continueSection).getByRole('link', { name: new RegExp(item.title) })).toBeTruthy();
      for (const other of formats.filter(candidate => candidate.title !== item.title)) {
        expect(within(continueSection).queryByRole('link', { name: new RegExp(other.title) })).toBeNull();
      }
      expect(within(screen.getByRole('region', { name: 'Personal bookshelf' }))
        .getByRole('button', { name: new RegExp(item.title) })).toBeTruthy();
    }
  });

  it('shows a selected-format empty state and zero count when only another format has progress', () => {
    const manga = { ...SEED_SHELF.entries[0], storyId: 'reading-manga', title: 'Reading manga', mediaType: 'manga', displayCategory: 'manga' };
    const movie = { ...SEED_SHELF.entries[1], storyId: 'saved-movie', title: 'Saved movie', mediaType: 'movie', displayCategory: 'movie', status: 'plan_to', progress: 0 };
    localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify({ ...SEED_SHELF, entries: [manga, movie] }));
    render(<ToastProvider><ShelfProvider><ShelfClient /></ShelfProvider></ToastProvider>);
    selectFormat(/Movies/);
    const continueSection = screen.getByRole('region', { name: 'Continue watching and reading' });
    expect(within(continueSection).getByRole('heading', { name: 'Continue (0)' })).toBeTruthy();
    expect(within(continueSection).getByRole('status')).toHaveTextContent('No Movies stories to continue.');
    expect(within(screen.getByRole('region', { name: 'Personal bookshelf' }))
      .getByRole('button', { name: /^Saved movie -/ })).toBeTruthy();
  });

  it('shows saved stories with playback progress in both Continue and In Progress, and refreshes on updates', () => {
    const onePiece = { ...SEED_SHELF.entries[1], storyId: 'one-piece', title: 'ONE PIECE',
      status: 'plan_to', progress: 0, displayCategory: 'anime' };
    localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify({ ...SEED_SHELF, entries: [onePiece] }));
    markEpisodeInProgress('one-piece', 1, 4, 0.59);
    render(<ShelfProvider><ShelfClient /></ShelfProvider>);
    expect(screen.getByRole('link', { name: /Resume watching ONE PIECE, Episode 4, 59%/ }))
      .toHaveAttribute('href', '/story/one-piece?open=1');
    fireEvent.click(screen.getByRole('button', { name: 'In Progress' }));
    expect(within(screen.getByRole('region', { name: 'Personal bookshelf' }))
      .getByRole('button', { name: /^ONE PIECE -/ })).toBeTruthy();
    act(() => { markEpisodeWatched('one-piece', 1, 4); });
    expect(screen.getByText('No stories match this view')).toBeTruthy();
    act(() => { markEpisodeInProgress('one-piece', 1, 5, 0.2); });
    expect(within(screen.getByRole('region', { name: 'Personal bookshelf' }))
      .getByRole('button', { name: /^ONE PIECE -/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    expect(screen.getByText('No stories match this view')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('button', { name: /^ONE PIECE -/ })).toBeTruthy();
  });

  it.each([
    ['Manga', 'manga', 'Manga'],
    ['Manhwa', 'manhwa', 'Manhwa'],
    ['Manhua', 'manga', 'Manga'],
  ] as const)('adds a progress-only %s entry to My Shelf without changing reader resume data', async (title, mediaType, shelfFormat) => {
    const storyId = 'reading-' + title.toLowerCase();
    localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify({ ...SEED_SHELF, entries: [] }));
    saveReadingProgress(localStorage, storyId, {
      chapterId: 'chapter-12.5-en', chapterNumber: '12.5', page: 3, pageCount: 50,
      source: 'mangadex', language: 'en', updatedAt: Date.now(),
    });
    const story = {
      id: storyId, slug: storyId, title, nativeTitle: null, mediaType, year: 2024,
      releaseDate: null, status: 'ongoing', rating: null, coverImage: 'https://example.com/cover.jpg',
      bannerImage: null, synopsis: '', genres: [], moods: [], totalUnits: 100, unitLabel: 'ch',
      franchiseId: null, externalLinks: [], source: 'jikan', originalLanguage: title === 'Manhua' ? 'CN' : null,
    } as StoryItem;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ story }) }));
    render(<ToastProvider><ShelfProvider><ShelfClient /></ShelfProvider></ToastProvider>);

    const resume = await screen.findByRole('link', { name: new RegExp(`Resume reading ${title}, Chapter 12\\.5 · Page 3/50, 6%`) });
    expect(resume).toHaveAttribute('href', `/story/${storyId}?open=1`);
    expect(screen.getByRole('button', { name: new RegExp(`${title} - Chapter 12\\.5 · Page 3/50`) })).toBeTruthy();
    const entries = JSON.parse(localStorage.getItem(SHELF_STORAGE_KEY)!).entries;
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ storyId, mediaType, status: 'in_progress' });

    fireEvent.click(screen.getByRole('button', { name: 'In Progress' }));
    const tabs = screen.getByRole('group', { name: 'Shelf formats' });
    expect(within(tabs).getByRole('button', { name: new RegExp(shelfFormat) })).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(`${title} - Chapter 12\\.5 · Page 3/50`) })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(readingProgressKey(storyId))!)).toMatchObject({
      chapterId: 'chapter-12.5-en', page: 3, source: 'mangadex', language: 'en',
    });
    vi.unstubAllGlobals();
  });

  it('clears status, format, search and favorites together', () => {
    renderShelf();
    fireEvent.click(screen.getByRole('button', { name: 'In Progress' }));
    selectFormat(/Manhwa/);
    fireEvent.change(screen.getByLabelText('Search your shelf'), { target: { value: 'missing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filter favorites' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('button', { name: 'All', pressed: true })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Shelf formats' })).toBeTruthy();
    expect(screen.getByLabelText('Search your shelf')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Filter favorites', pressed: false })).toBeTruthy();
  });

  it('supports live search and restores books when cleared', () => {
    renderShelf();

    const search = screen.getByLabelText('Search your shelf');
    fireEvent.change(search, { target: { value: 'Frieren' } });

    expect(screen.getByRole('button', { name: /^Frieren: Beyond Journey's End -/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Solo Leveling -/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Clear shelf search' }));
    expect(screen.getByRole('button', { name: /^Solo Leveling -/i })).toBeTruthy();
  });

  it('separates anime and donghua and filters formats without duplicating books', () => {
    localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify({ ...SEED_SHELF, entries: [
      { ...SEED_SHELF.entries[1], storyId: 'jp', title: 'Japanese series', displayCategory: 'anime' },
      { ...SEED_SHELF.entries[1], storyId: 'cn', title: 'Chinese series', displayCategory: 'donghua' },
    ] }));
    render(<ShelfProvider><ShelfClient /></ShelfProvider>);
    expect(within(screen.getByRole('region', { name: 'Anime' })).getByRole('button', { name: /Japanese series/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Movies' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Continue watching and reading' })).toBeNull();
    selectFormat(/Donghua/);
    expect(screen.queryByRole('region', { name: 'Anime' })).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Donghua' })).getByRole('button', { name: /Chinese series/ })).toBeTruthy();
  });

  it('shows saved progress and closes shelf options with Escape', () => {
    renderShelf();
    expect(screen.getByRole('link', { name: /Resume reading Solo Leveling, Chapter 12, 6%/ }))
      .toHaveAttribute('href', '/story/solo-leveling-manhwa?open=1');
    const options = screen.getByRole('button', { name: 'Shelf options' });
    fireEvent.click(options);
    expect(screen.getByRole('button', { name: 'Export shelf JSON' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Export shelf JSON' })).toBeNull();
    expect(document.activeElement).toBe(options);
  });

  it('hides Continue when there are no unfinished stories', () => {
    localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify({ ...SEED_SHELF,
      entries: SEED_SHELF.entries.map(entry => ({ ...entry, status: 'completed' })) }));
    render(<ShelfProvider><ShelfClient /></ShelfProvider>);
    expect(screen.queryByRole('region', { name: 'Continue watching and reading' })).toBeNull();
  });

  it("selects a book, toggles favorite, reveals Tonight's Pick, and supports remove with Undo", () => {
    renderShelf();

    // Click Solo Leveling book to open its preview
    fireEvent.click(screen.getByRole('button', { name: /^Solo Leveling -/i }));
    expect(screen.getByRole('dialog', { name: 'Story selection for Solo Leveling' })).toBeTruthy();

    // Toggle favorite from the selection
    fireEvent.click(screen.getByRole('button', { name: 'Add Solo Leveling to favorites' }));
    expect(getFavoriteIds().has('solo-leveling-manhwa')).toBe(true);

    // Open management menu in preview modal and remove Solo Leveling
    fireEvent.click(screen.getByRole('button', { name: 'Manage Solo Leveling' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Solo Leveling from shelf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm removal' }));
    expect(screen.queryByRole('button', { name: /^Solo Leveling -/i })).toBeNull();

    // Restore via Undo toast
    fireEvent.click(screen.getAllByRole('button', { name: /Undo/i })[0]);
    expect(screen.getByRole('button', { name: /^Solo Leveling -/i })).toBeTruthy();

    // Tonight's Pick open and dismiss
    fireEvent.click(screen.getByRole('button', { name: /Tonight's Pick/i }));
    expect(screen.getByRole('region', { name: /Tonight's pick/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Dismiss tonight's pick/i }));
    expect(screen.queryByRole('region', { name: /Tonight's pick/i })).toBeNull();
  });

  it('keeps one preview and closes it without scrolling', () => {
    renderShelf();
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const solo = screen.getByRole('button', { name: /^Solo Leveling -/i });
    fireEvent.click(solo);
    expect(solo).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(screen.getByRole('group', { name: 'Shelf formats' })).getByRole('button', { name: /Unclassified animation/ }));
    const frieren = screen.getByRole('button', { name: /^Frieren: Beyond Journey's End -/i });
    fireEvent.click(frieren);
    expect(solo).not.toBeInTheDocument();
    expect(frieren).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('dialog', { name: 'Story selection for Solo Leveling' })).toBeNull();
    expect(screen.getByRole('dialog', { name: "Story selection for Frieren: Beyond Journey's End" })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close selection' }));
    expect(screen.queryByRole('dialog', { name: /Story selection for/ })).toBeNull();
    expect(scroll).not.toHaveBeenCalled();
    scroll.mockRestore();
  });

  it('dismisses the preview with Escape and outside interaction', () => {
    renderShelf();
    const book = screen.getByRole('button', { name: /^Solo Leveling -/i });
    fireEvent.click(book);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(book);
    fireEvent.click(book);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('hides Continue without deleting progress, persists it, and supports Undo and resumed playback', () => {
    const view = renderShelf();
    fireEvent.click(screen.getByRole('button', { name: 'Continue options for Solo Leveling' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from Continue' }));
    expect(screen.queryByRole('region', { name: 'Continue watching and reading' })).toBeNull();
    const saved = JSON.parse(localStorage.getItem(SHELF_STORAGE_KEY)!);
    expect(saved.entries[0]).toMatchObject({ progress: 12, continueDismissed: true });
    expect(screen.getAllByText(/Removed from Continue: Solo Leveling/)).toHaveLength(1);
    view.unmount();
    render(<ToastProvider><ShelfProvider><ShelfClient /></ShelfProvider></ToastProvider>);
    expect(screen.queryByRole('region', { name: 'Continue watching and reading' })).toBeNull();
    act(() => { window.dispatchEvent(new CustomEvent('pokayori:progress-changed', { detail: 'solo-leveling-manhwa' })); });
    expect(screen.getByRole('link', { name: /Resume reading Solo Leveling/ })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(SHELF_STORAGE_KEY)!).entries[0].continueDismissed).toBeUndefined();
  });

  it('undoes Continue removal and marks a story completed', () => {
    renderShelf();
    fireEvent.click(screen.getByRole('button', { name: 'Continue options for Solo Leveling' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('link', { name: /Resume reading Solo Leveling/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue options for Solo Leveling' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mark as completed' }));
    expect(screen.queryByRole('region', { name: 'Continue watching and reading' })).toBeNull();
    expect(JSON.parse(localStorage.getItem(SHELF_STORAGE_KEY)!).entries[0].status).toBe('completed');
  });

  it('removes a shelf entry with one Undo restoring its progress', () => {
    renderShelf();
    fireEvent.click(screen.getByRole('button', { name: 'Continue options for Solo Leveling' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from My Shelf' }));
    expect(screen.queryByRole('region', { name: 'Continue watching and reading' })).toBeNull();
    expect(screen.getAllByText(/Removed from My Shelf: Solo Leveling/)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(JSON.parse(localStorage.getItem(SHELF_STORAGE_KEY)!).entries[0]).toMatchObject({
      storyId: 'solo-leveling-manhwa', progress: 12,
    });
    expect(screen.getByRole('link', { name: /Resume reading Solo Leveling/ })).toBeTruthy();
  });
});
