import React from 'react';
import { CURATED_BRIDGES } from '@/data/curatedCatalog';
import { queryCatalog } from '@/lib/catalog/catalog';
import { HomeClient, type HydratedBridge } from '@/components/catalog/HomeClient';

export const dynamic = 'force-dynamic';

const FEATURED_IDS = [
  'frieren-anime',
  'spirited-away-movie',
  'solo-leveling-anime',
  'solo-leveling-manhwa',
  'frieren-manga',
  'look-back-movie',
];

export default async function HomePage() {
  const stories = await queryCatalog({includeLive:true});

  const featuredStories = FEATURED_IDS.map((id) =>
    stories.find((s) => s.id === id)
  ).filter((s): s is NonNullable<typeof s> => Boolean(s));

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
