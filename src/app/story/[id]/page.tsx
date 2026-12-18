import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getStoryDetail, registerDynamicStories } from '@/lib/catalog/catalog';
import { extractAniListNumericId, fetchAniListMediaWithRelations } from '@/lib/api/anilist';
import { extractTmdbId, fetchTmdbMovieCollectionRelations, fetchTmdbStoryById } from '@/lib/api/tmdb';
import { getEnrichedCuratedStories } from '@/lib/catalog/coverEnricher';
import { StoryHubClient } from '@/components/story/StoryHubClient';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { rankRecommendations } from '@/lib/catalog/recommendations';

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
    return { title: 'Story Not Found' };
  }
  const desc = detail.story.synopsis.slice(0, 155);
  const ogImage = detail.story.bannerImage || detail.story.coverImage;
  return {
    title: `${detail.story.title} (${detail.story.mediaType})`,
    description: desc,
    alternates: {
      canonical: `/story/${detail.story.id}`,
    },
    openGraph: {
      title: `${detail.story.title} · Pokayori`,
      description: desc,
      type: 'article',
      ...(ogImage ? { images: [{ url: ogImage, alt: detail.story.title }] } : {}),
    },
  };
}

export default async function StoryHubPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ open?: string }>;
}) {
  const { id } = await params;
  const mediaOpen = (await searchParams).open === '1';
  let detail = getStoryDetail(id);
  const aniId = extractAniListNumericId(id);
  const tmdb = extractTmdbId(id);

  const [enriched, aniData, tmdbStory, tmdbCol] = await Promise.all([
    getEnrichedCuratedStories(),
    aniId ? fetchAniListMediaWithRelations(aniId) : Promise.resolve({ media: null, relatedItems: [], relations: [] }),
    tmdb ? fetchTmdbStoryById(tmdb.type, tmdb.numericId) : Promise.resolve(null),
    tmdb?.type === 'movie' ? fetchTmdbMovieCollectionRelations(tmdb.numericId) : Promise.resolve({ relations: [], items: [] }),
  ]);

  if (aniData.relatedItems.length || aniData.media || tmdbStory || tmdbCol.items.length) {
    registerDynamicStories([
      ...(aniData.media ? [aniData.media] : []),
      ...(tmdbStory ? [tmdbStory] : []),
      ...aniData.relatedItems,
      ...tmdbCol.items,
    ]);
  }

  if (tmdbStory) {
    detail = {
      story: tmdbStory,
      siblings: detail?.siblings ?? [],
      bridges: detail?.bridges ?? [],
      recommendations:
        detail?.recommendations ??
        CURATED_STORIES.filter((s) => s.id !== tmdbStory.id).slice(0, 6),
    };
  } else if (!detail && aniData.media) {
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

  const resolvedStory =
    aniData.media?.id === detail.story.id
      ? aniData.media
      : byId.get(detail.story.id) ?? detail.story;
  const resolvedRelations = aniData.relations.length ? aniData.relations : tmdbCol.relations;
  const excludeFromRecs = new Set<string>([
    ...resolvedRelations.map((r) => r.id),
    ...detail.siblings.map((s) => s.id),
    ...detail.bridges.map((b) => b.targetStory.id),
  ]);

  const hydratedDetail = {
    story: resolvedStory,
    siblings: detail.siblings.map((s) => byId.get(s.id) ?? s),
    bridges: detail.bridges.map((b) => ({
      ...b,
      targetStory: byId.get(b.targetStory.id) ?? b.targetStory,
    })),
    recommendations: rankRecommendations({
      story: resolvedStory,
      providerRecs: detail.recommendations.map((r) => byId.get(r.id) ?? r),
      candidates: [...enriched, ...CURATED_STORIES],
      excludeIds: excludeFromRecs,
      limit: 12,
    }),
    relations: resolvedRelations,
  };

  return <StoryHubClient key={id} mediaOpen={mediaOpen} detail={hydratedDetail} trailerId={null} onlineEnabled={Boolean(process.env.ONLINE_ANIME_API_URL)} />;
}
