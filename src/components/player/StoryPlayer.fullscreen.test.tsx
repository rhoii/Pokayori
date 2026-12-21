import React, { useEffect, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { savePlayerPrefs } from '@/lib/media/playerPrefs';
import { StoryPlayer } from './StoryPlayer';
import { MovieTvControlMenu, MovieTvEpisodeTrigger } from './MovieTvControlMenu';
import { MovieTvScreeningOverlay } from './MovieTvScreeningOverlay';
import { MovieTvEpisodeModal } from './MovieTvEpisodeModal';
import { useMovieTvScreening } from './useMovieTvScreening';

vi.mock('next/navigation', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/navigation')>(), useRouter: () => ({ push: vi.fn() }),
}));

let fullscreen: Element | null = null;
function changeFullscreen(element: Element | null) {
  fullscreen = element;
  document.dispatchEvent(new Event('fullscreenchange'));
}
beforeEach(() => {
  savePlayerPrefs({ bingebangManagedEpisodes: true });
  fullscreen = null;
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreen });
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: function (this: HTMLElement) {
    changeFullscreen(this); return Promise.resolve();
  } });
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: () => {
    changeFullscreen(null); return Promise.resolve();
  } });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ seasons: [{ number: 1, name: 'Season 1', episodeCount: 3 }],
    episodes: [1, 2, 3].map(number => ({ number, name: 'Story ' + number, runtime: 50 })) })));
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(document, 'exitFullscreen');
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

const story = { ...CURATED_STORIES[0], id: 'tmdb-tv-1396', mediaType: 'tv' as const,
  title: 'Breaking Bad', malId: null, originalLanguage: 'en', genres: ['Drama'] };

it('commits the season and episode together only after choosing a popup episode', async () => {
  window.history.replaceState(null, '', '/?open=1&season=6&episode=10');
  savePlayerPrefs({ bingebangManagedEpisodes: true, autoNext: false });
  const seasons = [{ number: 6, name: 'Season 6', episodeCount: 10 }, { number: 7, name: 'Season 7', episodeCount: 2 }];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const season = String(url).includes('season=7') ? 7 : 6;
    return Response.json({ seasons, episodes: (season === 6 ? [{ number: 10, name: 'The Winds of Winter' }]
      : [{ number: 1, name: 'Dragonstone' }, { number: 2, name: 'Stormborn' }]) });
  }));
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 10, The Winds of Winter' });
  const old = (screen.getByTitle(story.title) as HTMLIFrameElement).contentWindow!;
  const send = (source: Window, event: string, info: number | null) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source, data: { source: 'bingeapi_player', event, info },
  }));
  send(old, 'duration', 100);
  send(old, 'time', 80);
  fireEvent.click(screen.getByRole('button', { name: 'Episodes' }));
  const modal = screen.getByRole('dialog', { name: 'Episodes' });
  fireEvent.change(within(modal).getByLabelText('Season'), { target: { value: '7' } });
  const dragonstone = await within(modal).findByRole('button', { name: /Dragonstone/ });
  expect(window.location.search).toContain('season=6');
  expect(screen.getByText(/Season 6 · Episode 10 · The Winds of Winter/)).toBeInTheDocument();
  fireEvent.click(dragonstone);
  expect(await screen.findByRole('button', { name: 'Episode 1, Dragonstone' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText(/Season 7 · Episode 1 · Dragonstone/)).toBeInTheDocument();
  expect(window.location.search).toContain('season=7');
  expect(document.title).toContain('S07E01');
  expect(screen.getByLabelText('Season')).toHaveTextContent('Season 7');
  expect(screen.getByTitle(story.title)).toHaveAttribute('src', expect.stringContaining('/1396/7/1?'));
  send(old, 'time', 90);
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:6:10')).toBe('80');
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:7:1')).toBeNull();
});

