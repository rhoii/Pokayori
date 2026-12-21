import { describe, expect, it } from 'vitest';
import { storyLoadingMode } from './storyLoadingMode';

describe('story route loading destination', () => {
  it.each([
    ['tmdb-movie-123', 'movie', 'watch'],
    ['tmdb-tv-123', 'tv', 'watch'],
    ['anilist-anime-123', 'anime', 'watch'],
    ['anilist-manga-123', 'manga', 'read'],
    ['anilist-manhwa-123', 'manhwa', 'read'],
  ] as const)('uses the requested media layout for %s', (id, type, mode) => {
    expect(storyLoadingMode(id, '1', type)).toBe(mode);
    expect(storyLoadingMode(id, undefined, type)).toBe('details');
    expect(storyLoadingMode(id, '1')).toBe(mode);
  });

  it('does not treat invalid open parameters as playback', () => {
    expect(storyLoadingMode('anilist-manga-123', ['1', '0'])).toBe('details');
  });
});
