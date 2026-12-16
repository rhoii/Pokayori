import React from 'react';
import type { Metadata } from 'next';
import { ShelfClient } from '@/components/shelf/ShelfClient';
import { queryCatalog } from '@/lib/catalog/catalog';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Cozy Shelf',
  description: 'Track your Movies, Anime, Manga, and Manhwa progress, notes, and custom lists.',
};

export default async function ShelfPage() {
  const enriched = await queryCatalog({ includeLive: true });
  const coverOverrides = Object.fromEntries(
    enriched.filter((s) => s.coverImage).map((s) => [s.id, s.coverImage!])
  );
  const totals = Object.fromEntries(enriched
    .filter(s => s.mediaType !== 'movie' && s.status !== 'unknown')
    .map(s => [s.id, { totalUnits: s.totalUnits, finalTotal: s.status === 'completed' }]));
  return <ShelfClient coverOverrides={coverOverrides} totals={totals} />;
}
