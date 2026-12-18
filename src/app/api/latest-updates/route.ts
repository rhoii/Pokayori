import { NextRequest, NextResponse } from 'next/server';
import {
  fetchLatestUpdatesByCategory,
  type LatestUpdatesCategory,
} from '@/lib/catalog/latestUpdates';

const VALID_CATEGORIES = new Set<LatestUpdatesCategory>([
  'all',
  'anime',
  'donghua',
  'tv',
  'movie',
  'manga',
  'manhwa',
]);

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get('category') ?? 'all';
  const category: LatestUpdatesCategory = VALID_CATEGORIES.has(raw as LatestUpdatesCategory)
    ? (raw as LatestUpdatesCategory)
    : 'all';

  try {
    const data = await fetchLatestUpdatesByCategory(category, 27);
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to load latest updates right now.' },
      { status: 502 }
    );
  }
}
