export type ArtworkVariant = 'thumbnail' | 'poster' | 'featured' | 'backdrop';

const TMDB_SIZE_RE = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(w\d+|original)(\/.+)$/;
const ANILIST_COVER_RE = /^(https:\/\/s4\.anilist\.co\/file\/anilistcdn\/media\/[^/]+\/cover\/)(small|medium|large)(\/.+)$/;

const TMDB_VARIANT_SIZE: Record<ArtworkVariant, string> = {
  thumbnail: 'w342',
  poster: 'w500',
  featured: 'w780',
  backdrop: 'original',
};

const DEFAULT_SIZES: Record<ArtworkVariant, string> = {
  thumbnail: '(max-width: 640px) 72px, 96px',
  poster: '(max-width: 640px) 46vw, (max-width: 1024px) 25vw, 220px',
  featured: '(max-width: 768px) 92vw, (max-width: 1280px) 40vw, 440px',
  backdrop: '100vw',
};

/**
 * Selects an adaptive CDN resolution for TMDB and AniList artwork URLs
 * without upscaling unverified third-party URLs.
 */
export function resolveArtworkUrl(
  src: string | null | undefined,
  variant: ArtworkVariant = 'poster'
): string | null {
  if (!src) return null;

  const tmdbMatch = src.match(TMDB_SIZE_RE);
  if (tmdbMatch) {
    return `${tmdbMatch[1]}${TMDB_VARIANT_SIZE[variant]}${tmdbMatch[3]}`;
  }

  // Step down AniList extraLarge (/large/) to /medium/ only for small thumbnails
  if (variant === 'thumbnail') {
    const aniMatch = src.match(ANILIST_COVER_RE);
    if (aniMatch && aniMatch[2] === 'large') {
      return `${aniMatch[1]}medium${aniMatch[3]}`;
    }
  }

  return src;
}

/**
 * Emits responsive srcset candidates for TMDB images so Retina/HiDPI displays
 * receive appropriately sharp resolutions.
 */
export function resolveArtworkSrcSet(
  src: string | null | undefined,
  variant: ArtworkVariant = 'poster'
): string | undefined {
  if (!src) return undefined;
  const tmdbMatch = src.match(TMDB_SIZE_RE);
  if (!tmdbMatch) return undefined;

  const [, prefix, , suffix] = tmdbMatch;
  switch (variant) {
    case 'thumbnail':
      return `${prefix}w185${suffix} 185w, ${prefix}w342${suffix} 342w`;
    case 'poster':
      return `${prefix}w342${suffix} 342w, ${prefix}w500${suffix} 500w, ${prefix}w780${suffix} 780w`;
    case 'featured':
      return `${prefix}w500${suffix} 500w, ${prefix}w780${suffix} 780w, ${prefix}original${suffix} 1200w`;
    case 'backdrop':
      return `${prefix}w780${suffix} 780w, ${prefix}w1280${suffix} 1280w, ${prefix}original${suffix} 1920w`;
  }
}

export function defaultArtworkSizes(variant: ArtworkVariant = 'poster'): string {
  return DEFAULT_SIZES[variant];
}
