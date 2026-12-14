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
  unitLabel: 'min' | 'eps' | 'ch'
): string {
  if (totalUnits === null || totalUnits <= 0) {
    return unitLabel === 'min' ? 'Feature film' : unitLabel === 'eps' ? 'Ongoing eps' : 'Ongoing ch';
  }
  return `${totalUnits} ${unitLabel}`;
}
