import React from 'react';
import type { Metadata } from 'next';
import { ShelfClient } from '@/components/shelf/ShelfClient';

export const metadata: Metadata = {
  title: 'My Cozy Shelf',
  description: 'Track your Movies, Anime, Manga, and Manhwa progress, notes, and custom lists.',
};

export default function ShelfPage() {
  return <ShelfClient />;
}
