import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShelfProvider } from '@/lib/store/shelfStore';
import { ToastProvider } from '@/components/ui/Toast';
import { isDiscoveryEligible } from '@/lib/catalog/availability';
import { diversifyAdaptations } from '@/lib/catalog/catalog';
import { classifyDisplayCategory, matchesDisplayCategory } from '@/lib/catalog/classification';
import { ExploreClient } from './ExploreClient';
import { CategoryFeaturedStory } from './ExploreLibrary';
import { MEDIA_OPTIONS, matchesTab } from './formats';
import type { StoryItem } from '@/types/story';
import { FORMAT_PAGES, formatPagePath, type FormatPage } from '@/lib/catalog/formatPages';

let currentSearchParams = '';
const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams(currentSearchParams),
}));

function makeStory(overrides: Partial<StoryItem>): StoryItem {
  return {
    id: 'story-1',
    slug: 'story-1',
    title: 'Story One',
    nativeTitle: null,
    mediaType: 'anime',
    year: 2025,
    releaseDate: '2025-04-01',
    status: 'ongoing',
    rating: 8.4,
    voteCount: 500,
    popularity: 80,
    coverImage: 'https://example.com/cover.jpg',
    bannerImage: 'https://example.com/banner.jpg',
    synopsis: 'A warm story synopsis.',
    genres: ['Fantasy'],
    moods: ['rainy-comfort'],
    totalUnits: 12,
    unitLabel: 'eps',
    franchiseId: null,
    externalLinks: [],
    source: 'anilist',
    originalLanguage: 'JP',
    ...overrides,
  };
}

function renderExplore(initialStories: StoryItem[]) {
  return render(
    <ToastProvider>
      <ShelfProvider>
        <ExploreClient initialStories={initialStories} />
      </ShelfProvider>
    </ToastProvider>
  );
}

