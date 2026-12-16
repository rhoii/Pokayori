import React from 'react';
import { CURATED_BRIDGES } from '@/data/curatedCatalog';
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

const HERO_SLOTS: MediaType[] = ['anime', 'movie', 'tv', 'manhwa', 'manga', 'anime'];

function selectDynamicFeatured(stories: StoryItem[]): StoryItem[] {
  const chosen: StoryItem[] = [];
  const usedIds = new Set<string>();
  const daySeed = Math.floor(Date.now() / 86_400_000);

  // Prefer live/trending titles that have rich widescreen banners & solid ratings
  for (const media of HERO_SLOTS) {
    const candidates = stories
      .filter(
        (s) =>
          s.mediaType === media &&
          !usedIds.has(s.id) &&
          Boolean(s.bannerImage || s.coverImage) &&
          Boolean(s.synopsis && s.synopsis.length > 30)
      )
      .sort((a, b) => {
        const aLive = a.source !== 'curated' ? 1 : 0;
        const bLive = b.source !== 'curated' ? 1 : 0;
        const aBanner = a.bannerImage ? 1 : 0;
        const bBanner = b.bannerImage ? 1 : 0;
        return (
          bBanner - aBanner ||
          bLive - aLive ||
          (b.rating ?? 0) - (a.rating ?? 0) ||
          (b.year ?? 0) - (a.year ?? 0)
        );
      });

    if (candidates.length > 0) {
      // Gently rotate among top 5 candidates each day so the spotlight stays fresh
      const windowSize = Math.min(5, candidates.length);
      const pick = candidates[(daySeed + chosen.length) % windowSize];
      chosen.push(pick);
      usedIds.add(pick.id);
    }
  }

  // Fill any remaining slots with curated fallbacks so the hero always has 6 items
  for (const id of FALLBACK_FEATURED_IDS) {
    if (chosen.length >= 6) break;
    const item = stories.find((s) => s.id === id);
    if (item && !usedIds.has(item.id)) {
      chosen.push(item);
      usedIds.add(item.id);
    }
  }

  return chosen.slice(0, 6);
}

export default async function HomePage() {
  const stories = await queryCatalog({ includeLive: true });
  const featuredStories = selectDynamicFeatured(stories);

  const hydratedBridges: HydratedBridge[] = CURATED_BRIDGES.map((b) => {
    const fromStory = stories.find((s) => s.id === b.fromStoryId);
    const toStory = stories.find((s) => s.id === b.toStoryId);
    if (!fromStory || !toStory) return null;
    return { ...b, fromStory, toStory };
  }).filter((b): b is HydratedBridge => b !== null);

  return (
    <HomeClient
      stories={stories}
      featuredStories={featuredStories}
      bridges={hydratedBridges}
    />
  );
}
