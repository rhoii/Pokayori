import { describe, expect, it } from 'vitest';
import { adjacentTvEpisode } from './tvEpisodeNavigation';

const seasons = [
  { number: 0, episodeCount: 3 }, { number: 7, episodeCount: 7 }, { number: 6, episodeCount: 10 },
];

describe('regular TV season navigation', () => {
  it('moves within a season and across its boundary in both directions', () => {
    expect(adjacentTvEpisode(1, { season: 6, episode: 9 }, 10, seasons)).toEqual({ season: 6, episode: 10 });
    expect(adjacentTvEpisode(1, { season: 6, episode: 10 }, 10, seasons)).toEqual({ season: 7, episode: 1 });
    expect(adjacentTvEpisode(-1, { season: 7, episode: 1 }, 7, seasons)).toEqual({ season: 6, episode: 10 });
    expect(adjacentTvEpisode(1, { season: 7, episode: 7 }, 7, seasons)).toBeNull();
  });

  it('skips missing seasons and specials without guessing an unknown boundary', () => {
    expect(adjacentTvEpisode(1, { season: 2, episode: 4 }, 4, [{ number: 5, episodeCount: 2 }]))
      .toEqual({ season: 5, episode: 1 });
    expect(adjacentTvEpisode(1, { season: 2, episode: 4 }, null, seasons)).toBeNull();
    expect(adjacentTvEpisode(-1, { season: 1, episode: 1 }, 4, seasons)).toBeNull();
    expect(adjacentTvEpisode(1, { season: 0, episode: 3 }, 3, seasons)).toBeNull();
  });
});
