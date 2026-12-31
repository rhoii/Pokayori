import React from 'react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { storyPath, storyRouteId } from '@/lib/catalog/storyUrl';
import { playbackTitle } from '@/lib/media/playbackTitle';
import { getStoryById, getStoryDetail, registerDynamicStories } from '@/lib/catalog/catalog';
import { extractAniListNumericId, fetchAniListMediaWithRelations } from '@/lib/api/anilist';
import { fetchMangaUpdatesAnimeCheckpoints } from '@/lib/api/mangaUpdates';
import { resolveHdTmdbBackdrop } from '@/lib/catalog/hdBackdrop';
import { extractTmdbId, fetchTmdbMovieCollectionRelations, fetchTmdbStoryById, fetchTmdbStoryWithRecommendations } from '@/lib/api/tmdb';
import { getEnrichedCuratedStories } from '@/lib/catalog/coverEnricher';
import { StoryHubClient } from '@/components/story/StoryHubClient';
import { anilistId } from '@/lib/media/providers';
import { findAnimeSources } from '@/lib/catalog/animeSources';
import { resolveAnimeSeasons } from '@/lib/catalog/animeSeasons';
import { CURATED_BRIDGES, CURATED_STORIES } from '@/data/curatedCatalog';
import type { ReadingAdaptation } from '@/types/story';
import { rankRecommendations } from '@/lib/catalog/recommendations';
import { authorizedFeedUrl } from '@/lib/streaming/providers/authorized-hls';
import { movieTvFeedConfig } from '@/lib/media/authorizedMovieTv';
import { Suspense } from 'react';
import { StoryDetailsLoading } from '@/components/story/StoryDetailsLoading';
import { StoryMediaLoading } from '@/components/story/StoryMediaLoading';
import { storyLoadingMode } from '@/lib/catalog/storyLoadingMode';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { id: segment } = await params;
  const id = storyRouteId(segment);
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
  const query = await searchParams;
  const reading = query.open === '1' && (detail.story.mediaType === 'manga' || detail.story.mediaType === 'manhwa');
  const watching = query.open === '1' && (detail.story.mediaType === 'movie' || detail.story.mediaType === 'tv' || detail.story.mediaType === 'anime');
  const chapter = reading && typeof query.chapter === 'string' && /^\d+$/.test(query.chapter) ? query.chapter : undefined;
  return {
    title: reading || watching
      ? { absolute: playbackTitle(detail.story.title, chapter ? 'chapter' : undefined, chapter) }
      : `${detail.story.title} (${detail.story.mediaType})`,
    description: desc,
    alternates: {
      canonical: storyPath(detail.story),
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
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [route, query] = await Promise.all([params, searchParams]);
  const id = storyRouteId(route.id);
  const type = getStoryDetail(id)?.story.mediaType;
  const mode = storyLoadingMode(id, query.open, type);
  const fallback = mode === 'details' ? <StoryDetailsLoading /> : <StoryMediaLoading mode={mode}
    episodic={type !== 'movie' && !/(?:^|-)movie(?:-|$)/.test(id)} />;
  return (
    <Suspense key={`${route.id}:${query.open ?? ''}`} fallback={fallback}>
      <ResolvedStoryHubPage params={Promise.resolve(route)} searchParams={Promise.resolve(query)} />
    </Suspense>
  );
}

async function ResolvedStoryHubPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id: segment } = await params;
  const id = storyRouteId(segment);
  const query = await searchParams;
  const mediaOpen = query.open === '1';
  const initialChapter = typeof query.chapter === 'string' && /^\d+(?:\.\d+)?$/.test(query.chapter) ? query.chapter : undefined;
  let detail = getStoryDetail(id);
  const aniId = extractAniListNumericId(id) ?? (detail?.story.mediaType === "anime" ? anilistId(detail.story) : null);
  const tmdb = extractTmdbId(id);

  const [enriched, aniData, tmdbData, tmdbCol] = await Promise.all([
    getEnrichedCuratedStories(),
    aniId ? fetchAniListMediaWithRelations(aniId) : Promise.resolve({ media: null, relatedItems: [], relations: [], recommendations: [] }),
    tmdb ? fetchTmdbStoryWithRecommendations(tmdb.type, tmdb.numericId) : Promise.resolve({ story: null, recommendations: [] }),
    tmdb?.type === 'movie' ? fetchTmdbMovieCollectionRelations(tmdb.numericId) : Promise.resolve({ relations: [], items: [] }),
  ]);
  const tmdbStory = tmdbData.story;
  const aniRecommendations = aniData.recommendations ?? [];

  if (aniData.relatedItems.length || aniData.media || aniRecommendations.length || tmdbStory || tmdbData.recommendations.length || tmdbCol.items.length) {
    registerDynamicStories([
      ...(aniData.media ? [aniData.media] : []),
      ...(tmdbStory ? [tmdbStory] : []),
      ...aniData.relatedItems,
      ...aniRecommendations,
      ...tmdbData.recommendations,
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
      recommendations: [],
    };
  }

  if (!detail) {
    notFound();
  }

  const canonicalPath = storyPath(detail.story);
  if (canonicalPath !== '/story/' + encodeURIComponent(segment)) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (Array.isArray(value)) value.forEach(item => search.append(key, item));
      else if (value !== undefined) search.set(key, value);
    }
    permanentRedirect(canonicalPath + (search.size ? '?' + search.toString() : ''));
  }

  const byId = new Map(enriched.map((s) => [s.id, s]));

  const resolvedStory =
    aniData.media?.id === detail.story.id
      ? aniData.media
      : byId.get(detail.story.id) ?? detail.story;
  const [sourceData, animeSeasons, hdBackdrop] = await Promise.all([
    aniId && detail.story.mediaType === 'anime'
      ? findAnimeSources(aniId, aniData, fetchAniListMediaWithRelations)
      : Promise.resolve({ relations: [], items: [] }),
    aniId && detail.story.mediaType === 'anime' && aniData.media
      ? resolveAnimeSeasons(aniData, async (storyId) => {
      const numericId = extractAniListNumericId(storyId);
      if (!numericId) return null;
      const data = await fetchAniListMediaWithRelations(numericId);
      registerDynamicStories([...(data.media ? [data.media] : []), ...data.relatedItems]);
      return data;
    }) : Promise.resolve([]),
    !mediaOpen &&
    (resolvedStory.mediaType === 'anime' || resolvedStory.mediaType === 'movie' || resolvedStory.mediaType === 'tv')
      ? resolveHdTmdbBackdrop(resolvedStory)
      : Promise.resolve(null),
  ]);
  const storyWithBackdrop = hdBackdrop
    ? { ...resolvedStory, bannerImage: hdBackdrop }
    : resolvedStory;
  registerDynamicStories(sourceData.items);
  const canonicalAnimeIds = new Map<string, string>(CURATED_STORIES.flatMap((item) => {
    const numericId = anilistId(item);
    return numericId ? [[`anilist-anime-${numericId}`, item.id] as const] : [];
  }));
  const canonicalId = (storyId: string) => storyId === aniData.media?.id
    ? resolvedStory.id : canonicalAnimeIds.get(storyId) ?? storyId;
  for (const entry of animeSeasons) entry.id = canonicalId(entry.id);
  const resolvedRelations = aniData.relations.length ? aniData.relations : tmdbCol.relations;
  const readingAdaptations: ReadingAdaptation[] = [];
  if (detail.story.mediaType === 'manga' || detail.story.mediaType === 'manhwa') {
    for (const bridge of CURATED_BRIDGES) {
      const reverse = bridge.toStoryId === detail.story.id;
      if (!reverse && bridge.fromStoryId !== detail.story.id) continue;
      const target = getStoryById(reverse ? bridge.fromStoryId : bridge.toStoryId);
      if (target?.mediaType !== 'anime') continue;
      readingAdaptations.push({ targetId: target.id, targetTitle: target.title, targetCover: target.coverImage,
        fromCheckpoint: reverse ? bridge.toCheckpoint : bridge.fromCheckpoint,
        toCheckpoint: reverse ? bridge.fromCheckpoint : bridge.toCheckpoint });
    }
    for (const relation of resolvedRelations) {
      if (relation.mediaType !== 'anime' || relation.relationType !== 'ADAPTATION') continue;
      const targetId = canonicalId(relation.id);
      if (!readingAdaptations.some((item) => item.targetId === targetId)) {
        readingAdaptations.push({ targetId, targetTitle: relation.title, targetCover: relation.coverImage });
      }
    }
  }
  const excludeFromRecs = new Set<string>([
    ...resolvedRelations.map((r) => r.id),
    ...detail.siblings.map((s) => s.id),
    ...detail.bridges.map((b) => b.targetStory.id),
  ]);

  const liveProviderRecs =
    aniRecommendations.length > 0
      ? aniRecommendations
      : tmdbData.recommendations.length > 0
        ? tmdbData.recommendations
        : detail.recommendations.map((r) => byId.get(r.id) ?? r);

  const combinedRelations = [
    ...resolvedRelations,
    ...sourceData.relations.filter((r) => !resolvedRelations.some((existing) => existing.id === r.id)),
  ].map((relation) => ({ ...relation, id: canonicalId(relation.id) }));

  let liveCheckpoints: Awaited<ReturnType<typeof fetchMangaUpdatesAnimeCheckpoints>> = [];
  if (resolvedStory.mediaType === 'anime') {
    const mangaRelation =
      combinedRelations.find(
        (r) => (r.mediaType === 'manga' || r.mediaType === 'manhwa') && r.relationType === 'SOURCE'
      ) ??
      combinedRelations.find((r) => r.mediaType === 'manga' || r.mediaType === 'manhwa');
    const mangaBridge = detail.bridges.find(
      (b) => b.targetStory.mediaType === 'manga' || b.targetStory.mediaType === 'manhwa'
    )?.targetStory;
    const mangaSibling = detail.siblings.find(
      (s) => s.mediaType === 'manga' || s.mediaType === 'manhwa'
    );
    const mangaTarget = mangaRelation ?? mangaBridge ?? mangaSibling;
    if (mangaTarget) {
      const fullMangaItem =
        aniData.relatedItems.find((item) => item.id === mangaTarget.id) ??
        sourceData.items.find((item) => item.id === mangaTarget.id) ??
        getStoryById(mangaTarget.id);
      const isNovelSource =
        fullMangaItem?.sourceFormat === 'NOVEL' ||
        ('sourceFormat' in mangaTarget && mangaTarget.sourceFormat === 'NOVEL');
      liveCheckpoints = await fetchMangaUpdatesAnimeCheckpoints(mangaTarget.title, {
        alternativeTitles: fullMangaItem?.alternativeTitles,
        year: fullMangaItem?.year ?? mangaTarget.year,
        preferNovel: isNovelSource,
      });
    }
  } else if (
    (resolvedStory.mediaType === 'manga' || resolvedStory.mediaType === 'manhwa') &&
    (combinedRelations.some((r) => r.mediaType === 'anime') || readingAdaptations.length > 0)
  ) {
    liveCheckpoints = await fetchMangaUpdatesAnimeCheckpoints(resolvedStory.title, {
      alternativeTitles: resolvedStory.alternativeTitles,
      year: resolvedStory.year,
      preferNovel: resolvedStory.sourceFormat === 'NOVEL',
    });
  }

  const hydratedDetail = {
    story: storyWithBackdrop,
    readingAdaptations,
    animeSeasons,
    liveCheckpoints,
    siblings: detail.siblings.map((s) => byId.get(s.id) ?? s),
    bridges: detail.bridges.map((b) => ({
      ...b,
      targetStory: byId.get(b.targetStory.id) ?? b.targetStory,
    })),
    recommendations: rankRecommendations({
      story: resolvedStory,
      providerRecs: liveProviderRecs,
      candidates: [...enriched, ...CURATED_STORIES],
      excludeIds: excludeFromRecs,
      limit: 12,
    }),
    relations: combinedRelations,
  };

  return <StoryHubClient key={id} mediaOpen={mediaOpen} initialChapter={initialChapter} detail={hydratedDetail} trailerId={null} onlineEnabled={Boolean(process.env.ONLINE_ANIME_API_URL)} authorizedEnabled={Boolean(authorizedFeedUrl())} movieTvFeedEnabled={Boolean(movieTvFeedConfig())} />;
}