it('synchronizes manual and automatic TV season transitions with delayed episode metadata', async () => {
  window.history.replaceState(null, '', '/?open=1&season=6&episode=9');
  savePlayerPrefs({ bingebangManagedEpisodes: true, autoNext: true });
  const seasons = [{ number: 6, name: 'Season 6', episodeCount: 10 }, { number: 7, name: 'Season 7', episodeCount: 2 }];
  const payload = (season: number) => ({ seasons, episodes: (season === 6 ? [9, 10] : [1, 2])
    .map(number => ({ number, name: `Story ${season}-${number}` })) });
  let resolveSeason: (response: Response) => void = () => {};
  const pending = new Promise<Response>(resolve => { resolveSeason = resolve; });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => String(url).includes('season=7')
    ? pending : Response.json(payload(6))));
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 9, Story 6-9' });
  fireEvent.click(screen.getByRole('button', { name: 'Next episode' }));
  await screen.findByRole('button', { name: 'Episode 10, Story 6-10' });
  const frame = () => (screen.getByTitle(story.title) as HTMLIFrameElement).contentWindow!;
  const send = (source: Window, event: string, info: number | null) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source, data: { source: 'bingeapi_player', event, info },
  }));
  const old = frame();
  send(old, 'duration', 100);
  send(old, 'time', 80);
  fireEvent.click(screen.getByRole('button', { name: 'Next episode' }));
  expect(window.location.search).toContain('season=7');
  expect(window.location.search).toContain('episode=1');
  expect(document.title).toContain('S07E01');
  expect(screen.getByLabelText('Season')).toHaveTextContent('Season 7');
  expect(screen.getByTitle(story.title)).toHaveAttribute('src', expect.stringContaining('/1396/7/1?'));
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:6:10')).toBe('80');
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:7:1')).toBeNull();
  send(old, 'ended', null);
  await act(async () => { resolveSeason(Response.json(payload(7))); });
  expect(await screen.findByRole('button', { name: 'Episode 1, Story 7-1' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText(/Season 7 · Episode 1 · Story 7-1/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Previous episode' }));
  expect(await screen.findByRole('button', { name: 'Episode 10, Story 6-10' })).toHaveAttribute('aria-pressed', 'true');
  expect(window.location.search).toContain('season=6');
  expect(document.title).toContain('S06E10');
  expect(screen.getByLabelText('Season')).toHaveTextContent('Season 6');
  const previous = frame();
  send(previous, 'duration', 100);
  send(previous, 'time', 100);
  send(previous, 'ended', null);
  expect(await screen.findByRole('button', { name: 'Episode 1, Story 7-1' })).toHaveAttribute('aria-pressed', 'true');
  expect(window.location.search).toContain('season=7');
  fireEvent.click(screen.getByRole('button', { name: 'Next episode' }));
  expect(screen.getByRole('button', { name: 'Episode 2, Story 7-2' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Next episode' })).toBeDisabled();
});

it('syncs a native BingeBang next across a TV season boundary', async () => {
  window.history.replaceState(null, '', '/?open=1&season=6&episode=10');
  savePlayerPrefs({ bingebangManagedEpisodes: false, autoNext: false });
  const seasons = [{ number: 6, name: 'Season 6', episodeCount: 10 }, { number: 7, name: 'Season 7', episodeCount: 7 }];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const season = String(url).includes('season=7') ? 7 : 6;
    return Response.json({ seasons, episodes: (season === 6 ? [10] : [1])
      .map(number => ({ number, name: `Story ${season}-${number}` })) });
  }));
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 10, Story 6-10' });
  const old = (screen.getByTitle(story.title) as HTMLIFrameElement).contentWindow!;
  const send = (event: string, info: number) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source: old, data: { source: 'bingeapi_player', event, info },
  }));
  send('duration', 100);
  send('time', 90);
  send('duration', 120);
  send('time', 1);
  expect(await screen.findByRole('button', { name: 'Episode 1, Story 7-1' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText(/Season 7 · Episode 1 · Story 7-1/)).toBeInTheDocument();
  expect(window.location.search).toContain('season=7');
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:6:10')).toBe('90');
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:7:1')).toBeNull();
});

it('syncs an internal Binge next transition, sidebar, address and episode progress', async () => {
  window.history.replaceState(null, '', '/?open=1&season=1&episode=4');
  savePlayerPrefs({ bingebangManagedEpisodes: false, autoNext: false });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    seasons: [{ number: 1, name: 'Season 1', episodeCount: 5 }],
    episodes: [1, 2, 3, 4, 5].map(number => ({ number, name: 'Story ' + number })),
  })));
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 4, Story 4' });
  const old = (screen.getByTitle(story.title) as HTMLIFrameElement).contentWindow!;
  const send = (source: Window, event: string, info: number | null) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source, data: { source: 'bingeapi_player', event, info },
  }));
  send(old, 'duration', 100);
  send(old, 'time', 90);
  send(old, 'duration', 110);
  send(old, 'time', 1);
  expect(screen.getByTitle(story.title)).toHaveAttribute('src', expect.stringContaining('/1396/1/5?'));
  expect(screen.getByRole('button', { name: 'Episode 5, Story 5' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Episode 4, Story 4' })).toHaveAttribute('aria-pressed', 'false');
  expect(window.location.search).toContain('episode=5');
  expect(screen.getByText(/Season 1 · Episode 5 · Story 5/)).toBeInTheDocument();
  send(old, 'time', 95);
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:4')).toBe('90');
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:5')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Previous episode' }));
  expect(window.location.search).toContain('episode=4');
  expect(screen.getByRole('button', { name: 'Episode 4, Story 4' })).toHaveAttribute('aria-pressed', 'true');
});

