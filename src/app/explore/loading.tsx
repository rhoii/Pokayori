import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export default function ExploreLoading() {
  return (
    <div role="status" aria-label="Loading stories" className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
      {Array.from({ length: 12 }).map((_, i) => (
        <Skeleton key={i} className="aspect-[2/3] w-full rounded-xl" />
      ))}
    </div>
  );
}
