import { NextRequest, NextResponse } from 'next/server';
import { queryCatalog, queryCatalogPage, type CatalogSort } from '@/lib/catalog/catalog';
import { resolveHdTmdbBackdrop } from '@/lib/catalog/hdBackdrop';
import type { DisplayMediaCategory } from '@/lib/catalog/classification';
import type { MoodTag, StoryItem, StoryReleaseStatus } from '@/types/story';
import { AniListCatalogError } from '@/lib/api/aniListCatalogFetch';

async function enrichTopHeroBackdrops(items: StoryItem[], count = 6): Promise<StoryItem[]> {
  if (!items.length) return items;
  const head = await Promise.all(
    items.slice(0, count).map(async (item) => {
      const hd = await resolveHdTmdbBackdrop(item);
      return hd ? { ...item, bannerImage: hd } : item;
    })
  );
  return [...head, ...items.slice(count)];
}

const VALID_MEDIA = new Set<string>(['all', 'movie', 'tv', 'anime', 'donghua', 'manga', 'manhwa']);
const VALID_MOOD = new Set<string>([
  'all',
  'rainy-comfort',
  'late-night-thriller',
  'warm-slice-of-life',
  'slow-burn-cinema',
  'bittersweet-beauty',
  'grand-adventure',
]);
const VALID_SORT = new Set<string>([
  'recommended',
  'popular_day',
  'popular_week',
  'popular_month',
  'rating',
  'newest',
  'recently_updated',
  'title',
]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q') ?? '';
  const rawMedia = searchParams.get('media') ?? 'all';
  const rawTab = searchParams.get('tab') ?? 'all';
  const tab = (rawTab === 'watch' || rawTab === 'read' ? rawTab : 'all') as 'all' | 'watch' | 'read';
  const rawMood = searchParams.get('mood') ?? 'all';
  const rawSort = searchParams.get('sort') ?? 'recommended';
  const rawStatus = searchParams.get('status') ?? 'all';
  const genre = searchParams.get('genre') ?? '';
  const rawYear = searchParams.get('year');
  const parsedYear = rawYear ? Number(rawYear) : undefined;
  const year =
    parsedYear && Number.isInteger(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100
      ? parsedYear
      : undefined;
  const status = (['completed', 'ongoing', 'upcoming', 'hiatus', 'cancelled'].includes(rawStatus)
    ? rawStatus
    : 'all') as StoryReleaseStatus | 'all';

  const media = (VALID_MEDIA.has(rawMedia) ? rawMedia : 'all') as DisplayMediaCategory | 'all';
  const mood = (VALID_MOOD.has(rawMood) ? rawMood : 'all') as MoodTag | 'all';
  const sort = (VALID_SORT.has(rawSort) ? rawSort : 'recommended') as CatalogSort;

  const rawPage = searchParams.get('page');
  if (rawPage) {
    const page = Math.max(1, Number.parseInt(rawPage, 10) || 1);
    const perPage = Math.min(50, Math.max(10, Number.parseInt(searchParams.get('perPage') ?? '30', 10) || 30));
    try {
      const result = await queryCatalogPage({
        q, tab, media, mood, genre, year, sort, status, page, perPage,
      });
      if (
        page === 1 &&
        !q.trim() &&
        media !== 'all' &&
        media !== 'manga' &&
        media !== 'manhwa' &&
        result.items.length > 0
      ) {
        result.items = await enrichTopHeroBackdrops(result.items, 10);
      }
      return NextResponse.json(result);
    } catch (error) {
      console.error('[catalog] Page request failed', {
        media, page, reason: error instanceof AniListCatalogError ? error.message : 'Catalog source failure',
      });
      return NextResponse.json({ error: 'Catalog source unavailable. Please try again.' }, { status: 503 });
    }
  }

  const items = await queryCatalog({ q, media, mood, sort, status, includeLive: true });
  return NextResponse.json({ items, total: items.length, hasMore: false, page: 1 });
}
