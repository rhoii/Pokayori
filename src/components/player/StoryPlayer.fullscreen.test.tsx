import React, { useEffect, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
});

const story = { ...CURATED_STORIES[0], id: 'tmdb-tv-1396', mediaType: 'tv' as const,
  title: 'Breaking Bad', malId: null, originalLanguage: 'en', genres: ['Drama'] };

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
