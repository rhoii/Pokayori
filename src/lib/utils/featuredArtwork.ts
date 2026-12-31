import { resolveArtworkUrl } from './artwork';

const TMDB_IMAGE = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(?:w\d+|original)(\/.+)$/;

function imageIdentity(src: string) {
  const match = src.match(TMDB_IMAGE);
  return match ? match[1] + match[2] : src;
}

/** Always serve full original resolution for TMDB hero backdrops so laptops never downscale to w1280. */
export function featuredArtworkSources(banner?: string | null, cover?: string | null) {
  if (!banner || (cover && imageIdentity(banner) === imageIdentity(cover))) return null;
  const match = banner.match(TMDB_IMAGE);
  return {
    src: match ? match[1] + 'original' + match[2] : banner,
    srcSet: undefined,
  };
}

export function isLandscapeArtwork(width: number, height: number) {
  return width > 0 && height > 0 && width / height >= 1.3;
}

export function featuredPosterSource(cover?: string | null) {
  return resolveArtworkUrl(cover, 'poster');
}