it('keeps season 6 navigation synchronized when Binge advances before the credits', async () => {
  const got = { ...story, id: 'tmdb-tv-1399', title: 'Game of Thrones' };
  window.history.replaceState(null, '', '/?open=1&season=6&episode=2');
  savePlayerPrefs({ bingebangManagedEpisodes: false, autoNext: false });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    seasons: [{ number: 6, name: 'Season 6', episodeCount: 4 }],
    episodes: [{ number: 1, name: 'The Red Woman' }, { number: 2, name: 'Home' },
      { number: 3, name: 'Oathbreaker' }, { number: 4, name: 'Book of the Stranger' }],
  })));
  render(<StoryPlayer story={got} />);
  await screen.findByRole('button', { name: 'Episode 2, Home' });
  const send = (source: Window, event: string, info: number | null) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source, data: { source: 'bingeapi_player', event, info },
  }));
  const frame = () => (screen.getByTitle(got.title) as HTMLIFrameElement).contentWindow!;
  const check = (number: number, title: string) => {
    expect(screen.getByTitle(got.title)).toHaveAttribute('src', expect.stringContaining(`/1399/6/${number}?`));
    expect(screen.getByRole('button', { name: `Episode ${number}, ${title}` })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(`Season 6 · Episode ${number} · ${title}`)).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get('episode')).toBe(String(number));
    expect(new URLSearchParams(window.location.search).get('season')).toBe('6');
  };
  const home = frame();
  send(home, 'duration', 3240);
  send(home, 'time', 300);
  send(home, 'duration', 3133);
  send(home, 'time', 0);
  check(3, 'Oathbreaker');
  send(home, 'time', 301);
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1399:6:2')).toBe('300');
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1399:6:3')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }));
  send(frame(), 'duration', 3133);
  send(frame(), 'time', 3125);
  fireEvent.click(screen.getByRole('button', { name: 'Next Episode' }));
  check(4, 'Book of the Stranger');
  fireEvent.click(screen.getByRole('button', { name: 'Previous episode' }));
  check(3, 'Oathbreaker');
  fireEvent.click(screen.getByRole('button', { name: 'Previous episode' }));
  check(2, 'Home');
  fireEvent.click(screen.getByRole('button', { name: 'Next episode' }));
  check(3, 'Oathbreaker');
});

it('keeps auto-next, manual navigation and sidebar selection on one episode', async () => {
  savePlayerPrefs({ bingebangManagedEpisodes: false, autoNext: true });
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const old = (screen.getByTitle(story.title) as HTMLIFrameElement).contentWindow!;
  const send = (source: Window, event: string, info: number | null) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source, data: { source: 'bingeapi_player', event, info },
  }));
  send(old, 'duration', 100);
  send(old, 'time', 100);
  send(old, 'ended', null);
  expect(window.location.search).toContain('episode=2');
  expect(screen.getByRole('button', { name: 'Episode 2, Story 2' })).toHaveAttribute('aria-pressed', 'true');
  send(old, 'ended', null);
  expect(window.location.search).toContain('episode=2');
  fireEvent.click(screen.getByRole('button', { name: 'Next episode' }));
  expect(window.location.search).toContain('episode=3');
  fireEvent.click(screen.getByRole('button', { name: 'Episode 1, Story 1' }));
  expect(window.location.search).toContain('episode=1');
  expect(screen.getByRole('button', { name: 'Episode 1, Story 1' })).toHaveAttribute('aria-pressed', 'true');
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:2')).toBeNull();
});

