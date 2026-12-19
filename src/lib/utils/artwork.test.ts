import { describe, expect, it } from 'vitest';
import { resolveArtworkSrcSet, resolveArtworkUrl } from './artwork';

describe('artwork adaptive resolution', () => {
  it('selects appropriate TMDB poster and backdrop sizes per variant and emits responsive srcset', () => {
    const tmdbPoster = 'https://image.tmdb.org/t/p/w500/abc123.jpg';
    expect(resolveArtworkUrl(tmdbPoster, 'thumbnail')).toBe('https://image.tmdb.org/t/p/w342/abc123.jpg');
    expect(resolveArtworkUrl(tmdbPoster, 'poster')).toBe('https://image.tmdb.org/t/p/w500/abc123.jpg');
    expect(resolveArtworkUrl(tmdbPoster, 'featured')).toBe('https://image.tmdb.org/t/p/w780/abc123.jpg');
    expect(resolveArtworkUrl(tmdbPoster, 'backdrop')).toBe('https://image.tmdb.org/t/p/original/abc123.jpg');

    const srcSet = resolveArtworkSrcSet(tmdbPoster, 'featured');
    expect(srcSet).toContain('w500/abc123.jpg 500w');
    expect(srcSet).toContain('w780/abc123.jpg 780w');
    expect(srcSet).toContain('original/abc123.jpg 1200w');
  });

  it('preserves AniList extraLarge (/large/) for posters/featured and steps down only for thumbnails', () => {
    const aniExtraLarge = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587.jpg';
    expect(resolveArtworkUrl(aniExtraLarge, 'thumbnail')).toBe(
      'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587.jpg'
    );
    expect(resolveArtworkUrl(aniExtraLarge, 'featured')).toBe(aniExtraLarge);
  });
});
