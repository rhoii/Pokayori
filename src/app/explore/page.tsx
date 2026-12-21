import React from 'react';
import type { Metadata } from 'next';
import { queryCatalog } from '@/lib/catalog/catalog';
import { ExploreClient } from '@/components/catalog/ExploreClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Explore Stories',
  description: 'Search and filter Movies, Anime, Manga, and Manhwa by cozy mood and format.',
};

export default async function ExplorePage() {
  const initialStories = await queryCatalog({includeLive:true});
  return <ExploreClient initialStories={initialStories} />;
}