it('keeps TV navigation managed for existing preferences and never adds it for movies', () => {
  savePlayerPrefs({ bingebangManagedEpisodes: true });
  const view = render(<StoryPlayer story={story} />);
  const tv = new URL((screen.getByTitle(story.title) as HTMLIFrameElement).src);
  expect(tv.searchParams.get('episodes')).toBe('0');
  expect(tv.searchParams.get('next')).toBe('0');
  view.unmount();
  const movie = { ...story, id: 'tmdb-movie-27205', mediaType: 'movie' as const };
  render(<StoryPlayer story={movie} />);
  const url = new URL((screen.getByTitle(movie.title) as HTMLIFrameElement).src);
  expect(url.pathname).toContain('/embed/movie/');
  expect(url.searchParams.has('episodes')).toBe(false);
  expect(screen.queryByRole('button', { name: 'Episodes' })).toBeNull();
});

it('keeps BingeBang native fullscreen and saves progress when switching from the page', async () => {
  savePlayerPrefs({ bingebangNativeEpisodes: false });
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const frame = screen.getByTitle(story.title) as HTMLIFrameElement;
  expect(frame).toHaveAttribute('allowfullscreen');
  expect(frame.getAttribute('allow')).toContain('fullscreen');
  expect(screen.queryByRole('button', { name: 'Fullscreen with episodes' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Fullscreen options' })).toBeNull();
  const player = frame.contentWindow!;
  fireEvent(window, new MessageEvent('message', { origin: 'https://bingeapi.st', source: player,
    data: { source: 'bingeapi_player', event: 'duration', info: 300 } }));
  fireEvent(window, new MessageEvent('message', { origin: 'https://bingeapi.st', source: player,
    data: { source: 'bingeapi_player', event: 'time', info: 102 } }));
  fireEvent.click(screen.getByRole('button', { name: 'Episode 2, Story 2' }));
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:1')).toBe('102');
  expect((screen.getByTitle(story.title) as HTMLIFrameElement).src).toContain('/1396/1/2');
});

it('keeps the new episode loading until its own iframe loads', async () => {
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const old = screen.getByTitle(story.title);
  fireEvent.load(old);
  fireEvent.click(screen.getByRole('button', { name: 'Next episode' }));
  const current = screen.getByTitle(story.title);
  expect(current).not.toBe(old);
  expect(screen.getByText('Loading episode…')).toBeInTheDocument();
  fireEvent.load(old);
  expect(screen.getByText('Loading episode…')).toBeInTheDocument();
  fireEvent.load(current);
  expect(screen.queryByText('Loading episode…')).toBeNull();
});

it('advances BingeBang on ended without enabling duplicate controls', async () => {
  savePlayerPrefs({ bingebangNativeEpisodes: false });
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const player = (screen.getByTitle(story.title) as HTMLIFrameElement).contentWindow!;
  fireEvent(window, new MessageEvent('message', { origin: 'https://bingeapi.st', source: player,
    data: { source: 'bingeapi_player', event: 'ended', info: null } }));
  expect((screen.getByTitle(story.title) as HTMLIFrameElement).src).toContain('/1396/1/2');
});

it('flushes the latest position on exit and restores it after reopening', async () => {
  const view = render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const frame = screen.getByTitle(story.title) as HTMLIFrameElement;
  const send = (source: Window, event: string, info: number | null) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source, data: { source: 'bingeapi_player', event, info },
  }));
  send(frame.contentWindow!, 'duration', 300);
  send(frame.contentWindow!, 'time', 10);
  send(frame.contentWindow!, 'time', 12);
  view.unmount();
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:1')).toBe('12');
  render(<StoryPlayer story={story} />);
  const player = (screen.getByTitle(story.title) as HTMLIFrameElement).contentWindow!;
  const post = vi.spyOn(player, 'postMessage').mockImplementation(() => {});
  send(player, 'play', null);
  expect(post).toHaveBeenCalledWith({ source: 'bingeapi_player_command', command: 'seek', value: 12 }, 'https://bingeapi.st');
});

