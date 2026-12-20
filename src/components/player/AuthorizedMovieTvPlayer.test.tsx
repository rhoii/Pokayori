import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { AuthorizedMovieTvPlayer } from './AuthorizedMovieTvPlayer';
import type { ArtHlsPlayerProps } from './ArtHlsPlayer';

vi.mock('@/lib/store/shelfStore', () => ({ useOptionalShelf: () => null }));
vi.mock('./ArtHlsPlayer', () => ({
  ArtHlsPlayer: ({ sources, subtitles, onEnded, resumeKey }: ArtHlsPlayerProps) => (
    <div>
      <span>{sources[0]?.label}</span>
      <span>{subtitles?.[0]?.label}</span>
      <span>{resumeKey}</span>
      <button onClick={onEnded}>End</button>
    </div>
  ),
}));

afterEach(() => vi.unstubAllGlobals());

it('loads the selected TV episode and passes subtitles and progress to the player', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({
    sources: [{ id: 'main', url: 'https://media.example.org/main.m3u8', type: 'hls', label: 'Main' }],
    subtitles: [{ url: 'https://media.example.org/en.vtt', label: 'English' }],
  }));
  vi.stubGlobal('fetch', fetcher);
  const ended = vi.fn();
  render(<AuthorizedMovieTvPlayer story={CURATED_STORIES[0]} identity={{ type: 'tv', id: 123, season: 2, episode: 3 }}
    resumeKey="progress-key" autoNext onEnded={ended} onFallback={() => {}} />);
  await screen.findByText('Main');
  expect(fetcher).toHaveBeenCalledWith('/api/movie-tv/authorized?type=tv&id=123&season=2&episode=3', expect.anything());
  expect(screen.getByText('English')).toBeInTheDocument();
  expect(screen.getByText('progress-key')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'End' }));
  expect(ended).toHaveBeenCalledOnce();
});

it('offers retry and a manual fallback for unavailable movies', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetcher);
  const fallback = vi.fn();
  render(<AuthorizedMovieTvPlayer story={CURATED_STORIES[0]} identity={{ type: 'movie', id: 456 }}
    resumeKey="movie-key" autoNext={false} onEnded={() => {}} onFallback={fallback} />);
  await screen.findByRole('button', { name: 'Use Sadaharu' });
  expect(fetcher).toHaveBeenCalledWith('/api/movie-tv/authorized?type=movie&id=456', expect.anything());
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  fireEvent.click(await screen.findByRole('button', { name: 'Use Sadaharu' }));
  expect(fallback).toHaveBeenCalledOnce();
});
