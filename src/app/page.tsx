import React from 'react';
import { Suspense } from 'react';
import { HomeLoading } from '@/components/catalog/HomeLoading';
import { CURATED_BRIDGES } from '@/data/curatedCatalog';
import { fetchAniListTrending } from '@/lib/api/anilist';
import { fetchTmdbTrending } from '@/lib/api/tmdb';
import { isDiscoveryEligible } from '@/lib/catalog/availability';
import { baseTitleKey, dedupeCrossProviderStories } from '@/lib/catalog/classification';
import { fetchLatestUpdatesByCategory } from '@/lib/catalog/latestUpdates';
import { queryCatalog } from '@/lib/catalog/catalog';
import { HomeClient, type HydratedBridge } from '@/components/catalog/HomeClient';

import type { MediaType, StoryItem } from '@/types/story';

export const dynamic = 'force-dynamic';

const FALLBACK_FEATURED_IDS = [
  'frieren-anime',
  'spirited-away-movie',
  'solo-leveling-anime',
  'solo-leveling-manhwa',
  'frieren-manga',
  'look-back-movie',
];

const HERO_SLOTS: MediaType[] = ['anime', 'movie', 'manhwa', 'tv', 'manga'];

function selectDynamicFeatured(stories: StoryItem[]): StoryItem[] {
  const chosen: StoryItem[] = [];
  const usedIds = new Set<string>();
  const usedFranchises = new Set<string>();
  const usedTitleKeys = new Set<string>();
  const daySeed = Math.floor(Date.now() / 86_400_000);

  const currentYear = new Date().getFullYear();

  const isEligible = (s: StoryItem) => {
    if (usedIds.has(s.id)) return false;
    if (s.status === 'upcoming') return false;
    if (s.year !== null && s.year > currentYear) return false;
    if (s.franchiseId && usedFranchises.has(s.franchiseId)) return false;
    if (usedTitleKeys.has(baseTitleKey(s.title))) return false;
    if (
      /behind the scenes|making of|documentary|special feature|talk show|reality|variety|interview|making-of/i.test(
        `${s.title} ${s.synopsis} ${s.genres.join(' ')} ${(s.tags ?? []).join(' ')}`
      )
    ) {
      return false;
    }
    // Require genuine high-res backdrop + cover + meaningful synopsis & rating
    return (
      Boolean(s.bannerImage) &&
      Boolean(s.coverImage) &&
      Boolean(s.synopsis && s.synopsis.length >= 60) &&
      s.rating !== null &&
      s.rating >= 7.2 &&
      s.rating < 9.9
    );
  };

  const recordPick = (pick: StoryItem) => {
    chosen.push(pick);
    usedIds.add(pick.id);
    if (pick.franchiseId) usedFranchises.add(pick.franchiseId);
    usedTitleKeys.add(baseTitleKey(pick.title));
  };

  const scoreSort = (a: StoryItem, b: StoryItem) => {
    const aCurated = a.source === 'curated' ? 1 : 0;
    const bCurated = b.source === 'curated' ? 1 : 0;
    return (
      (b.rating ?? 0) - (a.rating ?? 0) ||
      bCurated - aCurated ||
      (b.genres?.length ?? 0) - (a.genres?.length ?? 0) ||
      (b.year ?? 0) - (a.year ?? 0)
    );
  };

  for (const media of HERO_SLOTS) {
    const candidates = stories
      .filter((s) => s.mediaType === media && isEligible(s))
      .sort(scoreSort);

    if (candidates.length > 0) {
      const windowSize = Math.min(3, candidates.length);
      recordPick(candidates[(daySeed + chosen.length) % windowSize]);
    }
  }

  // Fallback pass if < 5 items matched strict backdrop criteria
  if (chosen.length < 5) {
    const relaxed = stories
      .filter(
        (s) =>
          !usedIds.has(s.id) &&
          s.status !== 'upcoming' &&
          Boolean(s.coverImage) &&
          Boolean(s.synopsis && s.synopsis.length > 40) &&
          (!s.franchiseId || !usedFranchises.has(s.franchiseId)) &&
          !usedTitleKeys.has(baseTitleKey(s.title))
      )
      .sort(scoreSort);
    for (const item of relaxed) {
      if (chosen.length >= 5) break;
      recordPick(item);
    }
  }

  return chosen.slice(0, 5);
}

export default function HomePage() {
  return <Suspense fallback={<HomeLoading />}><ResolvedHomePage /></Suspense>;
}

async function ResolvedHomePage() {
  const [rawStories, animeTrend, donghuaTrend, mangaTrend, manhwaTrend, movieTrend, tvTrend, latestAll] = await Promise.all([
    queryCatalog({ includeLive: true }),
    fetchAniListTrending('day', 'anime').catch(() => [] as StoryItem[]),
    fetchAniListTrending('day', 'donghua').catch(() => [] as StoryItem[]),
    fetchAniListTrending('day', 'manga').catch(() => [] as StoryItem[]),
    fetchAniListTrending('day', 'manhwa').catch(() => [] as StoryItem[]),
    fetchTmdbTrending('movie', 'day').catch(() => [] as StoryItem[]),
    fetchTmdbTrending('tv', 'day').catch(() => [] as StoryItem[]),
    fetchLatestUpdatesByCategory('all', 27).catch(() => ({ items: [] as StoryItem[] })),
  ]);

  // Exclude unavailable, unknown, and upcoming titles from homepage discovery
  const stories = dedupeCrossProviderStories([
    ...rawStories,
    ...animeTrend,
    ...donghuaTrend,
    ...movieTrend,
    ...tvTrend,
    ...mangaTrend,
    ...manhwaTrend,
  ]).filter(isDiscoveryEligible);
  const featuredStories = selectDynamicFeatured(stories);

  // Interleave normalized trending rankings across providers so no single provider dominates "All"
  const trendBuckets = [animeTrend, movieTrend, tvTrend, mangaTrend, manhwaTrend, donghuaTrend].map((list) =>
    dedupeCrossProviderStories(list).filter(isDiscoveryEligible)
  );
  const trendingIds: string[] = [];
  const seenTrend = new Set<string>();
  const maxLen = Math.max(0, ...trendBuckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i += 1) {
    for (const bucket of trendBuckets) {
      const item = bucket[i];
      if (item && !seenTrend.has(item.id)) {
        seenTrend.add(item.id);
        trendingIds.push(item.id);
      }
    }
  }

  const hydratedBridges: HydratedBridge[] = CURATED_BRIDGES.map((b) => {
    const fromStory = rawStories.find((s) => s.id === b.fromStoryId);
    const toStory = rawStories.find((s) => s.id === b.toStoryId);
    if (!fromStory || !toStory) return null;
    return { ...b, fromStory, toStory };
  }).filter((b): b is HydratedBridge => b !== null);

  return (
    <HomeClient
      stories={stories}
      featuredStories={featuredStories}
      bridges={hydratedBridges}
      trendingIds={trendingIds}
      initialLatestUpdates={latestAll.items}
    />
  );
}