it('tracks native playback until an episode change makes its identity uncertain', async () => {
  savePlayerPrefs({ bingebangNativeEpisodes: true, bingebangManagedEpisodes: false });
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const frame = screen.getByTitle(story.title) as HTMLIFrameElement;
  const url = new URL(frame.src);
  expect(url.searchParams.get('episodes')).not.toBe('0');
  expect(url.searchParams.get('next')).not.toBe('0');
  expect(screen.queryByRole('button', { name: 'Episodes' })).toBeNull();
  const send = (event: string, info: number) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source: frame.contentWindow,
    data: { source: 'bingeapi_player', event, info },
  }));
  send('duration', 3501);
  send('time', 970);
  expect(screen.getAllByText(/16:10 \/ 58:21 · 28% watched/).length).toBeGreaterThan(0);
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:1')).toBe('970');
  send('duration', 2900);
  send('time', 25);
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:1')).toBe('970');
});

it('keeps the fullscreen selector in sync and rejects the previous iframe after switching', async () => {
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const frame = screen.getByTitle(story.title) as HTMLIFrameElement;
  const previous = frame.contentWindow!;
  const send = (source: Window, event: string, info: number) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source, data: { source: 'bingeapi_player', event, info },
  }));
  send(previous, 'duration', 3501);
  send(previous, 'time', 970);
  fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }));
  const container = document.fullscreenElement;
  fireEvent.click(screen.getByRole('button', { name: 'Episodes' }));
  const modal = screen.getByRole('dialog', { name: 'Episodes' });
  expect(within(modal).getByText(/16:10 \/ 58:21 · 28% watched/)).toBeInTheDocument();
  fireEvent.click(within(modal).getByRole('button', { name: /Story 2/ }));
  expect(document.fullscreenElement).toBe(container);
  send(previous, 'time', 2000);
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:1')).toBe('970');
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:2')).toBeNull();
});

it('shows near-end progress until ended and ignores initialization and stale episode ticks', async () => {
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const frame = screen.getByTitle(story.title) as HTMLIFrameElement;
  const previous = frame.contentWindow!;
  const send = (source: Window, event: string, info: number | null) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source, data: { source: 'bingeapi_player', event, info },
  }));
  send(previous, 'duration', 3223);
  send(previous, 'time', 1);
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:1')).toBeNull();
  send(previous, 'time', 3142);
  expect(screen.getByText('52:22 / 53:43 · 97% watched')).toBeInTheDocument();
  expect(screen.queryByText('Watched')).toBeNull();
  send(previous, 'time', 3223);
  send(previous, 'ended', null);
  expect(screen.getByText('Watched')).toBeInTheDocument();
  send(previous, 'time', 1);
  const states = JSON.parse(localStorage.getItem('pokayori:watch-progress:tmdb-tv-1396') || '{}');
  expect(states['1:1'].status).toBe('watched');
  expect(states['1:2']).toBeUndefined();
  const current = (screen.getByTitle(story.title) as HTMLIFrameElement).contentWindow!;
  send(previous, 'time', 2000);
  send(current, 'time', 1);
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:2')).toBeNull();
  send(current, 'play', null);
  send(current, 'time', 2);
  expect(localStorage.getItem('pokayori:play:tmdb-tv-1396:1:2')).toBe('2');
});

it('does not complete an episode when playback seeks straight to the end', async () => {
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const source = (screen.getByTitle(story.title) as HTMLIFrameElement).contentWindow!;
  const send = (event: string, info: number | null) => fireEvent(window, new MessageEvent('message', {
    origin: 'https://bingeapi.st', source, data: { source: 'bingeapi_player', event, info },
  }));
  send('duration', 3223);
  send('time', 100);
  send('seek', 3223);
  send('ended', null);
  const states = JSON.parse(localStorage.getItem('pokayori:watch-progress:tmdb-tv-1396') || '{}');
  expect(states['1:1'].status).toBe('in_progress');
  expect(states['1:2']).toBeUndefined();
});

