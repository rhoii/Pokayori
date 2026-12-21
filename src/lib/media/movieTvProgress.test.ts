import { afterEach, describe, expect, it } from 'vitest';
import { movieTvEpisodeStates, movieTvResume, playbackProgress, saveMovieTvProgress, toggleMovieTvWatched } from './movieTvProgress';

const first = { type: 'tv' as const, id: 1396, storyId: 'tmdb-tv-1396', season: 1, episode: 4 };
afterEach(() => localStorage.clear());

describe('movie and TV playback progress', () => {
  it('calculates from actual duration and handles unknown or invalid values', () => {
    expect(playbackProgress(182, 3522)).toEqual({ seconds: 182, duration: 3522, progress: 182 / 3522 });
    expect(playbackProgress(10, Infinity)).toEqual({ seconds: 10 });
    expect(playbackProgress(150, 100)).toEqual({ seconds: 100, duration: 100, progress: 1 });
    expect(playbackProgress(NaN, 100)).toBeNull();
  });

  it('isolates seasons, episodes and titles and restores the saved position', () => {
    saveMovieTvProgress(first, 182, 3522);
    expect(movieTvResume(first)).toBe(182);
    expect(movieTvResume({ ...first, episode: 5 })).toBe(0);
    expect(movieTvResume({ ...first, season: 2 })).toBe(0);
    expect(movieTvResume({ ...first, id: 42, storyId: 'other' })).toBe(0);
    expect(movieTvEpisodeStates(first.storyId, 'tv', first.id)['1:4']).toMatchObject({ status: 'in_progress', seconds: 182 });
    saveMovieTvProgress(first, 0, 3522);
    expect(movieTvResume(first)).toBe(0);
  });

  it('completes only on a genuine end and supports unmarking', () => {
    expect(saveMovieTvProgress(first, 84, 100)?.['1:4'].status).toBe('in_progress');
    expect(saveMovieTvProgress(first, 85, 100)?.['1:4'].status).toBe('in_progress');
    expect(movieTvResume(first)).toBe(85);
    expect(saveMovieTvProgress(first, 100, 100, true)?.['1:4'].status).toBe('watched');
    expect(movieTvResume(first)).toBe(0);
    expect(toggleMovieTvWatched(first)['1:4']).toBeUndefined();
    expect(movieTvEpisodeStates(first.storyId, 'tv', first.id)['1:4']).toBeUndefined();
  });

  it('keeps a near-finished episode in progress and never creates the next episode', () => {
    expect(saveMovieTvProgress(first, 3142, 3223)?.['1:4']).toMatchObject({
      status: 'in_progress', seconds: 3142, duration: 3223,
    });
    expect(movieTvEpisodeStates(first.storyId, 'tv', first.id)['1:5']).toBeUndefined();
    expect(saveMovieTvProgress(first, 3223, 3223, true)?.['1:4'].status).toBe('watched');
    expect(movieTvEpisodeStates(first.storyId, 'tv', first.id)['1:5']).toBeUndefined();
  });

  it('tracks a replay separately from historical completion', () => {
    saveMovieTvProgress(first, 100, 100, true);
    expect(saveMovieTvProgress(first, 12, 100)?.['1:4']).toMatchObject({
      status: 'in_progress', seconds: 12, previouslyWatched: true,
    });
    expect(movieTvResume(first)).toBe(12);
    expect(saveMovieTvProgress(first, 100, 100, true)?.['1:4'].status).toBe('watched');
  });

  it('does not complete an episode on an early ended event or without a duration', () => {
    expect(saveMovieTvProgress(first, 20, 100, true)?.['1:4'].status).toBe('in_progress');
    expect(saveMovieTvProgress({ ...first, episode: 5 }, 20, undefined, true)?.['1:5'].status).toBe('in_progress');
  });

  it('rejects older samples after a newer seek and prefers canonical progress on resume', () => {
    saveMovieTvProgress(first, 60, 100, false, 200);
    saveMovieTvProgress(first, 20, 100, false, 300);
    saveMovieTvProgress(first, 75, 100, false, 250);
    expect(movieTvResume(first)).toBe(20);
    localStorage.setItem('pokayori:play:tmdb-tv-1396:1:4', '90');
    expect(movieTvResume(first)).toBe(20);
    expect(movieTvEpisodeStates(first.storyId, 'tv', first.id)['1:4'].seconds).toBe(20);
  });
});
