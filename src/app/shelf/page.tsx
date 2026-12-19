import React from 'react';
import type { Metadata } from 'next';
import { ShelfClient } from '@/components/shelf/ShelfClient';
import { queryCatalog } from '@/lib/catalog/catalog';
import { classifyDisplayCategory } from '@/lib/catalog/classification';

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
  const backdropOverrides = Object.fromEntries(
    enriched.filter((s) => s.bannerImage).map((s) => [s.id, s.bannerImage!])
  );
  const yearMap = Object.fromEntries(
    enriched.filter((s) => s.year !== null).map((s) => [s.id, s.year!])
  );
  const alternativeTitlesMap = Object.fromEntries(
    enriched.map((s) => [
      s.id,
      [s.nativeTitle, ...(s.alternativeTitles ?? [])].filter((v): v is string => Boolean(v)),
    ])
  );
  const synopsisMap = Object.fromEntries(
    enriched.filter((s) => s.synopsis).map((s) => [s.id, s.synopsis!])
  );
  const totals = Object.fromEntries(enriched
    .filter(s => s.mediaType !== 'movie' && s.status !== 'unknown')
    .map(s => [s.id, { totalUnits: s.totalUnits, finalTotal: s.status === 'completed' }]));
  const formatOverrides = Object.fromEntries(enriched.map(s => [s.id, classifyDisplayCategory(s)]));
  return (
    <ShelfClient
      coverOverrides={coverOverrides}
      backdropOverrides={backdropOverrides}
      yearMap={yearMap}
      alternativeTitlesMap={alternativeTitlesMap}
      synopsisMap={synopsisMap}
      totals={totals}
      formatOverrides={formatOverrides}
    />
  );
}
