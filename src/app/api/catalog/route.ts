import { NextRequest, NextResponse } from 'next/server';
import { queryCatalog, type CatalogSort } from '@/lib/catalog/catalog';
import type { MediaType, MoodTag, StoryReleaseStatus } from '@/types/story';

const VALID_MEDIA = new Set<string>(['all', 'movie', 'tv', 'anime', 'manga', 'manhwa']);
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
  'title',
]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q') ?? '';
  const rawMedia = searchParams.get('media') ?? 'all';
  const rawMood = searchParams.get('mood') ?? 'all';
  const rawSort = searchParams.get('sort') ?? 'recommended';
  const rawStatus=searchParams.get('status')??'all';
  const status=(['completed','ongoing','upcoming','hiatus','cancelled'].includes(rawStatus)?rawStatus:'all') as StoryReleaseStatus|'all';

  const media = (VALID_MEDIA.has(rawMedia) ? rawMedia : 'all') as MediaType | 'all';
  const mood = (VALID_MOOD.has(rawMood) ? rawMood : 'all') as MoodTag | 'all';
  const sort = (VALID_SORT.has(rawSort) ? rawSort : 'recommended') as CatalogSort;

  const items = await queryCatalog({ q, media, mood, sort, status, includeLive: true });
  return NextResponse.json({ items, total: items.length });
}
