import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getStoryDetail, registerDynamicStories } from '@/lib/catalog/catalog';
import { extractAniListNumericId, fetchAniListMediaWithRelations } from '@/lib/api/anilist';
import { getEnrichedCuratedStories } from '@/lib/catalog/coverEnricher';
import { getOfficialTrailerId } from '@/lib/catalog/trailerFetcher';
import { StoryHubClient } from '@/components/story/StoryHubClient';
import { CURATED_STORIES } from '@/data/curatedCatalog';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  let detail = getStoryDetail(id);
  if (!detail) {
    const aniId = extractAniListNumericId(id);
    if (aniId) {
      const fetched = await fetchAniListMediaWithRelations(aniId);
      if (fetched.media) {
        registerDynamicStories([fetched.media, ...fetched.relatedItems]);
        detail = getStoryDetail(id);
      }
    }
  }
  if (!detail) {
    return { title: 'Story Not Found' };
  }
  return {
    title: `${detail.story.title} (${detail.story.mediaType})`,
    description: detail.story.synopsis.slice(0, 155),
  };
}

export default async function StoryHubPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let detail = getStoryDetail(id);
  const aniId = extractAniListNumericId(id);

  const [enriched, trailerId, aniData] = await Promise.all([
    getEnrichedCuratedStories(),
    getOfficialTrailerId(id),
    aniId ? fetchAniListMediaWithRelations(aniId) : Promise.resolve({ media: null, relatedItems: [], relations: [] }),
  ]);

  if (aniData.relatedItems.length || aniData.media) {
    registerDynamicStories([
      ...(aniData.media && !detail ? [aniData.media] : []),
      ...aniData.relatedItems,
    ]);
  }

  if (!detail && aniData.media) {
    detail = {
      story: aniData.media,
      siblings: [],
      bridges: [],
      recommendations: CURATED_STORIES.filter((s) => s.id !== aniData.media!.id).slice(0, 4),
    };
  }

  if (!detail) {
    notFound();
  }

  const byId = new Map(enriched.map((s) => [s.id, s]));

  const hydratedDetail = {
    story: byId.get(detail.story.id) ?? detail.story,
    siblings: detail.siblings.map((s) => byId.get(s.id) ?? s),
    bridges: detail.bridges.map((b) => ({
      ...b,
      targetStory: byId.get(b.targetStory.id) ?? b.targetStory,
    })),
    recommendations: detail.recommendations.map((r) => byId.get(r.id) ?? r),
    relations: aniData.relations,
  };

  return <StoryHubClient detail={hydratedDetail} trailerId={trailerId} onlineEnabled={Boolean(process.env.ONLINE_ANIME_API_URL)} />;
}
