import { describe, expect, it } from 'vitest';
import { normalizeCrossMapping, type MappedEpisodeInfo } from './anime-metadata';
import { artworkSeasons, matchEpisodeArtwork, type TmdbEpisodeArtwork } from './episodeArtwork';

describe('episode artwork matching', () => {
  const episode: MappedEpisodeInfo = {
    episodeNumber: 1, providerSeasonNumber: 3, providerEpisodeNumber: 1,
    absoluteEpisodeNumber: 51, title: 'The Return', airDate: '2024-10-02', isSpecial: false,
  };
  const image: TmdbEpisodeArtwork = {
    title: 'The Return', image: 'https://image.tmdb.org/t/p/w300/episode.jpg',
    airDate: '2024-10-02', runtime: 24, overview: null,
  };

  it('uses the linked season and verifies the episode identity', () => {
    const seasons = new Map([[1, new Map([[1, { ...image, title: 'Pilot', airDate: '2020-01-01' }]])],
      [3, new Map([[1, image]])]]);
    expect(matchEpisodeArtwork(episode, seasons)).toBe(image);
    expect(matchEpisodeArtwork({ ...episode, title: 'Different', airDate: '2024-10-03' }, seasons)).toBeUndefined();
    expect(matchEpisodeArtwork({ ...episode, providerSeasonNumber: undefined }, seasons)).toBeUndefined();
  });

  it('preserves provider-local numbering for split seasons and excludes specials from batch requests', () => {
    const mapped = normalizeCrossMapping(null, {
      mappings: { anilist_id: 123, themoviedb_id: 456 },
      episodes: {
        '1': { seasonNumber: 3, episodeNumber: 1, absoluteEpisodeNumber: 51 },
        S1: { seasonNumber: 0, episodeNumber: 1 },
      },
    }, { anilistId: 123 });
    expect(mapped?.episodeTmdbId).toBe(456);
    expect(mapped?.episodes[0]).toMatchObject({ episodeNumber: 1, providerSeasonNumber: 3, providerEpisodeNumber: 1 });
    expect(artworkSeasons(mapped!.episodes)).toEqual([3]);
    expect(normalizeCrossMapping(null, { mappings: { anilist_id: 999, themoviedb_id: 456 } },
      { anilistId: 123 })?.episodeTmdbId).toBeUndefined();
  });

  it('bounds batch requests for long series and prioritizes missing images', () => {
    const episodes = Array.from({ length: 20 }, (_, i) => ({
      ...episode, providerSeasonNumber: i + 1, image: i === 19 ? undefined : 'https://example.org/image.jpg',
    }));
    expect(artworkSeasons(episodes)).toEqual([20, 1, 2, 3]);
  });
});
