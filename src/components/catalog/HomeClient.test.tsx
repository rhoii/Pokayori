import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShelfProvider } from '@/lib/store/shelfStore';
import { ToastProvider } from '@/components/ui/Toast';
import { HomeClient } from './HomeClient';
import { formatChapterLabel, formatEpisodeLabel } from '@/lib/utils/sanitize';
import type { StoryItem } from '@/types/story';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

function story(overrides: Partial<StoryItem>): StoryItem {
  return {
    id: 'id',
    slug: 'id',
    title: 'Title',
    nativeTitle: null,
    mediaType: 'anime',
    year: 2024,
    releaseDate: '2026-12-16',
    status: 'ongoing',
    rating: 8.0,
    voteCount: 300,
    popularity: 50,
    coverImage: 'https://example.com/c.jpg',
    bannerImage: 'https://example.com/b.jpg',
    synopsis: 'A valid story synopsis for homepage discovery testing.',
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

describe('HomeClient discovery, trending & independent navigation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('preserves trendingIds order instead of sorting by rating and keeps section filters independent', () => {
    const stories: StoryItem[] = [
      story({ id: 'hero-1', title: 'Hero Pick', mediaType: 'movie', source: 'curated', rating: 8.9 }),
      story({ id: 'trend-first', title: 'Lower Rated But #1 Trending', mediaType: 'anime', rating: 7.4 }),
      story({ id: 'trend-second', title: 'Higher Rated But #2 Trending', mediaType: 'movie', source: 'tmdb', rating: 9.2 }),
      story({ id: 'cn-donghua', title: 'Wu Dong Qiankun 7', mediaType: 'anime', originalLanguage: 'CN', rating: 8.1, releaseDate: '2026-10-15' }),
      story({ id: 'manga-1', title: 'Latest Manga', mediaType: 'manga', latestChapter: 'Ch. 156', releaseDate: '2026-12-17', originalLanguage: 'JP' }),
    ];

    render(
      <ToastProvider>
        <ShelfProvider>
          <HomeClient
            stories={stories}
            featuredStories={[stories[0]]}
            bridges={[]}
            trendingIds={['trend-first', 'trend-second', 'cn-donghua', 'manga-1']}
          />
        </ShelfProvider>
      </ToastProvider>
    );

    const trendingSection = screen.getByRole('region', { name: 'Trending' });
    const trendingHeadings = within(trendingSection).getAllByRole('heading', { level: 3 });
    expect(trendingHeadings[0].textContent).toBe('Lower Rated But #1 Trending');
    expect(trendingHeadings[1].textContent).toBe('Higher Rated But #2 Trending');

    // Switch Trending to Anime -> must exclude Chinese donghua
    fireEvent.click(within(trendingSection).getByRole('tab', { name: 'Anime' }));
    expect(within(trendingSection).getByText('Lower Rated But #1 Trending')).toBeTruthy();
    expect(within(trendingSection).queryByText('Wu Dong Qiankun 7')).toBeNull();

    // Latest Updates stays on 'All' (mixed formats) and sorts newest-first
    const updatesSection = screen.getByRole('region', { name: 'Latest Updates' });
    const updateLinks = within(updatesSection).getAllByRole('link');
    expect(updateLinks[0].textContent).toContain('Latest Manga');
    expect(updateLinks[updateLinks.length - 1].textContent).toContain('Wu Dong Qiankun 7');
  });

  it('idempotently formats episode and chapter labels without duplicating prefixes', () => {
    expect(formatEpisodeLabel(11)).toBe('Episode 11');
    expect(formatEpisodeLabel('Ep 11')).toBe('Episode 11');
    expect(formatEpisodeLabel('Ep. 11')).toBe('Episode 11');
    expect(formatEpisodeLabel('Episode 11')).toBe('Episode 11');
    expect(formatEpisodeLabel(formatEpisodeLabel('Episode 11'))).toBe('Episode 11');
    expect(formatEpisodeLabel('Season 2, Episode 4')).toBe('Season 2, Episode 4');
    expect(formatEpisodeLabel('12.5')).toBe('Episode 12.5');

    expect(formatChapterLabel('Ch. 25')).toBe('Chapter 25');
    expect(formatChapterLabel('Chapter 25')).toBe('Chapter 25');
    expect(formatChapterLabel(formatChapterLabel('Chapter 25.5'))).toBe('Chapter 25.5');
  });

  it('links every Latest Updates format to details without opening playback or reading', () => {
    const updates = [
      story({ id: 'manga-test', title: 'Manga update', mediaType: 'manga', latestChapter: 'Chapter 12', unitLabel: 'ch' }),
      story({ id: 'manhwa-test', title: 'Manhwa update', mediaType: 'manhwa', latestChapter: 'Chapter 8', unitLabel: 'ch' }),
      story({ id: 'anime-test', title: 'Anime update', mediaType: 'anime' }),
      story({ id: 'tmdb-movie-123', title: 'Movie update', mediaType: 'movie' }),
      story({ id: 'tmdb-tv-456', title: 'TV update', mediaType: 'tv' }),
    ];
    render(<ToastProvider><ShelfProvider><HomeClient stories={updates} featuredStories={[updates[0]]}
      bridges={[]} trendingIds={[]} initialLatestUpdates={updates} /></ShelfProvider></ToastProvider>);
    const section = within(screen.getByRole('region', { name: 'Latest Updates' }));
    for (const item of updates) {
      expect(section.getByRole('link', { name: new RegExp(item.title) })).toHaveAttribute(
        'href', item.id === 'tmdb-movie-123' ? '/story/movie-update-movie-123' :
          item.id === 'tmdb-tv-456' ? '/story/tv-update-tv-456' : '/story/' + item.id,
      );
    }
    expect(section.getByText(/Chapter 12/)).toBeInTheDocument();
  });

  it('expands and collapses additional mobile updates', () => {
    const updates = Array.from({ length: 7 }, (_, i) => story({ id: 'update-' + i, title: 'Update ' + i }));
    render(<ToastProvider><ShelfProvider><HomeClient stories={updates} featuredStories={[updates[0]]}
      bridges={[]} initialLatestUpdates={updates} /></ShelfProvider></ToastProvider>);
    const section = within(screen.getByRole('region', { name: 'Latest Updates' }));
    expect(section.getAllByRole('link').filter(link => link.dataset.mobileExtra === 'true')).toHaveLength(2);
    fireEvent.click(section.getByRole('button', { name: 'View all updates' }));
    expect(section.getAllByRole('link').filter(link => link.dataset.mobileExtra === 'true')).toHaveLength(0);
    fireEvent.click(section.getByRole('button', { name: 'Show fewer updates' }));
    expect(section.getAllByRole('link').filter(link => link.dataset.mobileExtra === 'true')).toHaveLength(2);
  });

  it('synchronizes Latest Updates prev/next arrows, incomplete final page alignment, and category switching', async () => {
    const updates = Array.from({ length: 13 }, (_, idx) =>
      story({
        id: `upd-${idx + 1}`,
        title: `Update Story ${idx + 1}`,
        mediaType: idx % 2 === 0 ? 'anime' : 'manga',
        releaseDate: `2026-12-${String(20 - idx).padStart(2, '0')}`,
      })
    );

    const animeUpdates = Array.from({ length: 12 }, (_, idx) =>
      story({
        id: `anime-upd-${idx + 1}`,
        title: `Anime Update ${idx + 1}`,
        mediaType: 'anime',
        releaseDate: `2026-12-${String(20 - idx).padStart(2, '0')}`,
      })
    );

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: animeUpdates }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ToastProvider>
        <ShelfProvider>
          <HomeClient
            stories={[updates[0]]}
            featuredStories={[updates[0]]}
            bridges={[]}
            trendingIds={[]}
            initialLatestUpdates={updates}
          />
        </ShelfProvider>
      </ToastProvider>
    );

    const updatesSection = screen.getByRole('region', { name: 'Latest Updates' });
    const rail = within(updatesSection).getByRole('region', { name: 'Latest updates' });

    let currentScrollLeft = 0;
    Object.defineProperty(rail, 'clientWidth', { configurable: true, value: 900 });
    Object.defineProperty(rail, 'scrollWidth', { configurable: true, value: 1800 });
    Object.defineProperty(rail, 'scrollLeft', {
      configurable: true,
      get: () => currentScrollLeft,
      set: (val: number) => {
        currentScrollLeft = val;
      },
    });
    rail.scrollTo = ((opts?: ScrollToOptions | number) => {
      const nextLeft = typeof opts === 'number' ? opts : opts?.left ?? 0;
      currentScrollLeft = nextLeft;
      fireEvent.scroll(rail);
    }) as typeof rail.scrollTo;

    // Trigger resize so useScrollEdges measures mocked dimensions
    fireEvent(window, new Event('resize'));

    const prevBtn = within(updatesSection).getByRole('button', { name: 'Previous updates' }) as HTMLButtonElement;
    const nextBtn = within(updatesSection).getByRole('button', { name: 'Next updates' }) as HTMLButtonElement;

    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);

    // Incomplete final page (4 items) stays top-aligned
    const lastGroupLink = within(updatesSection).getByText('Update Story 13').closest('.grid');
    expect(lastGroupLink?.className).toContain('content-start');
    expect(lastGroupLink?.className).toContain('items-start');

    // Navigate forward -> Prev enabled, Next disabled on last page
    fireEvent.click(nextBtn);
    expect(currentScrollLeft).toBe(900);
    expect(prevBtn.disabled).toBe(false);
    expect(nextBtn.disabled).toBe(true);

    // Navigate backward -> returns to 0, Prev disabled, Next enabled
    fireEvent.click(prevBtn);
    expect(currentScrollLeft).toBe(0);
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);

    // Switch category to Anime -> fetches, resets scroll, and re-enables Next after loading
    fireEvent.click(within(updatesSection).getByRole('button', { name: 'Anime' }));
    await screen.findByText('Anime Update 1');
    const animeRail = within(updatesSection).getByRole('region', { name: 'Latest updates' });
    Object.defineProperty(animeRail, 'clientWidth', { configurable: true, value: 900 });
    Object.defineProperty(animeRail, 'scrollWidth', { configurable: true, value: 1800 });
    fireEvent(window, new Event('resize'));

    const animePrev = within(updatesSection).getByRole('button', { name: 'Previous updates' }) as HTMLButtonElement;
    const animeNext = within(updatesSection).getByRole('button', { name: 'Next updates' }) as HTMLButtonElement;
    expect(animePrev.disabled).toBe(true);
    expect(animeNext.disabled).toBe(false);

    vi.unstubAllGlobals();
  });

  it('hides Latest Updates navigation arrows when only a single page exists', () => {
    const singlePage = Array.from({ length: 5 }, (_, idx) =>
      story({
        id: `single-${idx + 1}`,
        title: `Single Update ${idx + 1}`,
      })
    );

    render(
      <ToastProvider>
        <ShelfProvider>
          <HomeClient
            stories={[singlePage[0]]}
            featuredStories={[singlePage[0]]}
            bridges={[]}
            trendingIds={[]}
            initialLatestUpdates={singlePage}
          />
        </ShelfProvider>
      </ToastProvider>
    );

    const updatesSection = screen.getByRole('region', { name: 'Latest Updates' });
    expect(within(updatesSection).queryByRole('button', { name: 'Previous updates' })).toBeNull();
    expect(within(updatesSection).queryByRole('button', { name: 'Next updates' })).toBeNull();
  });
});
