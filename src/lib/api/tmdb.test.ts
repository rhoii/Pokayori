// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractTmdbId, fetchTmdbStoryById, normalizeTmdbMovie, normalizeTmdbTv } from './tmdb';

describe('TMDB dynamic story resolution & metadata', () => {
  const prevKey = process.env.TMDB_API_KEY;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (prevKey === undefined) delete process.env.TMDB_API_KEY;
    else process.env.TMDB_API_KEY = prevKey;
  });

  it('extracts stable TMDB movie and TV IDs accurately', () => {
    expect(extractTmdbId('tmdb-movie-27205')).toEqual({ type: 'movie', numericId: 27205 });
    expect(extractTmdbId('tmdb-tv-1399')).toEqual({ type: 'tv', numericId: 1399 });
    expect(extractTmdbId('anilist-anime-21')).toBeNull();
    expect(extractTmdbId('tmdb-movie-abc')).toBeNull();
  });

  it('normalizes movie and TV items with safe fallbacks for missing artwork', () => {
    const movie = normalizeTmdbMovie({ id: 101, title: 'Test Film', release_date: '2024-05-01', vote_average: 8.15 });
    expect(movie.id).toBe('tmdb-movie-101');
    expect(movie.year).toBe(2024);
    expect(movie.rating).toBe(8.2);
    expect(movie.coverImage).toBeNull();

    const tv = normalizeTmdbTv({ id: 202, name: 'Test Show', first_air_date: '2023-09-12', vote_average: 7.4 });
    expect(tv.id).toBe('tmdb-tv-202');
    expect(tv.mediaType).toBe('tv');
    expect(tv.unitLabel).toBe('eps');
  });

  it('hydrates full TMDB movie metadata (runtime, genres, director, cast) on direct recovery', async () => {
    process.env.TMDB_API_KEY = 'test-key';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          id: 27205,
          title: 'Inception',
          release_date: '2010-07-16',
          vote_average: 8.4,
          runtime: 148,
          status: 'Released',
          original_language: 'en',
          overview: 'A thief who steals corporate secrets.',
          genres: [{ id: 28, name: 'Action' }, { id: 878, name: 'Science Fiction' }],
          credits: {
            cast: [{ name: 'Leonardo DiCaprio' }, { name: 'Joseph Gordon-Levitt' }],
            crew: [{ name: 'Christopher Nolan', job: 'Director' }],
          },
        })
      )
    );

    const story = await fetchTmdbStoryById('movie', 27205);
    expect(story).not.toBeNull();
    expect(story?.id).toBe('tmdb-movie-27205');
    expect(story?.totalUnits).toBe(148);
    expect(story?.director).toBe('Christopher Nolan');
    expect(story?.cast).toEqual(['Leonardo DiCaprio', 'Joseph Gordon-Levitt']);
    expect(story?.genres).toEqual(['Action', 'Science Fiction']);
  });
});
