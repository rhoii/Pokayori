/**
 * Strips HTML tags and decodes common HTML entities from API descriptions
 * (e.g. AniList GraphQL descriptions) so synopses render safely as plain text.
 */
export function sanitizeSynopsis(raw: string | null | undefined): string {
  if (!raw) {
    return 'No synopsis available yet. Settle in and discover this story at your own pace.';
  }

  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Validates that an external link uses https:// (rejecting javascript:, data:, etc.).
 */
export function sanitizeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatUnitText(
  totalUnits: number | null,
  unitLabel: 'min' | 'eps' | 'ch',
  status?: import('@/types/story').StoryReleaseStatus
): string {
  const count = totalUnits && totalUnits > 0 ? totalUnits + ' ' + unitLabel : '';
  const label = !status || status === 'unknown' ? '' : status === 'hiatus' ? 'On hiatus'
    : status[0].toUpperCase() + status.slice(1);
  if (unitLabel === 'min' && (!label || status === 'completed')) return count || 'Feature film';
  return [count, label].filter(Boolean).join(' \u00b7 ') || (unitLabel === 'eps' ? 'Series' : 'Chapters');
}

/**
 * Idempotently formats an episode identifier or label:
 * - 11 -> "Episode 11"
 * - "Ep 11" / "Ep. 11" -> "Episode 11"
 * - "Episode 11" -> "Episode 11"
 * - "Season 2, Episode 4" -> "Season 2, Episode 4"
 * - Preserves decimals (12.5), specials, and episode titles.
 */
export function formatEpisodeLabel(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const str = String(raw).trim();
  if (!str) return '';
  if (/^season\s+\d+/i.test(str)) return str;
  if (/^episode\b/i.test(str)) return str.replace(/^episode\s*/i, 'Episode ');
  if (/^ep\.?(?=\s|\d)/i.test(str)) return str.replace(/^ep\.?\s*/i, 'Episode ');
  if (/^\d+(?:\.\d+)?$/.test(str)) return `Episode ${str}`;
  return str;
}

/**
 * Idempotently formats a chapter identifier or label:
 * - 25 -> "Chapter 25"
 * - "Ch 25" / "Ch. 25" -> "Chapter 25"
 * - "Chapter 25" -> "Chapter 25"
 * - Preserves decimals (25.5) and special chapter names.
 */
export function formatChapterLabel(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const str = String(raw).trim();
  if (!str) return '';
  if (/^chapter\b/i.test(str)) return str.replace(/^chapter\s*/i, 'Chapter ');
  if (/^ch\.?(?=\s|\d)/i.test(str)) return str.replace(/^ch\.?\s*/i, 'Chapter ');
  if (/^\d+(?:\.\d+)?$/.test(str)) return `Chapter ${str}`;
  return str;
}