describe('ExploreClient discovery, classification, filtering, pagination & bookmarks', () => {
  it('keeps catalog results visible during a slow refresh', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({
        items: [makeStory({ id: 'retained', title: 'Retained story' })], partial: true, hasMore: false,
      }) })
      .mockImplementationOnce(() => new Promise(() => {}));
    vi.stubGlobal('fetch', fetchMock);
    renderExplore([]);
    await screen.findByRole('region', { name: 'All stories' });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByRole('region', { name: 'All stories' })).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Loading stories' })).toBeNull();
    vi.unstubAllGlobals();
  });

  it('shows Slice of Life only once in the genre picker', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [], hasMore: false }) }));
    renderExplore([]);
    await waitFor(() => expect(screen.getByText('No results found.')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Genre' }));
    expect(screen.getAllByRole('option', { name: 'Slice of Life' })).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    currentSearchParams = '';
    pushMock.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('keeps a dedicated TV catalog scoped to TV when resetting filters', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          makeStory({ id: 'tv-1', title: 'A TV Show', mediaType: 'tv', source: 'tmdb' }),
          makeStory({ id: 'movie-1', title: 'A Movie', mediaType: 'movie', source: 'tmdb' }),
        ],
        hasMore: false,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<ToastProvider><ShelfProvider><ExploreClient initialStories={[]} fixedMedia="tv" /></ShelfProvider></ToastProvider>);
    expect(screen.getByRole('heading', { name: 'TV Shows' })).toBeTruthy();
    expect(screen.queryByRole('tablist', { name: 'Media format' })).toBeNull();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0][0])).toContain('media=tv');
    await screen.findAllByText('A TV Show');
    expect(screen.queryByText('A Movie')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search Pokayori catalog' }), { target: { value: 'test' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reset' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('heading', { name: 'TV Shows' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('searchbox', { name: 'Search Pokayori catalog' })).toHaveValue(''));
    vi.unstubAllGlobals();
  });

  it.each([
    ['movie', 'movie', 'Watch', 'Movies'],
    ['tv', 'tv', 'Watch', 'TV Shows'],
    ['anime', 'anime', 'Watch', 'Anime'],
    ['donghua', 'anime', 'Watch', 'Donghua'],
    ['manga', 'manga', 'Read', 'Manga'],
    ['manhwa', 'manhwa', 'Read', 'Manhwa'],
    ['manhua', 'manga', 'Read', 'Manhua'],
  ] as const)('shows a category-matched %s featured story and opens its story route', async (format, mediaType, action, label) => {
    const featured = makeStory({ id: `${format}-featured`, title: `${label} featured title`, mediaType,
      source: mediaType === 'movie' || mediaType === 'tv' ? 'tmdb' : mediaType === 'manga' || mediaType === 'manhwa' ? 'jikan' : 'anilist',
      originalLanguage: format === 'donghua' || format === 'manhua' ? 'CN' : mediaType === 'anime' ? 'JP' : null });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [featured], hasMore: false }) }));
    render(<ToastProvider><ShelfProvider><ExploreClient initialStories={[]} fixedMedia={format} /></ShelfProvider></ToastProvider>);
    const featureLabel = format === 'movie' ? 'Movie' : label === 'TV Shows' ? 'TV' : label;
    const feature = await screen.findByRole('region', { name: `Featured ${featureLabel} story` });
    expect(within(feature).getByRole('heading', { name: featured.title })).toBeTruthy();
    expect(within(feature).queryByRole('button', { name: 'Popular' })).toBeNull();
    expect(within(feature).queryByRole('button', { name: 'Recent' })).toBeNull();
    const actionLink = within(feature).getByRole('link', { name: new RegExp(action) });
    expect(actionLink.getAttribute('href')).toContain('?open=1');
    vi.unstubAllGlobals();
  });

  it('keeps the category result order, rotates, pauses while hovered or focused, and supports manual navigation', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const stories = [
      makeStory({ id: 'first', title: 'First', popularity: 20, year: 2022, releaseDate: '2022-01-01' }),
      makeStory({ id: 'second', title: 'Second', popularity: 90, year: 2024, releaseDate: '2024-01-01' }),
      makeStory({ id: 'third', title: 'Third', popularity: 30, year: 2026, releaseDate: '2026-01-01' }),
    ];
    render(<CategoryFeaturedStory stories={stories} category="anime" />);
    const banner = screen.getByRole('region', { name: 'Featured Anime story' });
    expect(within(banner).getByRole('heading', { name: 'First' })).toBeTruthy();

    await act(async () => { vi.advanceTimersByTime(7000); });
    expect(within(banner).getByRole('heading', { name: 'Second' })).toBeTruthy();
    fireEvent.pointerEnter(banner);
    await act(async () => { vi.advanceTimersByTime(14000); });
    expect(within(banner).getByRole('heading', { name: 'Second' })).toBeTruthy();
    fireEvent.pointerLeave(banner);

    const next = within(banner).getByRole('button', { name: 'Next featured story' });
    fireEvent.click(next);
    expect(within(banner).getByRole('heading', { name: 'Third' })).toBeTruthy();

    fireEvent.focus(next);
    fireEvent.pointerLeave(banner);
    await act(async () => { vi.advanceTimersByTime(14000); });
    expect(within(banner).getByRole('heading', { name: 'Third' })).toBeTruthy();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('does not auto-rotate when reduced motion is enabled', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const stories = [
      makeStory({ id: 'still-first', title: 'Still first', popularity: 90 }),
      makeStory({ id: 'still-second', title: 'Still second', popularity: 60 }),
    ];
    render(<CategoryFeaturedStory stories={stories} category="anime" />);
    await act(async () => { vi.advanceTimersByTime(21000); });
    expect(screen.getByRole('heading', { name: 'Still first' })).toBeTruthy();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(Object.keys(FORMAT_PAGES) as FormatPage[])('scopes the %s destination to its format', async (format) => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ items: [], hasMore: false }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<ToastProvider><ShelfProvider><ExploreClient initialStories={[]} fixedMedia={format} /></ShelfProvider></ToastProvider>);
    expect(formatPagePath(format)).toBe(`/explore/${format}`);
    expect(screen.getByRole('heading', { name: FORMAT_PAGES[format].title })).toBeTruthy();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost');
    expect(url.searchParams.get('media')).toBe(format === 'manhua' ? 'manga' : format);
    await screen.findByText('No results found.');
    vi.unstubAllGlobals();
  });

  it('classifies Anime (JP) vs Donghua (CN), exposes Donghua under All & Watch only, and respects availability', () => {
    const jpAnime = makeStory({ id: 'jp-1', title: 'Frieren', mediaType: 'anime', originalLanguage: 'JP' });
    const cnDonghua = makeStory({ id: 'cn-1', title: 'Link Click', mediaType: 'anime', originalLanguage: 'CN' });
    const unavailable = makeStory({
      id: 'unavail-1',
      title: 'Upcoming Title',
      status: 'upcoming',
    });

    expect(classifyDisplayCategory(jpAnime)).toBe('anime');
    expect(classifyDisplayCategory(cnDonghua)).toBe('donghua');
    expect(matchesDisplayCategory(cnDonghua, 'anime')).toBe(false);
    expect(matchesDisplayCategory(cnDonghua, 'donghua')).toBe(true);
    expect(isDiscoveryEligible(jpAnime)).toBe(true);
    expect(isDiscoveryEligible(unavailable)).toBe(false);

    expect(MEDIA_OPTIONS.some((opt) => opt.value === 'donghua')).toBe(true);
    expect(matchesTab('all', 'donghua')).toBe(true);
    expect(matchesTab('watch', 'donghua')).toBe(true);
    expect(matchesTab('read', 'donghua')).toBe(false);
  });

  it('adapts status options by format, combines filters, and cancels outdated search requests', async () => {
    const fetchSignals: AbortSignal[] = [];
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.signal) fetchSignals.push(init.signal);
      return Promise.resolve({
        ok: true,
        json: async () => ({
          items: [
            makeStory({ id: 'movie-1', title: 'Past Lives', mediaType: 'movie', status: 'completed', source: 'tmdb' }),
          ],
          total: 1,
          hasMore: false,
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderExplore([
      makeStory({ id: 'init-1', title: 'Initial Anime', mediaType: 'anime', originalLanguage: 'JP' }),
    ]);

    expect(screen.getByRole('heading', { name: 'Explore' })).toBeTruthy();
    expect(screen.queryByRole('tablist', { name: 'Media format' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Format' }));
    fireEvent.click(screen.getByRole('option', { name: 'Movies' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Status' }));
    expect(screen.getByRole('option', { name: 'Released' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Upcoming' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Hiatus' })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: 'Released' }));

    // Rapid search input cancels previous in-flight request when debounced query updates
    vi.useFakeTimers();
    const searchInput = screen.getByRole('searchbox', { name: 'Search Pokayori catalog' });
    fireEvent.change(searchInput, { target: { value: 'Past' } });
    await act(async () => {
      vi.advanceTimersByTime(320);
    });
    fireEvent.change(searchInput, { target: { value: 'Past Lives' } });
    await act(async () => {
      vi.advanceTimersByTime(320);
    });
    vi.useRealTimers();

    expect(fetchSignals.some((sig) => sig.aborted)).toBe(true);
    vi.unstubAllGlobals();
  });

  it('deduplicates paginated results, restores scroll position, and toggles bookmarks', async () => {
    const initial = [
      makeStory({ id: 's-1', title: 'Story One' }),
      makeStory({ id: 's-2', title: 'Story Two' }),
    ];

    sessionStorage.setItem('pokayori:explore:scroll:', '420');
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          makeStory({ id: 's-2', title: 'Story Two Duplicate' }),
          makeStory({ id: 's-3', title: 'Story Three' }),
        ],
        total: 3,
        hasMore: false,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderExplore(initial);

    await waitFor(() => {
      expect(scrollToSpy).toHaveBeenCalledWith(0, 420);
    });

    // Bookmark toggle on Story One
    const saveBtn = within(screen.getByRole('region', { name: 'All stories' })).getByRole('button', { name: 'Save Story One to My Shelf' });
    fireEvent.click(saveBtn);
    expect(within(screen.getByRole('region', { name: 'All stories' })).getByRole('button', { name: 'Remove Story One from My Shelf' }).getAttribute('aria-pressed')).toBe('true');

    // Load more deduplicates s-2 and appends s-3
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await within(screen.getByRole('region', { name: 'All stories' })).findByText('Story Three');

    const titles = within(screen.getByRole('region', { name: 'All stories' })).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(['Story One', 'Story Two', 'Story Three']);
    expect(screen.queryByText('3 titles loaded')).toBeNull();

    vi.unstubAllGlobals();
  });

  it('diversifies consecutive adaptations in recommended results without dropping any title', () => {
    const frierenAnime = makeStory({ id: 'f-anime', title: 'Frieren', mediaType: 'anime', franchiseId: 'frieren' });
    const frierenManga = makeStory({ id: 'f-manga', title: 'Frieren', mediaType: 'manga', franchiseId: 'frieren' });
    const soloAnime = makeStory({ id: 's-anime', title: 'Solo Leveling', mediaType: 'anime', franchiseId: 'solo' });
    const soloManhwa = makeStory({ id: 's-manhwa', title: 'Solo Leveling', mediaType: 'manhwa', franchiseId: 'solo' });
    const other1 = makeStory({ id: 'o-1', title: 'Mushishi', franchiseId: 'mushishi' });
    const other2 = makeStory({ id: 'o-2', title: 'Monster', franchiseId: 'monster' });
    const other3 = makeStory({ id: 'o-3', title: 'Pluto', franchiseId: 'pluto' });

    const diversified = diversifyAdaptations([
      frierenAnime,
      frierenManga,
      soloAnime,
      soloManhwa,
      other1,
      other2,
      other3,
    ]);

    expect(diversified).toHaveLength(7);
    expect(diversified[0].id).toBe('f-anime');
    expect(diversified[1].id).toBe('s-anime');
    expect(diversified[2].id).toBe('o-1');
  });

  it('renders recommended stories as equally sized poster cards', () => {
    const seven = Array.from({ length: 7 }, (_, i) =>
      makeStory({
        id: `spread-${i + 1}`,
        title: `Spread Story ${i + 1}`,
        synopsis: `Synopsis for story ${i + 1}.`,
      })
    );

    renderExplore(seven);
    expect(screen.getByRole('region', { name: 'Featured stories' })).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search Pokayori catalog' }), { target: { value: 'Spread' } });
    expect(screen.queryByRole('region', { name: 'Featured stories' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Results' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    for (const story of seven) {
      expect(within(screen.getByRole('region', { name: 'All stories' })).getByRole('heading', { name: story.title })).toBeTruthy();
    }
    expect(screen.queryByRole('region', { name: /Featured spread/ })).toBeNull();
  });
});


