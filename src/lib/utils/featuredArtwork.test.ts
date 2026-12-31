import { describe, expect, it } from 'vitest';
import {
  featuredArtworkSources,
  featuredPosterSource,
  isLandscapeArtwork,
} from './featuredArtwork';

describe('featured artwork', () => {
  it('requests responsive landscape TMDB images without upscaling posters', () => {
    const banner = 'https://image.tmdb.org/t/p/w1280/backdrop.jpg';
    const cover = 'https://image.tmdb.org/t/p/w500/poster.jpg';
    expect(featuredArtworkSources(banner, cover)).toEqual({
      src: 'https://image.tmdb.org/t/p/original/backdrop.jpg',
      srcSet: undefined,
    });
    expect(featuredArtworkSources('https://image.tmdb.org/t/p/w780/poster.jpg', cover)).toBeNull();
    expect(featuredPosterSource(cover)).toBe('https://image.tmdb.org/t/p/w780/poster.jpg');
  });

  it('handles missing and non-TMDB artwork without inventing CDN sizes', () => {
    expect(featuredArtworkSources(null, 'https://example.com/poster.jpg')).toBeNull();
    expect(featuredArtworkSources('https://example.com/banner.jpg')).toEqual({
      src: 'https://example.com/banner.jpg', srcSet: undefined,
    });
    expect(isLandscapeArtwork(1280, 720)).toBe(true);
    expect(isLandscapeArtwork(500, 750)).toBe(false);
    expect(isLandscapeArtwork(0, 0)).toBe(false);
  });
});
