import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { queryCatalog } from '@/lib/catalog/catalog';
import { ExploreClient } from '@/components/catalog/ExploreClient';
import { Skeleton } from '@/components/ui/Skeleton';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Explore Stories',
  description: 'Search and filter Movies, Anime, Manga, and Manhwa by cozy mood and format.',
};

export default async function ExplorePage() {
  const initialStories = await queryCatalog({includeLive:true});
  return (
    <Suspense
      fallback={
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[2/3] w-full rounded-xl" />
          ))}
        </div>
      }
    >
      <ExploreClient initialStories={initialStories} />
    </Suspense>
  );
}
