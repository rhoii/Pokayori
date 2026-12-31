import { describe, expect, it } from 'vitest';
import { resolveArtworkSrcSet, resolveArtworkUrl } from './artwork';

describe('artwork adaptive resolution', () => {
  it('selects appropriate TMDB poster and backdrop sizes per variant and emits responsive srcset', () => {
    const tmdbPoster = 'https://image.tmdb.org/t/p/w500/abc123.jpg';
    expect(resolveArtworkUrl(tmdbPoster, 'thumbnail')).toBe('https://image.tmdb.org/t/p/w500/abc123.jpg');
    expect(resolveArtworkUrl(tmdbPoster, 'poster')).toBe('https://image.tmdb.org/t/p/w780/abc123.jpg');
    expect(resolveArtworkUrl(tmdbPoster, 'featured')).toBe('https://image.tmdb.org/t/p/original/abc123.jpg');
    expect(resolveArtworkUrl(tmdbPoster, 'backdrop')).toBe('https://image.tmdb.org/t/p/original/abc123.jpg');

    const srcSet = resolveArtworkSrcSet(tmdbPoster, 'featured');
    expect(srcSet).toContain('w1280/abc123.jpg 1280w');
    expect(srcSet).toContain('original/abc123.jpg 1920w');
  });

  it('preserves and upgrades AniList covers to /large/ for crisp rendering across variants', () => {
    const aniExtraLarge = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587.jpg';
    const aniMedium = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587.jpg';
    expect(resolveArtworkUrl(aniExtraLarge, 'thumbnail')).toBe(aniExtraLarge);
    expect(resolveArtworkUrl(aniMedium, 'poster')).toBe(aniExtraLarge);
    expect(resolveArtworkUrl(aniExtraLarge, 'featured')).toBe(aniExtraLarge);
  });
});
