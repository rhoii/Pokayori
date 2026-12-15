import React from 'react';
import type { Metadata } from 'next';
import { ShelfClient } from '@/components/shelf/ShelfClient';
import { getEnrichedCuratedStories } from '@/lib/catalog/coverEnricher';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Cozy Shelf',
  description: 'Track your Movies, Anime, Manga, and Manhwa progress, notes, and custom lists.',
};

export default async function ShelfPage() {
  const enriched = await getEnrichedCuratedStories();
  const coverOverrides = Object.fromEntries(
    enriched.filter((s) => s.coverImage).map((s) => [s.id, s.coverImage!])
  );
  return <ShelfClient coverOverrides={coverOverrides} />;
}
