import React from 'react';
import type { Metadata } from 'next';
import { ExploreClient } from '@/components/catalog/ExploreClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Explore Stories',
  description: 'Search and filter Movies, Anime, Manga, and Manhwa by cozy mood and format.',
};

export default function ExplorePage() {
  return <ExploreClient initialStories={[]} />;
}