it('opens the embedded TV selector in the normal player and switches episodes', async () => {
  render(<StoryPlayer story={story} />);
  await screen.findByRole('button', { name: 'Episode 1, Story 1' });
  const frame = screen.getByTitle(story.title) as HTMLIFrameElement;
  const trigger = screen.getByRole('button', { name: 'Episodes' });
  expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
  fireEvent.click(trigger);
  const modal = screen.getByRole('dialog', { name: 'Episodes' });
  fireEvent.click(within(modal).getByRole('button', { name: /Story 2/ }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect((screen.getByTitle(story.title) as HTMLIFrameElement).src).toContain('/1396/1/2');
  expect(screen.getByTitle(story.title)).not.toBe(frame);
});

function NativeHarness() {
  const screening = useMovieTvScreening(true, 'position');
  const { setEpisodesOpen } = screening;
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [episode, setEpisode] = useState(1);
  useEffect(() => { setEpisodesOpen(false); }, [episode, setEpisodesOpen]);
  return <div ref={screening.container}>
    <div ref={setHost} />
    {host && <>
      <MovieTvControlMenu host={host} fullscreen={screening.active} onToggle={() => void screening.toggle()} />
      <MovieTvEpisodeTrigger host={host} onOpen={() => screening.setEpisodesOpen(true)} onPip={() => {}} pipSupported />
    </>}
    <MovieTvScreeningOverlay screening={screening} episodic season={1} episode={episode}
      seasons={[{ number: 1, name: 'Season 1' }, { number: 2, name: 'Season 2' }]} tvId={1396}
      episodes={[1, 2, 3].map(number => ({ number, title: 'Story ' + number, image: null, airDate: null, runtime: 50, overview: 'Description ' + number }))}
      watchStates={{}} canAdvance={episode < 3} auto onNext={() => setEpisode(episode + 1)}
      onSelect={(_season, n) => setEpisode(n)} onRetry={() => {}} />
  </div>;
}

it('opens the centered native modal and switches inside fullscreen', () => {
  render(<NativeHarness />);
  fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }));
  const container = document.fullscreenElement;
  expect(container).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Episodes' }));
  const modal = screen.getByRole('dialog', { name: 'Episodes' });
  expect(within(modal).getByText('Description 2')).toBeInTheDocument();
  fireEvent.click(within(modal).getByRole('button', { name: /Story 2/ }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.fullscreenElement).toBe(container);
  fireEvent.click(screen.getByRole('button', { name: 'Exit fullscreen' }));
  expect(document.fullscreenElement).toBeNull();
});

it('closes the drawer on Escape and supports touch opening of the menu', () => {
  render(<NativeHarness />);
  const trigger = screen.getByRole('button', { name: 'Episodes' });
  fireEvent.pointerDown(trigger, { pointerType: 'touch' });
  fireEvent.click(trigger);
  expect(screen.getByRole('dialog', { name: 'Episodes' })).toBeInTheDocument();
  expect(screen.getByLabelText('Season')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('browses another season without switching playback until an episode is selected', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    seasons: [{ number: 2, name: 'Season 2', episodeCount: 1 }],
    episodes: [{ number: 1, name: 'New story', overview: 'A new beginning', runtime: 52, still: null, airDate: null }],
  })));
  const select = vi.fn();
  render(<MovieTvEpisodeModal season={1} seasons={[{ number: 1, name: 'Season 1' }, { number: 2, name: 'Season 2' }]}
    tvId={1396} episode={1} episodes={[{ number: 1, title: 'First', image: null, airDate: null }]}
    watchStates={{}} onClose={() => {}} onSelect={select} />);
  fireEvent.change(screen.getByLabelText('Season'), { target: { value: '2' } });
  const episode = await screen.findByRole('button', { name: /New story/ });
  expect(screen.getByText('A new beginning')).toBeInTheDocument();
  expect(select).not.toHaveBeenCalled();
  fireEvent.click(episode);
  expect(select).toHaveBeenCalledWith(2, 1);
});

it('shows timestamp and progress for active and saved episodes in the modal', () => {
  const props = { season: 1, seasons: [{ number: 1, name: 'Season 1' }], tvId: 1396, episode: 1,
    episodes: [1, 2, 3].map(number => ({ number, title: 'Story ' + number, image: null, airDate: null, runtime: 60 })),
    onClose: () => {}, onSelect: () => {} };
  const { rerender } = render(<MovieTvEpisodeModal {...props}
    watchStates={{ '1:1': { status: 'in_progress', seconds: 180, duration: 3600, progress: .05 },
      '1:2': { status: 'in_progress', seconds: 900, duration: 3600, progress: .25 } }} />);
  expect(screen.getByText('3:00 / 1:00:00 · 5% watched')).toBeInTheDocument();
  expect(screen.getByText('15:00 / 1:00:00 · 25% watched')).toBeInTheDocument();
  rerender(<MovieTvEpisodeModal {...props} watchStates={{
    '1:1': { status: 'in_progress', seconds: 240, duration: 3600, progress: 240 / 3600 },
  }} />);
  expect(screen.getByText('4:00 / 1:00:00 · 7% watched')).toBeInTheDocument();
});
