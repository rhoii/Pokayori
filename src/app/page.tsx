import React from 'react';
import { Suspense } from 'react';
import { HomeLoading } from '@/components/catalog/HomeLoading';
import { CURATED_BRIDGES } from '@/data/curatedCatalog';
import { fetchAniListTrending } from '@/lib/api/anilist';
import { fetchTmdbTrending } from '@/lib/api/tmdb';
import { resolveHdTmdbBackdrop } from '@/lib/catalog/hdBackdrop';
import { isDiscoveryEligible } from '@/lib/catalog/availability';
import { baseTitleKey, dedupeCrossProviderStories } from '@/lib/catalog/classification';
import { fetchLatestUpdatesByCategory } from '@/lib/catalog/latestUpdates';
import { queryCatalog } from '@/lib/catalog/catalog';
import { HomeClient, type HydratedBridge } from '@/components/catalog/HomeClient';

import type { MediaType, StoryItem } from '@/types/story';

export const dynamic = 'force-dynamic';

const HERO_SLOTS: MediaType[] = ['anime', 'movie', 'manhwa', 'tv', 'manga'];

function selectDynamicFeatured(
  stories: StoryItem[],
  liveTrendBySlot: Partial<Record<MediaType, StoryItem[]>>
): StoryItem[] {
  const chosen: StoryItem[] = [];
  const usedIds = new Set<string>();
  const usedFranchises = new Set<string>();
  const usedTitleKeys = new Set<string>();
  // Rotate through live trending picks every 3 hours so the hero stays fresh
  const rotationSeed = Math.floor(Date.now() / (3 * 3_600_000));

  const currentYear = new Date().getFullYear();

  const isEligible = (s: StoryItem, requireBanner = true) => {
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
    return (
      (!requireBanner || Boolean(s.bannerImage)) &&
      Boolean(s.coverImage) &&
      Boolean(s.synopsis && s.synopsis.length >= 50) &&
      (s.rating === null || (s.rating >= 6.5 && s.rating < 9.9))
    );
  };

  const recordPick = (pick: StoryItem) => {
    chosen.push(pick);
    usedIds.add(pick.id);
    if (pick.franchiseId) usedFranchises.add(pick.franchiseId);
    usedTitleKeys.add(baseTitleKey(pick.title));
  };

  const liveScoreSort = (a: StoryItem, b: StoryItem) => {
    const aLive = a.source !== 'curated' ? 1 : 0;
    const bLive = b.source !== 'curated' ? 1 : 0;
    return (
      bLive - aLive ||
      (b.popularity ?? 0) - (a.popularity ?? 0) ||
      (b.rating ?? 0) - (a.rating ?? 0) ||
      (b.year ?? 0) - (a.year ?? 0)
    );
  };

  for (const media of HERO_SLOTS) {
    // 1. Prefer live trending titles for this format first (preserves live trending order)
    const livePool = dedupeCrossProviderStories(liveTrendBySlot[media] ?? []).filter(
      (s) => isDiscoveryEligible(s) && s.mediaType === media && isEligible(s, true)
    );
    const liveRelaxed =
      livePool.length > 0
        ? livePool
        : dedupeCrossProviderStories(liveTrendBySlot[media] ?? []).filter(
            (s) => isDiscoveryEligible(s) && s.mediaType === media && isEligible(s, false)
          );

    // 2. Fallback to broader live catalog if trending bucket was empty
    const candidates =
      liveRelaxed.length > 0
        ? liveRelaxed
        : stories.filter((s) => s.mediaType === media && isEligible(s, true)).sort(liveScoreSort);

    if (candidates.length > 0) {
      const windowSize = Math.min(8, candidates.length);
      recordPick(candidates[(rotationSeed + chosen.length) % windowSize]);
    }
  }

  // Fallback pass if < 5 items matched
  if (chosen.length < 5) {
    const relaxed = stories
      .filter((s) => isEligible(s, false))
      .sort(liveScoreSort);
    for (const item of relaxed) {
      if (chosen.length >= 5) break;
      recordPick(item);
    }
  }

  return chosen.slice(0, 5);
}

async function enrichFeaturedBackdrops(
  items: StoryItem[],
  allStories: StoryItem[],
  liveTrendBySlot: Partial<Record<MediaType, StoryItem[]>>
): Promise<StoryItem[]> {
  const usedIds = new Set(items.map((i) => i.id));
  const usedFranchises = new Set(items.map((i) => i.franchiseId).filter((v): v is string => Boolean(v)));
  const usedTitleKeys = new Set(items.map((i) => baseTitleKey(i.title)));

  return Promise.all(
    items.map(async (item) => {
      // Reading formats (manga/manhwa) display their crisp book cover on a clean stage — no backdrop needed
      if (item.mediaType === 'manga' || item.mediaType === 'manhwa') {
        return item;
      }

      const hd = await resolveHdTmdbBackdrop(item);
      if (hd) return { ...item, bannerImage: hd };

      // If this slot has no 16:9 HD TMDB backdrop (e.g. only a 400px AniList strip or portrait cover),
      // try the next live trending or top-rated candidates in the same format that do have an HD backdrop.
      const trendBackups = dedupeCrossProviderStories(liveTrendBySlot[item.mediaType] ?? []).filter(
        (s) =>
          isDiscoveryEligible(s) &&
          s.mediaType === item.mediaType &&
          !usedIds.has(s.id) &&
          s.status !== 'upcoming' &&
          Boolean(s.coverImage) &&
          Boolean(s.synopsis && s.synopsis.length >= 50) &&
          (!s.franchiseId || !usedFranchises.has(s.franchiseId)) &&
          !usedTitleKeys.has(baseTitleKey(s.title))
      );
      const catalogBackups = allStories
        .filter(
          (s) =>
            s.mediaType === item.mediaType &&
            !usedIds.has(s.id) &&
            s.status !== 'upcoming' &&
            Boolean(s.coverImage) &&
            Boolean(s.synopsis && s.synopsis.length >= 50) &&
            (!s.franchiseId || !usedFranchises.has(s.franchiseId)) &&
            !usedTitleKeys.has(baseTitleKey(s.title)) &&
            (s.rating ?? 0) >= 7.0
        )
        .sort(
          (a, b) =>
            (b.source !== 'curated' ? 1 : 0) - (a.source !== 'curated' ? 1 : 0) ||
            (b.popularity ?? 0) - (a.popularity ?? 0) ||
            (b.rating ?? 0) - (a.rating ?? 0)
        );
      const backups = dedupeCrossProviderStories([...trendBackups, ...catalogBackups]).slice(0, 6);

      for (const backup of backups) {
        const backupHd = await resolveHdTmdbBackdrop(backup);
        if (backupHd) {
          usedIds.add(backup.id);
          if (backup.franchiseId) usedFranchises.add(backup.franchiseId);
          usedTitleKeys.add(baseTitleKey(backup.title));
          return { ...backup, bannerImage: backupHd };
        }
      }

      return item;
    })
  );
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
  const liveTrendBySlot: Partial<Record<MediaType, StoryItem[]>> = {
    anime: animeTrend,
    movie: movieTrend,
    tv: tvTrend,
    manga: mangaTrend,
    manhwa: manhwaTrend,
  };
  const featuredStories = await enrichFeaturedBackdrops(
    selectDynamicFeatured(stories, liveTrendBySlot),
    stories,
    liveTrendBySlot
  );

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
