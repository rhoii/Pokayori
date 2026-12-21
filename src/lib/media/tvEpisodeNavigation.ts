type SeasonSummary = { number: number; episodeCount: number };
export type TvEpisodePosition = { season: number; episode: number };

/** Navigate regular seasons using their own counts; specials stay within their season. */
export function adjacentTvEpisode(
  direction: -1 | 1,
  current: TvEpisodePosition,
  total: number | null | undefined,
  seasons: readonly SeasonSummary[],
): TvEpisodePosition | null {
  const { season, episode } = current;
  if (direction === 1 && total && episode < total) return { season, episode: episode + 1 };
  if (direction === -1 && episode > 1) return { season, episode: episode - 1 };
  if (season <= 0 || (direction === 1 && !total)) return null;
  const regular = seasons.filter(item => Number.isSafeInteger(item.number) && item.number > 0 &&
    Number.isSafeInteger(item.episodeCount) && item.episodeCount > 0);
  const adjacent = regular.filter(item => direction === 1 ? item.number > season : item.number < season)
    .sort((a, b) => direction * (a.number - b.number))[0];
  if (!adjacent) return null;
  return { season: adjacent.number, episode: direction === 1 ? 1 : adjacent.episodeCount };
}
