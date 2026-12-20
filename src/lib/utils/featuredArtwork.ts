import { resolveArtworkUrl } from './artwork';

const TMDB_IMAGE = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(?:w\d+|original)(\/.+)$/;

function imageIdentity(src: string) {
  const match = src.match(TMDB_IMAGE);
  return match ? match[1] + match[2] : src;
}

/** Only request landscape sizes for a distinct, provider-supplied backdrop. */
export function featuredArtworkSources(banner?: string | null, cover?: string | null) {
  if (!banner || (cover && imageIdentity(banner) === imageIdentity(cover))) return null;
  const match = banner.match(TMDB_IMAGE);
  return {
    src: match ? match[1] + 'w1280' + match[2] : banner,
    srcSet: match
      ? match[1] + 'w780' + match[2] + ' 780w, ' + match[1] + 'w1280' + match[2] + ' 1280w'
      : undefined,
  };
}

export function isLandscapeArtwork(width: number, height: number) {
  return width > 0 && height > 0 && width / height >= 1.3;
}

export function featuredPosterSource(cover?: string | null) {
  return resolveArtworkUrl(cover, 'poster');
}
