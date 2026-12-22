import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StoryPlayer } from './StoryPlayer';
import { ShelfClient } from '@/components/shelf/ShelfClient';
import { SHELF_STORAGE_KEY, ShelfProvider, useShelf } from '@/lib/store/shelfStore';
import { ToastProvider } from '@/components/ui/Toast';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { homeContinueEntries, prepareContinueResume, readContinueSignals } from '@/lib/media/homeContinue';
import { PROGRESS_CHANGED } from '@/lib/media/progressEvents';
import { saveMovieTvProgress } from '@/lib/media/movieTvProgress';
import type { StoryItem } from '@/types/story';

vi.mock('next/navigation', async (original) => ({
  ...await original<typeof import('next/navigation')>(),
  useRouter: () => ({ push: vi.fn() }),
}));

const frieren = CURATED_STORIES.find(s => s.id === 'frieren-anime')!;
const fma: StoryItem = { ...frieren, id: 'anilist-anime-5114', title: 'Fullmetal Alchemist: Brotherhood', malId: 5114 };
const tv: StoryItem = { ...frieren, id: 'tmdb-tv-1399', title: 'Game of Thrones', mediaType: 'tv' };
const movie: StoryItem = { ...frieren, id: 'tmdb-movie-27205', title: 'Inception', mediaType: 'movie', unitLabel: 'min' };
const stories = new Map([frieren, fma, tv, movie].map(s => [s.id, s]));

function HomeContinueProbe() {
  const { entries } = useShelf();
  const [, refresh] = React.useReducer(n => n + 1, 0);
  React.useEffect(() => {
    window.addEventListener(PROGRESS_CHANGED, refresh);
    return () => window.removeEventListener(PROGRESS_CHANGED, refresh);
  }, []);
  const items = homeContinueEntries(entries, readContinueSignals(localStorage), stories);
  return <div data-testid="home-continue">{items.map(item => <span key={item.storyId}>{item.title}</span>)}</div>;
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/api/animepahe')) return Response.json({
      title: 'Episode', options: [{ url: 'https://media.example/episode.mp4', label: '720p' }],
    });
    const story = stories.get(decodeURIComponent(url.split('/').at(-1) || ''));
    return Response.json({ story });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe('native anime playback to Continue and shelf', () => {
  it.each([fma, frieren])('saves and resumes $title through the real player', async story => {
    const tree = (playing: boolean) => <ToastProvider><ShelfProvider>
      {playing && <StoryPlayer story={story} />}
      <HomeContinueProbe /><ShelfClient />
    </ShelfProvider></ToastProvider>;
    const view = render(tree(true));
    await waitFor(() => expect(view.container.querySelector('video')).toBeTruthy());
    const video = view.container.querySelector('video')!;
    Object.defineProperty(video, 'duration', { configurable: true, value: 1440 });
    Object.defineProperty(video, 'paused', { configurable: true, value: false });
    video.currentTime = 321;
    fireEvent.timeUpdate(video);
    expect(JSON.parse(localStorage.getItem('pokayori:watch-progress:' + story.id)!)['1:1'])
      .toMatchObject({ status: 'in_progress', seconds: 321, duration: 1440 });
    expect(screen.getByTestId('home-continue')).toHaveTextContent(story.title);
    fireEvent.click(screen.getByRole('button', { name: 'In Progress' }));
    expect(screen.getAllByText(story.title).length).toBeGreaterThan(1);
    video.currentTime = 330;
    fireEvent.pause(video);
    expect(JSON.parse(localStorage.getItem('pokayori:watch-progress:' + story.id)!)['1:1'].seconds).toBe(330);
    view.rerender(tree(false));
    view.unmount();

    const signal = readContinueSignals(localStorage).find(s => s.id === story.id)!;
    prepareContinueResume(localStorage, signal);
    const resumed = render(tree(true));
    await waitFor(() => expect(resumed.container.querySelector('video')).toBeTruthy());
    const restored = resumed.container.querySelector('video')!;
    Object.defineProperty(restored, 'duration', { configurable: true, value: 1440 });
    fireEvent.loadedMetadata(restored);
    expect(restored.currentTime).toBe(330);
  });

  it('keeps movie and TV entries alongside recovered legacy anime without duplicates', async () => {
    function SeedShelf() {
      const { upsertFromStory } = useShelf();
      return <button onClick={() => {
        upsertFromStory(tv, 'in_progress', { silent: true });
        upsertFromStory(movie, 'in_progress', { silent: true });
      }}>Seed</button>;
    }
    for (const story of [tv, movie]) {
      saveMovieTvProgress({ type: story.mediaType as 'tv' | 'movie',
        id: story === tv ? 1399 : 27205, storyId: story.id, season: 1, episode: 1 }, 120, 1200);
    }
    localStorage.setItem('pokayori:animepahe:' + fma.id + ':4', '321');
    const view = render(<ToastProvider><ShelfProvider><SeedShelf /><HomeContinueProbe /><ShelfClient /></ShelfProvider></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Seed' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'In Progress' })).toHaveTextContent('(3)'));
    expect(screen.getByTestId('home-continue')).toHaveTextContent(fma.title);
    expect(screen.getByTestId('home-continue')).toHaveTextContent(tv.title);
    expect(screen.getByTestId('home-continue')).toHaveTextContent(movie.title);
    expect(readContinueSignals(localStorage).filter(s => s.id === fma.id)).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(SHELF_STORAGE_KEY)!).entries.filter((e: { storyId: string }) => e.storyId === fma.id)).toHaveLength(1);
    view.unmount();
  });

  it('recovers the bookmarked episode after a legacy session and saves the next episode independently', async () => {
    localStorage.setItem('pokayori:animepahe:' + fma.id + ':4', '321');
    const view = render(<ToastProvider><ShelfProvider><StoryPlayer story={fma} /></ShelfProvider></ToastProvider>);
    await waitFor(() => expect(view.container.querySelector('video')).toBeTruthy());
    expect(screen.getByLabelText('Episode 4')).toHaveAttribute('aria-pressed', 'true');
    const video = view.container.querySelector('video')!;
    Object.defineProperty(video, 'duration', { configurable: true, value: 1440 });
    Object.defineProperty(video, 'paused', { configurable: true, value: false });
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(321);
    fireEvent.timeUpdate(video);
    fireEvent.click(screen.getByLabelText('Episode 5'));
    await waitFor(() => expect(view.container.querySelector('video')).toBeTruthy());
    const next = view.container.querySelector('video')!;
    Object.defineProperty(next, 'duration', { configurable: true, value: 1440 });
    Object.defineProperty(next, 'paused', { configurable: true, value: false });
    next.currentTime = 42;
    fireEvent.timeUpdate(next);
    expect(JSON.parse(localStorage.getItem('pokayori:watch-progress:' + fma.id)!))
      .toMatchObject({ '1:4': { seconds: 321 }, '1:5': { seconds: 42 } });
  });
});
