import { afterEach, expect, it } from 'vitest';
import { loadMovieTvSeekStep, movieTvSeekTarget, saveMovieTvSeekStep } from './movieTvSeek';

afterEach(() => localStorage.clear());

it('defaults to five seconds and persists valid movie/TV intervals', () => {
  expect(loadMovieTvSeekStep()).toBe(5);
  saveMovieTvSeekStep(15);
  expect(loadMovieTvSeekStep()).toBe(15);
  expect(movieTvSeekTarget(3, 100, -15)).toBe(0);
  expect(movieTvSeekTarget(98, 100, 15)).toBe(100);
  expect(movieTvSeekTarget(20, Infinity, 5)).toBeNull();
});
