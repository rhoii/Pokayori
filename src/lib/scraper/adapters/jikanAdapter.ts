import { compliantFetch } from '@/lib/scraper/httpClient';
import { sanitizeExternalUrl, sanitizeSynopsis } from '@/lib/utils/sanitize';
import type { AdapterScrapeResult, MetadataScraperAdapter, ScrapeOptions } from '@/lib/scraper/types';
import type { MediaType, MoodTag, StoryItem, StoryReleaseStatus } from '@/types/story';

const JIKAN_BASE = 'https://api.jikan.moe/v4';

interface JikanEntry {
  mal_id: number;
  url?: string;
  title?: string;
  title_english?: string | null;
  title_japanese?: string | null;
  title_synonyms?: string[];
  type?: string | null;
  status?: string | null;
  score?: number | null;
  synopsis?: string | null;
  episodes?: number | null;
  chapters?: number | null;
  year?: number | null;
  aired?: { from?: string | null } | null;
  published?: { from?: string | null } | null;
  images?: { jpg?: { large_image_url?: string | null; image_url?: string | null } } | null;
  genres?: Array<{ name: string }>;
  themes?: Array<{ name: string }>;
  authors?: Array<{ name: string }>;
}

function mapJikanStatus(raw?: string | null): StoryReleaseStatus {
  const lower = (raw ?? '').toLowerCase();
  if (lower.includes('hiatus')) return 'hiatus';
  if (lower.includes('finished') || lower.includes('complete')) return 'completed';
  if (lower.includes('not yet')) return 'upcoming';
  if (/cancel|discontinued/.test(lower)) return 'cancelled';
  return /airing|publishing/.test(lower) ? 'ongoing' : 'unknown';
}

function inferMoods(genres: string[]): MoodTag[] {
  const lower = genres.map((g) => g.toLowerCase());
  const moods: MoodTag[] = [];
  if (lower.includes('slice of life') || lower.includes('comedy')) moods.push('warm-slice-of-life');
  if (lower.includes('mystery') || lower.includes('suspense') || lower.includes('psychological')) {
    moods.push('late-night-thriller');
  }
  if (lower.includes('drama') || lower.includes('romance')) moods.push('bittersweet-beauty');
  if (lower.includes('adventure') || lower.includes('fantasy') || lower.includes('action')) {
    moods.push('grand-adventure');
  }
  return moods.length > 0 ? moods : ['rainy-comfort'];
}

export function normalizeJikanEntry(entry: JikanEntry, mediaType: MediaType): StoryItem {
  const title = entry.title_english || entry.title || 'Untitled';
  const altTitles = [
    entry.title,
    entry.title_japanese,
    ...(entry.title_synonyms ?? []),
  ].filter((t): t is string => Boolean(t && t !== title));

  const genres = (entry.genres ?? []).map((g) => g.name);
  const tags = (entry.themes ?? []).map((t) => t.name);
  const releaseDate = entry.aired?.from ?? entry.published?.from ?? null;
  const year =
    entry.year ?? (releaseDate ? Number.parseInt(releaseDate.slice(0, 4), 10) || null : null);
  const authors = (entry.authors ?? []).map((a) => a.name);
  const safeUrl = sanitizeExternalUrl(entry.url);

  return {
    id: `jikan-${mediaType}-${entry.mal_id}`,
    slug: `jikan-${mediaType}-${entry.mal_id}`,
    title,
    nativeTitle: entry.title_japanese ?? null,
    alternativeTitles: altTitles,
    mediaType,
    year,
    releaseDate: releaseDate ? releaseDate.slice(0, 10) : null,
    status: mapJikanStatus(entry.status),
    rating: typeof entry.score === 'number' ? Number(entry.score.toFixed(1)) : null,
    coverImage: sanitizeExternalUrl(
      entry.images?.jpg?.large_image_url ?? entry.images?.jpg?.image_url
    ),
    bannerImage: null,
    synopsis: sanitizeSynopsis(entry.synopsis),
    genres,
    tags,
    moods: inferMoods(genres),
    totalUnits: mediaType === 'anime' ? (entry.episodes ?? null) : (entry.chapters ?? null),
    unitLabel: mediaType === 'anime' ? 'eps' : 'ch',
    franchiseId: null,
    externalLinks: safeUrl
      ? [{ label: 'View on MyAnimeList', url: safeUrl, kind: 'info' }]
      : [],
    source: 'jikan',
    author: authors[0] ?? null,
    artist: authors[1] ?? authors[0] ?? null,
    latestChapter: entry.chapters ? `Ch. ${entry.chapters}` : null,
    originalLanguage: mediaType === 'manhwa' ? 'ko' : 'ja',
    sourceUrl: safeUrl,
    sourceName: 'MyAnimeList (via Jikan)',
    lastScrapedAt: new Date().toISOString(),
  };
}

export class JikanMetadataAdapter implements MetadataScraperAdapter {
  public readonly name = 'jikan-mal-metadata';
  public readonly supportedCategories: MediaType[] = ['anime', 'manga', 'manhwa'];

  public async collect(options: ScrapeOptions): Promise<AdapterScrapeResult> {
    const items: StoryItem[] = [];
    const errors: string[] = [];
    const perType = Math.max(1, Math.min(25, options.limit));

    const targets: Array<{ mediaType: MediaType; endpoint: string }> = [];
    if (options.category === 'all' || options.category === 'anime') {
      targets.push({ mediaType: 'anime', endpoint: `${JIKAN_BASE}/top/anime?limit=${perType}&sfw=true` });
    }
    if (options.category === 'all' || options.category === 'manga') {
      targets.push({
        mediaType: 'manga',
        endpoint: `${JIKAN_BASE}/top/manga?type=manga&limit=${perType}&sfw=true`,
      });
    }
    if (options.category === 'all' || options.category === 'manhwa') {
      targets.push({
        mediaType: 'manhwa',
        endpoint: `${JIKAN_BASE}/top/manga?type=manhwa&limit=${perType}&sfw=true`,
      });
    }

    for (const target of targets) {
      try {
        const res = await compliantFetch(target.endpoint, {
          skipRobotsCheck: true,
          minDelayMs: 1200,
          timeoutMs: 15000,
        });
        if (!res.ok) {
          errors.push(`Jikan HTTP ${res.status} for ${target.mediaType}`);
          continue;
        }
        const json = (await res.json()) as { data?: JikanEntry[] };
        for (const entry of json.data ?? []) {
          items.push(normalizeJikanEntry(entry, target.mediaType));
        }
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Jikan error for ${target.mediaType}`
        );
      }
    }

    return { adapter: this.name, items, errors };
  }
}
