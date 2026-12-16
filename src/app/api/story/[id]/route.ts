import { getEnrichedCuratedStories } from '@/lib/catalog/coverEnricher';
import { NextResponse } from 'next/server';
import { getStoryDetail, registerDynamicStories } from '@/lib/catalog/catalog';
import { extractAniListNumericId, fetchAniListMediaWithRelations } from '@/lib/api/anilist';
import { extractTmdbId, fetchTmdbStoryById } from '@/lib/api/tmdb';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let detail = getStoryDetail(id);

  if (detail?.story.source === 'curated') {
    const curated = await getEnrichedCuratedStories();
    detail.story = curated.find(item => item.id === id) ?? detail.story;
  } else {
    const aniId = extractAniListNumericId(id);
    const tmdb = extractTmdbId(id);
    if (aniId) {
      const fetched = await fetchAniListMediaWithRelations(aniId);
      if (fetched.media) {
        registerDynamicStories([fetched.media, ...fetched.relatedItems]);
        detail = getStoryDetail(id);
      }
    } else if (tmdb) {
      const fetched = await fetchTmdbStoryById(tmdb.type, tmdb.numericId);
      if (fetched) {
        registerDynamicStories([fetched]);
        detail = getStoryDetail(id);
      }
    }
  }

  if (!detail) {
    return NextResponse.json({ error: 'Story not found' }, { status: 404 });
  }

  return NextResponse.json(detail);
}
