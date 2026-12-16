import * as cheerio from 'cheerio';
import { compliantFetch } from '@/lib/scraper/httpClient';
import { sanitizeExternalUrl, sanitizeSynopsis } from '@/lib/utils/sanitize';
import type { AdapterScrapeResult, MetadataScraperAdapter, ScrapeOptions } from '@/lib/scraper/types';
import type { MediaType, MoodTag, StoryItem } from '@/types/story';

function parseIsoDurationMinutes(iso?: string | null): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!match) return null;
  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const mins = match[2] ? Number.parseInt(match[2], 10) : 0;
  const total = hours * 60 + mins;
  return total > 0 ? total : null;
}

function extractNames(val: unknown): string[] {
  if (!val) return [];
  const arr = Array.isArray(val) ? val : [val];
  const names: string[] = [];
  for (const item of arr) {
    if (typeof item === 'string' && item.trim()) {
      names.push(item.trim());
    } else if (item && typeof item === 'object' && typeof (item as { name?: unknown }).name === 'string') {
      names.push(String((item as { name: string }).name).trim());
    }
  }
  return names;
}

function inferMediaTypeFromSchema(schemaType: string, fallback: MediaType): MediaType {
  const lower = schemaType.toLowerCase();
  if (lower.includes('movie') || lower.includes('film')) return 'movie';
  if (lower.includes('tvseries') || lower.includes('tvshow')) return 'tv';
  if (lower.includes('comic') || lower.includes('book')) return 'manga';
  return fallback;
}

/**
 * Extracts structured public metadata from an HTML document using JSON-LD
 * (schema.org) and Open Graph meta tags. Pure function — easy to unit test.
 */
export function extractMetadataFromHtml(
  html: string,
  sourceUrl: string,
  defaultMediaType: MediaType = 'movie'
): StoryItem | null {
  const $ = cheerio.load(html);
  const parsedUrl = new URL(sourceUrl);

  // 1. Parse JSON-LD structured data blocks
  let ld: Record<string, unknown> | null = null;
  $('script[type="application/ld+json"]').each((_, el) => {
    if (ld) return;
    try {
      const raw = JSON.parse($(el).text());
      const candidates = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.['@graph'])
          ? raw['@graph']
          : [raw];
      for (const c of candidates) {
        const typeStr = String(c?.['@type'] ?? '').toLowerCase();
        if (
          typeStr.includes('movie') ||
          typeStr.includes('tvseries') ||
          typeStr.includes('book') ||
          typeStr.includes('comic') ||
          typeStr.includes('creativework')
        ) {
          ld = c as Record<string, unknown>;
          break;
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  const ogTitle =
    $('meta[property="og:title"]').attr('content')?.trim() ||
    $('title').first().text().trim();
  const ogDesc =
    $('meta[property="og:description"]').attr('content')?.trim() ||
    $('meta[name="description"]').attr('content')?.trim();
  const ogImage = $('meta[property="og:image"]').attr('content')?.trim() ?? null;

  const ldObj = ld as Record<string, unknown> | null;
  const title = (typeof ldObj?.name === 'string' && ldObj.name.trim()) || ogTitle;
  if (!title) return null;

  const mediaType = ldObj?.['@type']
    ? inferMediaTypeFromSchema(String(ldObj['@type']), defaultMediaType)
    : defaultMediaType;

  const altTitles = extractNames(ldObj?.alternateName);
  const releaseDate =
    typeof ldObj?.datePublished === 'string'
      ? ldObj.datePublished
      : typeof ldObj?.dateCreated === 'string'
        ? ldObj.dateCreated
        : null;
  const yearMatch = releaseDate?.match(/\d{4}/);
  const year = yearMatch ? Number.parseInt(yearMatch[0], 10) : null;

  const genres = extractNames(ldObj?.genre);
  const directors = extractNames(ldObj?.director);
  const actors = extractNames(ldObj?.actor);
  const authors = extractNames(ldObj?.author);
  const illustrators = extractNames(ldObj?.illustrator);

  const ratingObj = ldObj?.aggregateRating as { ratingValue?: unknown } | undefined;
  const rawRating = ratingObj?.ratingValue ? Number(ratingObj.ratingValue) : null;
  const rating =
    rawRating !== null && Number.isFinite(rawRating) && rawRating > 0
      ? Number(Math.min(10, rawRating).toFixed(1))
      : null;

  const runtimeMinutes = parseIsoDurationMinutes(
    typeof ldObj?.duration === 'string' ? ldObj.duration : null
  );

  const coverCandidate =
    typeof ldObj?.image === 'string'
      ? ldObj.image
      : ldObj?.image && typeof (ldObj.image as { url?: unknown }).url === 'string'
        ? String((ldObj.image as { url: string }).url)
        : ogImage;

  const safeCover = sanitizeExternalUrl(coverCandidate);
  const safeSource = sanitizeExternalUrl(sourceUrl);
  const slug = `web-${mediaType}-${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;

  const moods: MoodTag[] = genres.some((g) => /thriller|mystery|horror/i.test(g))
    ? ['late-night-thriller']
    : genres.some((g) => /drama|romance/i.test(g))
      ? ['bittersweet-beauty']
      : ['slow-burn-cinema'];

  return {
    id: slug,
    slug,
    title,
    nativeTitle: altTitles[0] ?? null,
    alternativeTitles: altTitles,
    mediaType,
    year,
    releaseDate,
    status: mediaType === 'movie' ? 'completed' : 'unknown',
    rating,
    coverImage: safeCover,
    bannerImage: null,
    synopsis: sanitizeSynopsis(
      (typeof ldObj?.description === 'string' ? ldObj.description : null) ?? ogDesc
    ),
    genres,
    tags: genres,
    moods,
    totalUnits: mediaType === 'movie' ? runtimeMinutes : null,
    unitLabel: mediaType === 'movie' ? 'min' : mediaType === 'tv' || mediaType === 'anime' ? 'eps' : 'ch',
    franchiseId: null,
    externalLinks: safeSource
      ? [{ label: `Source: ${parsedUrl.hostname}`, url: safeSource, kind: 'info' }]
      : [],
    source: 'web',
    director: directors[0] ?? null,
    cast: actors.slice(0, 10),
    runtimeMinutes,
    author: authors[0] ?? null,
    artist: illustrators[0] ?? null,
    originalLanguage: typeof ldObj?.inLanguage === 'string' ? ldObj.inLanguage : null,
    sourceUrl: safeSource,
    sourceName: parsedUrl.hostname,
    lastScrapedAt: new Date().toISOString(),
  };
}

export class HtmlMetadataAdapter implements MetadataScraperAdapter {
  public readonly name = 'html-structured-metadata';
  public readonly supportedCategories: MediaType[] = ['movie', 'tv', 'anime', 'manga', 'manhwa'];

  public async collect(options: ScrapeOptions): Promise<AdapterScrapeResult> {
    const urls = (options.urls ?? []).slice(0, options.limit);
    const items: StoryItem[] = [];
    const errors: string[] = [];

    for (const url of urls) {
      try {
        const res = await compliantFetch(url, { minDelayMs: 1200 });
        if (!res.ok) {
          errors.push(`HTTP ${res.status} fetching ${url}`);
          continue;
        }
        const html = await res.text();
        const fallbackType: MediaType =
          options.category === 'all' ? 'movie' : options.category;
        const item = extractMetadataFromHtml(html, url, fallbackType);
        if (item) {
          items.push(item);
        } else {
          errors.push(`No structured metadata found at ${url}`);
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Failed to scrape ${url}`);
      }
    }

    return { adapter: this.name, items, errors };
  }
}
