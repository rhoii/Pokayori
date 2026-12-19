export function explicitSeason(title: string): number | null {
  const match = title.match(/\bSeason\s+(\d+)\b|\b(\d+)(?:st|nd|rd|th)\s+Season\b/i);
  return match ? Number(match[1] ?? match[2]) || null : null;
}

function seasonNumbers(titles: (string | null | undefined)[]) {
  return new Set(titles.flatMap((title) => title ? [explicitSeason(title)].filter((n): n is number => n !== null) : []));
}

export function seasonFromTitles(titles: (string | null | undefined)[]): number | null {
  const numbers = seasonNumbers(titles);
  return numbers.size === 1 ? [...numbers][0] : null;
}

export function hasConflictingSeasons(titles: (string | null | undefined)[]) {
  return seasonNumbers(titles).size > 1;
}
