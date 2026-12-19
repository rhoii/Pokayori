import type { MappedEpisodeInfo } from './anime-metadata';

export interface TmdbEpisodeArtwork {
  title: string | null;
  image: string | null;
  runtime: number | null;
  overview: string | null;
  airDate: string | null;
}

function titleKey(title?: string | null) {
  return (title ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Numbers alone can differ between TVDB and TMDB ordering. */
export function matchEpisodeArtwork(
  episode: MappedEpisodeInfo,
  seasons: Map<number, Map<number, TmdbEpisodeArtwork>>
): TmdbEpisodeArtwork | undefined {
  if (!episode.providerSeasonNumber || !episode.providerEpisodeNumber) return undefined;
  const candidate = seasons.get(episode.providerSeasonNumber)?.get(episode.providerEpisodeNumber);
  if (!candidate) return undefined;
  const date = episode.airDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  const sameDate = Boolean(date && date === candidate.airDate?.slice(0, 10));
  const title = titleKey(episode.title);
  const sameTitle = Boolean(title && !/^episode\d+$/.test(title) && title === titleKey(candidate.title));
  return sameDate || sameTitle ? candidate : undefined;
}

/** Bound upstream requests for long-running shows, prioritizing missing art. */
export function artworkSeasons(episodes: MappedEpisodeInfo[], limit = 4): number[] {
  const valid = episodes.filter(e => !e.isSpecial && e.providerSeasonNumber && e.providerEpisodeNumber);
  return [...new Set([...valid.filter(e => !e.image), ...valid]
    .map(e => e.providerSeasonNumber!))].slice(0, limit);
}
