import { describe, expect, it } from 'vitest';
import { storyPath, storyRouteId } from './storyUrl';

describe('story URLs', () => {
  it('uses readable, unique movie and TV paths while retaining provider IDs', () => {
    expect(storyPath({ id: 'tmdb-tv-1399', title: 'Game of Thrones' })).toBe('/story/game-of-thrones-tv-1399');
    expect(storyRouteId('game-of-thrones-tv-1399')).toBe('tmdb-tv-1399');
    expect(storyRouteId('tmdb-movie-1399')).toBe('tmdb-movie-1399');
    expect(storyPath({ id: 'tmdb-movie-1399', title: 'Game of Thrones' })).toBe('/story/game-of-thrones-movie-1399');
  });
  it('keeps existing non-TMDB paths', () => {
    expect(storyPath({ id: 'frieren-anime', title: 'Frieren' })).toBe('/story/frieren-anime');
    expect(storyRouteId('frieren-anime')).toBe('frieren-anime');
  });
});
